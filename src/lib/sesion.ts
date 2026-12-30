import { createHash, randomBytes } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { consultarUno, ejecutar } from './db'

const COOKIE = 'odonto_sesion'
const DIAS_SESION = 14
const hash = (t: string) => createHash('sha256').update(t).digest('hex')

export type Usuario = { id: number; nombre: string; email: string }

export async function abrirSesion(usuarioId: number) {
  const token = randomBytes(32).toString('hex')
  await ejecutar('DELETE FROM sesiones WHERE expira_en < UTC_TIMESTAMP()')
  await ejecutar('INSERT INTO sesiones (token_hash, usuario_id, expira_en) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? DAY)',
    [hash(token), usuarioId, DIAS_SESION])
  const https = (await headers()).get('x-forwarded-proto') === 'https' || (process.env.APP_URL ?? '').startsWith('https://')
  ;(await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: https, path: '/', maxAge: DIAS_SESION * 86400 })
}

export async function cerrarSesion() {
  const c = await cookies()
  const token = c.get(COOKIE)?.value
  if (token) await ejecutar('DELETE FROM sesiones WHERE token_hash = ?', [hash(token)])
  c.delete(COOKIE)
}

export const usuarioActual = cache(async (): Promise<Usuario | null> => {
  const token = (await cookies()).get(COOKIE)?.value
  if (!token) return null
  return consultarUno<Usuario>(
    `SELECT u.id, u.nombre, u.email FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.token_hash = ? AND s.expira_en > UTC_TIMESTAMP()`, [hash(token)])
})

/** Toda página y acción del backoffice empieza con esto. */
export async function exigirSesion(): Promise<Usuario> {
  const u = await usuarioActual()
  if (!u) redirect('/admin/ingresar')
  return u
}

export async function ipCliente() {
  const h = await headers()
  // El último valor es el que agrega nuestro proxy; los anteriores los puede inventar quien hace el pedido.
  return h.get('x-forwarded-for')?.split(',').at(-1)?.trim() || h.get('x-real-ip') || 'local'
}
