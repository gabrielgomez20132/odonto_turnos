import { consultar, consultarUno, type Conexion } from './db'
import { DIAS } from './fechas'
import type { Bloqueo, Configuracion, Consultorio, Horario, ObraSocial, Servicio } from './tipos'

// El primer parámetro de todo lo que lee o escribe datos es siempre el odontólogo (od).
// No hay ninguna función que devuelva datos sin saber de quién son.

export async function configuracion(od: number, con?: Conexion): Promise<Configuracion> {
  const c = await consultarUno<Configuracion & { web_publicada?: string; web_borrador?: string }>(
    `SELECT c.*, o.slug, (SELECT COUNT(*) FROM consultorios x WHERE x.odontologo_id = c.odontologo_id AND x.activo = 1) AS consultorios
     FROM configuracion c JOIN odontologos o ON o.id = c.odontologo_id WHERE c.odontologo_id = ?`, [od], con)
  if (!c) throw new Error(`Falta la configuración del odontólogo ${od}.`)
  delete c.web_publicada
  delete c.web_borrador
  return c
}

export const consultorios = (od: number, soloActivos = false, con?: Conexion) =>
  consultar<Consultorio>(`SELECT id, nombre, direccion, localidad, mapa_url, activo FROM consultorios WHERE odontologo_id = ? ${soloActivos ? 'AND activo = 1' : ''} ORDER BY activo DESC, id`, [od], con)

export const obrasSociales = (od: number, soloActivas = false) =>
  consultar<ObraSocial>(`SELECT id, nombre, indicaciones, pide_credencial, activa, orden FROM obras_sociales WHERE odontologo_id = ? ${soloActivas ? 'AND activa = 1' : ''} ORDER BY activa DESC, orden, nombre`, [od])

export const servicios = (od: number, soloActivos = false) =>
  consultar<Servicio>(`SELECT id, nombre, descripcion, duracion_min, precio, activo, orden FROM servicios WHERE odontologo_id = ? ${soloActivos ? 'AND activo = 1' : ''} ORDER BY activo DESC, orden, nombre`, [od])

/** Horarios de los consultorios activos del odontólogo (o de uno solo). */
export async function horarios(od: number, consultorioId?: number, con?: Conexion): Promise<Horario[]> {
  const filas = await consultar<Horario>(
    `SELECT h.* FROM horarios h JOIN consultorios c ON c.id = h.consultorio_id
     WHERE c.odontologo_id = ? AND ${consultorioId ? 'c.id = ?' : 'c.activo = 1'} ORDER BY h.dia_semana, h.desde`,
    consultorioId ? [od, consultorioId] : [od], con)
  return filas.map((h) => ({ ...h, desde: h.desde.slice(0, 5), hasta: h.hasta.slice(0, 5) }))
}

/** Bloqueos que tocan un período. Con consultorio, incluye los suyos y los que valen para todos. */
export async function bloqueos(od: number, desde: string, hasta = '9999-12-31', op: { consultorioId?: number; con?: Conexion } = {}): Promise<Bloqueo[]> {
  const filas = await consultar<Bloqueo>(
    `SELECT id, consultorio_id, fecha_desde, fecha_hasta, hora_desde, hora_hasta, motivo FROM bloqueos
     WHERE odontologo_id = ? AND fecha_hasta >= ? AND fecha_desde <= ? ${op.consultorioId ? 'AND (consultorio_id IS NULL OR consultorio_id = ?)' : ''}
     ORDER BY fecha_desde, hora_desde`, [od, desde, hasta, ...(op.consultorioId ? [op.consultorioId] : [])], op.con)
  return filas.map((b) => ({ ...b, hora_desde: b.hora_desde?.slice(0, 5) ?? null, hora_hasta: b.hora_hasta?.slice(0, 5) ?? null }))
}

/** Horario de atención agrupado, listo para mostrar: [{ dias: 'Lunes a viernes', franjas: '9:00 a 13:00 y 16:30 a 20:30' }] */
export function resumenHorarios(hs: Horario[]): { dias: string; franjas: string }[] {
  const porDia = [1, 2, 3, 4, 5, 6, 0].map((d) => ({
    d, texto: hs.filter((h) => h.dia_semana === d).map((h) => `${h.desde.replace(/^0/, '')} a ${h.hasta.replace(/^0/, '')}`).join(' y '),
  }))
  const grupos: { ini: number; fin: number; texto: string }[] = []
  for (const { d, texto } of porDia) {
    const ult = grupos.at(-1)
    if (ult && ult.texto === texto) ult.fin = d
    else grupos.push({ ini: d, fin: d, texto })
  }
  return grupos.filter((g) => g.texto).map((g) => {
    const [i, f] = [DIAS[g.ini], DIAS[g.fin]]
    const dias = g.ini === g.fin ? i : (g.fin || 7) - g.ini === 1 ? `${i} y ${f}` : `${i} a ${f}`
    return { dias: dias.charAt(0).toUpperCase() + dias.slice(1), franjas: g.texto }
  })
}
