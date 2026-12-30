'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import type { Estado } from '@/app/admin/tipos-estado'
import { hashClave, verificarClave } from '@/lib/claves'
import { consultarUno, ejecutar, esDuplicado } from '@/lib/db'
import { slugDeHost, slugValido } from '@/lib/dominios'
import { permitido } from '@/lib/limite'
import { altaOdontologo, enlaceAcceso, ErrorAlta, odontologos } from '@/lib/plataforma'
import { abrirSesionAdmin, cerrarSesionAdmin, exigirAdministrador, ipCliente } from '@/lib/sesion'
import { erroresPorCampo, idZ, telefonoZ } from '@/lib/validar'

// Acciones del administrador. Solo funcionan en el dominio principal y con su sesión.

const enPlataforma = async () => slugDeHost((await headers()).get('host')) === null
const refrescar = () => revalidatePath('/', 'layout')

export async function ingresarAdmin(_: Estado, f: FormData): Promise<Estado> {
  if (!(await enPlataforma())) return { error: 'Ingresá desde la dirección principal.' }
  if (!permitido(`admin:${await ipCliente()}`, 8, 15 * 60_000)) return { error: 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.' }
  const a = await consultarUno<{ id: number; clave_hash: string }>('SELECT id, clave_hash FROM administradores WHERE email = ?', [String(f.get('email') ?? '').trim().toLowerCase()])
  if (!a || !(await verificarClave(String(f.get('clave') ?? ''), a.clave_hash))) return { error: 'El correo o la contraseña no coinciden.' }
  await abrirSesionAdmin(a.id)
  redirect('/admin')
}

const claveZ = z.string().min(8, 'La contraseña tiene que tener al menos 8 caracteres.').max(200)

/** Solo funciona mientras no exista ningún administrador. */
export async function crearAdministrador(_: Estado, f: FormData): Promise<Estado> {
  if (!(await enPlataforma())) return { error: 'Creá la cuenta desde la dirección principal.' }
  const r = z.object({
    nombre: z.string().trim().min(2, 'Escribí tu nombre.').max(120), email: z.email('Revisá el correo.').transform((s) => s.toLowerCase()), clave: claveZ,
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { error: r.error.issues[0].message }
  // Con id fijo, dos pedidos a la vez no pueden crear los dos la "primera" cuenta.
  const x = await ejecutar(
    `INSERT IGNORE INTO administradores (id, nombre, email, clave_hash, creado_en)
     SELECT 1, ?, ?, ?, UTC_TIMESTAMP() FROM plataforma WHERE id = 1 AND NOT EXISTS (SELECT 1 FROM (SELECT id FROM administradores) a)`,
    [r.data.nombre, r.data.email, await hashClave(r.data.clave)])
  if (!x.affectedRows) return { error: 'Ya hay un administrador. Ingresá con esa cuenta.' }
  await abrirSesionAdmin(1)
  redirect('/admin')
}

export async function salirAdmin() {
  await cerrarSesionAdmin()
  redirect('/admin/ingresar')
}

export async function cambiarClaveAdmin(_: Estado, f: FormData): Promise<Estado> {
  const a = await exigirAdministrador()
  const actual = await consultarUno<{ clave_hash: string }>('SELECT clave_hash FROM administradores WHERE id = ?', [a.id])
  if (!(await verificarClave(String(f.get('actual') ?? ''), actual!.clave_hash))) return { error: 'La contraseña actual no es esa.' }
  const r = claveZ.safeParse(f.get('nueva'))
  if (!r.success) return { error: r.error.issues[0].message }
  await ejecutar('UPDATE administradores SET clave_hash = ? WHERE id = ?', [await hashClave(r.data), a.id])
  await ejecutar('DELETE FROM sesiones_admin WHERE administrador_id = ?', [a.id])
  await abrirSesionAdmin(a.id)
  return { ok: 'Contraseña cambiada.' }
}

const plata = z.preprocess((v) => String(v ?? '').replace(/[.\s$]/g, '') || 0, z.coerce.number('Escribí solo números.').int().min(0).max(4_000_000_000))
const cantidad = z.coerce.number('Escribí un número.').int().min(1, 'Al menos 1.').max(100, 'Máximo 100.')
const slugZ = z.string().trim().toLowerCase().refine(slugValido, 'Solo minúsculas, números y guiones, por ejemplo dra-ana-perez.')
const emailObligatorio = z.email('Revisá el correo.').transform((s) => s.toLowerCase())

export type EstadoAlta = (Estado & { enlace?: string; nombre?: string; telefono?: string; id?: number }) | null

export async function crearOdontologo(_: EstadoAlta, f: FormData): Promise<EstadoAlta> {
  await exigirAdministrador()
  const r = z.object({
    nombre: z.string().trim().min(3, 'Escribí el nombre.').max(120), email: emailObligatorio, slug: slugZ,
    telefono: z.union([z.literal(''), telefonoZ]), localidad: z.string().trim().max(120).default(''), max_consultorios: cantidad, precio_mensual: plata,
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  const d = r.data
  try {
    const x = await altaOdontologo({ nombre: d.nombre, email: d.email, slug: d.slug, maxConsultorios: d.max_consultorios, precioMensual: d.precio_mensual, localidad: d.localidad })
    if (d.telefono) await ejecutar('UPDATE configuracion SET telefono = ? WHERE odontologo_id = ?', [d.telefono, x.id])
    refrescar()
    return { ok: 'Listo.', enlace: x.enlace, nombre: d.nombre, telefono: d.telefono, id: x.id }
  } catch (e) {
    if (e instanceof ErrorAlta) return { campos: { [e.campo]: e.message } }
    throw e
  }
}

export async function editarOdontologo(id: number, _: Estado, f: FormData): Promise<Estado> {
  await exigirAdministrador()
  const r = z.object({ nombre: z.string().trim().min(3, 'Escribí el nombre.').max(120), email: emailObligatorio, slug: slugZ, max_consultorios: cantidad, precio_mensual: plata, notas: z.string().max(5000).default('') }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  const [o] = await odontologos(idZ.parse(id))
  if (!o) return { error: 'No encontramos ese odontólogo.' }
  const { nombre, email, ...d } = r.data
  if (d.max_consultorios < o.consultorios) return { campos: { max_consultorios: `Hoy tiene ${o.consultorios} activos. Primero tiene que desactivar alguno.` } }
  try {
    await ejecutar('UPDATE odontologos SET ? WHERE id = ?', [d, id])
    await ejecutar('UPDATE usuarios SET nombre = ?, email = ? WHERE odontologo_id = ? ORDER BY id LIMIT 1', [nombre, email, id])
  } catch (e) {
    if (esDuplicado(e)) return { campos: { slug: 'Esa dirección ya la usa otro odontólogo.' } }
    throw e
  }
  refrescar()
  return { ok: d.slug === o.slug ? 'Datos guardados.' : 'Datos guardados. La dirección cambió: los enlaces viejos dejan de funcionar.' }
}

export async function cambiarSuspension(id: number, suspender: boolean): Promise<Estado> {
  await exigirAdministrador()
  await ejecutar('UPDATE odontologos SET estado = ? WHERE id = ?', [suspender ? 'suspendido' : 'activo', Number(id)])
  refrescar()
  return { ok: suspender ? 'Suspendido. Su página, su backoffice y su bot dejaron de funcionar; sus datos siguen guardados.' : 'Reactivado. Todo vuelve a funcionar como estaba.' }
}

export async function nuevoEnlace(id: number): Promise<EstadoAlta> {
  await exigirAdministrador()
  const u = await consultarUno<{ id: number; slug: string; nombre: string; telefono: string }>(
    `SELECT u.id, o.slug, u.nombre, c.telefono FROM usuarios u JOIN odontologos o ON o.id = u.odontologo_id JOIN configuracion c ON c.odontologo_id = o.id WHERE o.id = ? ORDER BY u.id LIMIT 1`, [Number(id)])
  return u ? { ok: 'Listo.', enlace: await enlaceAcceso(u.id, u.slug), nombre: u.nombre, telefono: u.telefono } : { error: 'No encontramos ese odontólogo.' }
}

export async function registrarPago(id: number, _: Estado, f: FormData): Promise<Estado> {
  await exigirAdministrador()
  const r = z.object({ periodo: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'Elegí el mes.'), importe: plata }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  try {
    await ejecutar('INSERT INTO pagos SET ?, creado_en = UTC_TIMESTAMP()', [{ ...r.data, odontologo_id: Number(id) }])
  } catch (e) {
    if (esDuplicado(e)) return { error: 'Ese mes ya figura pago.' }
    throw e
  }
  refrescar()
  return { ok: 'Pago registrado.' }
}
export async function borrarPago(id: number): Promise<Estado> {
  await exigirAdministrador()
  await ejecutar('DELETE FROM pagos WHERE id = ?', [Number(id)])
  refrescar()
  return { ok: 'Pago borrado.' }
}

export async function guardarPlataforma(_: Estado, f: FormData): Promise<Estado> {
  await exigirAdministrador()
  const r = z.object({ nombre: z.string().trim().min(2, 'Escribí el nombre.').max(120), telefono: z.union([z.literal(''), telefonoZ]), precio_base: plata, precio_adicional: plata }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  await ejecutar('UPDATE plataforma SET ? WHERE id = 1', [r.data])
  refrescar()
  return { ok: 'Guardado. Los precios nuevos se sugieren en las próximas altas; los de cada odontólogo no cambian solos.' }
}
