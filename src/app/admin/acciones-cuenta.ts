'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { hashClave, verificarClave } from '@/lib/claves'
import { consultarUno, ejecutar } from '@/lib/db'
import { permitido } from '@/lib/limite'
import { abrirSesion, cerrarSesion, exigirSesion, ipCliente } from '@/lib/sesion'
import type { Estado } from './tipos-estado'

export async function ingresar(_: Estado, f: FormData): Promise<Estado> {
  const email = String(f.get('email') ?? '').trim().toLowerCase()
  if (!permitido(`ingreso:${await ipCliente()}`, 10, 15 * 60_000)) return { error: 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.' }
  const u = await consultarUno<{ id: number; clave_hash: string }>('SELECT id, clave_hash FROM usuarios WHERE email = ?', [email])
  if (!u || !(await verificarClave(String(f.get('clave') ?? ''), u.clave_hash))) return { error: 'El correo o la contraseña no coinciden.' }
  await abrirSesion(u.id)
  redirect('/admin')
}

const claveZ = z.string().min(8, 'La contraseña tiene que tener al menos 8 caracteres.').max(200)

/** Solo funciona mientras no exista ningún usuario. */
export async function crearPrimeraCuenta(_: Estado, f: FormData): Promise<Estado> {
  const r = z.object({
    nombre: z.string().trim().min(2, 'Escribí tu nombre.').max(120),
    email: z.email('Revisá el correo.').transform((s) => s.toLowerCase()),
    clave: claveZ,
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { error: r.error.issues[0].message }
  // El INSERT … SELECT evita que dos personas creen la "primera" cuenta a la vez.
  const x = await ejecutar(
    `INSERT INTO usuarios (nombre, email, clave_hash, creado_en)
     SELECT ?, ?, ?, UTC_TIMESTAMP() FROM configuracion WHERE id = 1 AND NOT EXISTS (SELECT 1 FROM (SELECT id FROM usuarios) u)`,
    [r.data.nombre, r.data.email, await hashClave(r.data.clave)])
  if (!x.affectedRows) return { error: 'Ya hay una cuenta creada. Ingresá con ella.' }
  await ejecutar("UPDATE configuracion SET nombre_profesional = ? WHERE id = 1 AND nombre_profesional = ''", [r.data.nombre])
  await abrirSesion(x.insertId)
  redirect('/admin/ajustes')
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
