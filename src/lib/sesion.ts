import { randomBytes } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { consultarUno, ejecutar } from './db'
import { inquilinoActual } from './inquilino'
import { hashToken } from './sesion-token'

// Dos mundos separados: el odontólogo entra en su subdominio y el administrador en el dominio principal.
// Cada uno tiene su tabla de sesiones y su cookie, que el navegador solo manda a ese dominio.

const DIAS_SESION = 14
const TIPOS = {
  odontologo: { cookie: 'odonto_sesion', tabla: 'sesiones', columna: 'usuario_id' },
  administrador: { cookie: 'odonto_admin', tabla: 'sesiones_admin', columna: 'administrador_id' },
} as const
type Tipo = keyof typeof TIPOS

async function abrir(tipo: Tipo, id: number) {
  const { cookie, tabla, columna } = TIPOS[tipo]
  const token = randomBytes(32).toString('hex')
  await ejecutar(`DELETE FROM ${tabla} WHERE expira_en < UTC_TIMESTAMP()`)
  await ejecutar(`INSERT INTO ${tabla} (token_hash, ${columna}, expira_en) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? DAY)`, [hashToken(token), id, DIAS_SESION])
  ;(await cookies()).set(cookie, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: DIAS_SESION * 86400, secure: (process.env.APP_URL ?? '').startsWith('https://'),
  })
}
async function cerrar(tipo: Tipo) {
  const { cookie, tabla } = TIPOS[tipo]
  const c = await cookies()
  const token = c.get(cookie)?.value
  if (token) await ejecutar(`DELETE FROM ${tabla} WHERE token_hash = ?`, [hashToken(token)])
  c.delete(cookie)
}

// ── Odontólogo ──────────────────────────────────────────────────────

export type Usuario = { id: number; nombre: string; email: string; odontologo_id: number }

export const abrirSesion = (usuarioId: number) => abrir('odontologo', usuarioId)
export const cerrarSesion = () => cerrar('odontologo')

export const usuarioActual = cache(async (): Promise<Usuario | null> => {
  const token = (await cookies()).get(TIPOS.odontologo.cookie)?.value
  const i = await inquilinoActual()
  if (!token || !i || i.estado !== 'activo') return null
  // La sesión solo vale en el subdominio de su dueño, aunque alguien copie la cookie a otro.
  return consultarUno<Usuario>(
    `SELECT u.id, u.nombre, u.email, u.odontologo_id FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.token_hash = ? AND s.expira_en > UTC_TIMESTAMP() AND u.odontologo_id = ?`, [hashToken(token), i.id])
})

/** Toda página y acción del backoffice empieza con esto. `odontologo_id` es el único origen válido del "od". */
export async function exigirSesion(): Promise<Usuario> {
  const u = await usuarioActual()
  if (!u) redirect('/admin/ingresar')
  return u
}

// ── Administrador de la plataforma ──────────────────────────────────

export type Administrador = { id: number; nombre: string; email: string }

export const abrirSesionAdmin = (id: number) => abrir('administrador', id)
export const cerrarSesionAdmin = () => cerrar('administrador')

export const administradorActual = cache(async (): Promise<Administrador | null> => {
  const token = (await cookies()).get(TIPOS.administrador.cookie)?.value
  if (!token) return null
  return consultarUno<Administrador>(
    `SELECT a.id, a.nombre, a.email FROM sesiones_admin s JOIN administradores a ON a.id = s.administrador_id
     WHERE s.token_hash = ? AND s.expira_en > UTC_TIMESTAMP()`, [hashToken(token)])
})
export async function exigirAdministrador(): Promise<Administrador> {
  const a = await administradorActual()
  if (!a) redirect('/admin/ingresar')
  return a
}

export async function ipCliente() {
  const h = await headers()
  // El último valor es el que agrega nuestro proxy; los anteriores los puede inventar quien hace el pedido.
  return h.get('x-forwarded-for')?.split(',').at(-1)?.trim() || h.get('x-real-ip') || 'local'
}
