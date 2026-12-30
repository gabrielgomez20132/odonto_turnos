import { consultar, consultarUno, type Conexion } from './db'
import { DIAS } from './fechas'
import type { Bloqueo, Configuracion, Horario, ObraSocial, Servicio } from './tipos'

export async function configuracion(con?: Conexion): Promise<Configuracion> {
  const c = await consultarUno<Configuracion>('SELECT * FROM configuracion WHERE id = 1', [], con)
  if (!c) throw new Error('Falta la configuración inicial. Corré "npm run db:setup".')
  return c
}

export const obrasSociales = (soloActivas = false) =>
  consultar<ObraSocial>(`SELECT * FROM obras_sociales ${soloActivas ? 'WHERE activa = 1' : ''} ORDER BY activa DESC, orden, nombre`)

export const servicios = (soloActivos = false) =>
  consultar<Servicio>(`SELECT * FROM servicios ${soloActivos ? 'WHERE activo = 1' : ''} ORDER BY activo DESC, orden, nombre`)

export async function horarios(con?: Conexion): Promise<Horario[]> {
  return (await consultar<Horario>('SELECT * FROM horarios ORDER BY dia_semana, desde', [], con)).map((h) => ({
    ...h, desde: h.desde.slice(0, 5), hasta: h.hasta.slice(0, 5),
  }))
}

export async function bloqueos(desde: string, hasta = '9999-12-31', con?: Conexion): Promise<Bloqueo[]> {
  const filas = await consultar<Bloqueo>(
    'SELECT * FROM bloqueos WHERE fecha_hasta >= ? AND fecha_desde <= ? ORDER BY fecha_desde, hora_desde', [desde, hasta], con)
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
