'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { hashClave, verificarClave } from '@/lib/claves'
import { consultarUno, ejecutar } from '@/lib/db'
import { inquilinoActual } from '@/lib/inquilino'
import { permitido } from '@/lib/limite'
import { abrirSesion, cerrarSesion, exigirSesion, ipCliente } from '@/lib/sesion'
import { hashToken } from '@/lib/sesion-token'
import type { Estado } from './tipos-estado'

export async function ingresar(_: Estado, f: FormData): Promise<Estado> {
  const i = await inquilinoActual()
  if (!i) return { error: 'Esta dirección no corresponde a ningún consultorio.' }
  if (i.estado !== 'activo') return { error: 'Este consultorio está suspendido. Comunicate con el administrador.' }
  if (!permitido(`ingreso:${i.id}:${await ipCliente()}`, 10, 15 * 60_000)) return { error: 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.' }
  const email = String(f.get('email') ?? '').trim().toLowerCase()
  const u = await consultarUno<{ id: number; clave_hash: string | null }>('SELECT id, clave_hash FROM usuarios WHERE odontologo_id = ? AND email = ?', [i.id, email])
  if (!u?.clave_hash || !(await verificarClave(String(f.get('clave') ?? ''), u.clave_hash))) return { error: 'El correo o la contraseña no coinciden.' }
  await abrirSesion(u.id)
  redirect('/admin')
}

const claveZ = z.string().min(8, 'La contraseña tiene que tener al menos 8 caracteres.').max(200)

/** Con el enlace que le pasó el administrador: elige contraseña y queda adentro. */
export async function elegirClave(token: string, _: Estado, f: FormData): Promise<Estado> {
  const i = await inquilinoActual()
  if (!i || i.estado !== 'activo') return { error: 'Este consultorio no está activo.' }
  if (!permitido(`clave:${await ipCliente()}`, 20, 15 * 60_000)) return { error: 'Demasiados intentos. Esperá 15 minutos.' }
  const r = claveZ.safeParse(f.get('clave'))
  if (!r.success) return { error: r.error.issues[0].message }
  const u = await consultarUno<{ id: number }>(
    `SELECT u.id FROM enlaces_acceso e JOIN usuarios u ON u.id = e.usuario_id
     WHERE e.token_hash = ? AND e.expira_en > UTC_TIMESTAMP() AND u.odontologo_id = ?`, [hashToken(String(token)), i.id])
  const usado = u && (await ejecutar('DELETE FROM enlaces_acceso WHERE token_hash = ?', [hashToken(String(token))])).affectedRows
  if (!u || !usado) return { error: 'Este enlace ya se usó o venció. Pedile uno nuevo al administrador.' }
  await ejecutar('UPDATE usuarios SET clave_hash = ? WHERE id = ?', [await hashClave(r.data), u.id])
  await ejecutar('DELETE FROM sesiones WHERE usuario_id = ?', [u.id])
  await abrirSesion(u.id)
  redirect('/admin')
}

export async function salir() {
  await cerrarSesion()
  redirect('/admin/ingresar')
}

export async function cambiarClave(_: Estado, f: FormData): Promise<Estado> {
  const u = await exigirSesion()
  const actual = await consultarUno<{ clave_hash: string }>('SELECT clave_hash FROM usuarios WHERE id = ?', [u.id])
  if (!(await verificarClave(String(f.get('actual') ?? ''), actual!.clave_hash))) return { error: 'La contraseña actual no es esa.' }
  const r = claveZ.safeParse(f.get('nueva'))
  if (!r.success) return { error: r.error.issues[0].message }
  await ejecutar('UPDATE usuarios SET clave_hash = ? WHERE id = ?', [await hashClave(r.data), u.id])
  await ejecutar('DELETE FROM sesiones WHERE usuario_id = ?', [u.id]) // cierra las demás sesiones abiertas
  await abrirSesion(u.id)
  return { ok: 'Contraseña cambiada.' }
}
