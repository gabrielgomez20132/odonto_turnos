import { consultar, type Conexion } from './db'
import { bloqueos as leerBloqueos, configuracion, horarios as leerHorarios } from './catalogo'
import { aHora, aMinutos, ahora, diaSemana, minutosAbs, sumarDias } from './fechas'
import type { Bloqueo, Horario } from './tipos'

export type Franja = { hora: string; libre: boolean }
export type DiaDisponible = { fecha: string; franjas: Franja[] }
export type Ocupado = { fecha: string; desde: number; hasta: number }

/** Bloqueos y turnos que tocan un día, como intervalos en minutos. */
export function ocupadosDelDia(fecha: string, turnos: Ocupado[], bloqueos: Bloqueo[]) {
  const r = turnos.filter((t) => t.fecha === fecha).map(({ desde, hasta }) => ({ desde, hasta }))
  for (const b of bloqueos) {
    if (fecha < b.fecha_desde || fecha > b.fecha_hasta) continue
    r.push({ desde: b.hora_desde ? aMinutos(b.hora_desde) : 0, hasta: b.hora_hasta ? aMinutos(b.hora_hasta) : 1440 })
  }
  return r
}

/**
 * Calcula los horarios de un día. Función pura: no toca la base.
 * `desdeAbs` es el primer momento reservable (ahora + anticipación mínima).
 */
export function calcularFranjas(o: {
  fecha: string; duracion: number; intervalo: number; horarios: Horario[]
  ocupados: { desde: number; hasta: number }[]; desdeAbs: number
}): Franja[] {
  const franjas: Franja[] = []
  for (const h of o.horarios.filter((x) => x.dia_semana === diaSemana(o.fecha))) {
    for (let ini = aMinutos(h.desde); ini + o.duracion <= aMinutos(h.hasta); ini += o.intervalo) {
      const fin = ini + o.duracion
      const pasado = minutosAbs(o.fecha, aHora(ini)) < o.desdeAbs
      const pisado = o.ocupados.some((x) => ini < x.hasta && fin > x.desde)
      franjas.push({ hora: aHora(ini), libre: !pasado && !pisado })
    }
  }
  return franjas.sort((a, b) => a.hora.localeCompare(b.hora))
}

/** Ocupación del odontólogo en todos sus consultorios: es una sola persona y no puede estar en dos a la vez. */
export async function turnosOcupados(od: number, desde: string, hasta: string, con?: Conexion, excluirId = 0): Promise<Ocupado[]> {
  const filas = await consultar<{ fecha: string; hora_inicio: string; hora_fin: string }>(
    `SELECT fecha, hora_inicio, hora_fin FROM turnos
     WHERE odontologo_id = ? AND fecha BETWEEN ? AND ? AND estado <> 'cancelado' AND id <> ?`, [od, desde, hasta, excluirId], con)
  return filas.map((f) => ({ fecha: f.fecha, desde: aMinutos(f.hora_inicio), hasta: aMinutos(f.hora_fin) }))
}

/**
 * Agenda libre de un consultorio para una duración dada, entre dos fechas. Respeta anticipación mínima y máxima.
 * Con `interno` (carga desde el backoffice) no hay anticipación: solo se descartan horarios ya pasados.
 */
export async function disponibilidad(
  od: number, consultorioId: number, duracion: number, desde: string, hasta: string,
  op: { con?: Conexion; excluirId?: number; interno?: boolean } = {},
): Promise<DiaDisponible[]> {
  const a = ahora()
  const cfg = await configuracion(od, op.con)
  const tope = sumarDias(a.fecha, op.interno ? 400 : cfg.anticipacion_max_dias)
  const ini = desde < a.fecha ? a.fecha : desde
  const fin = hasta > tope ? tope : hasta
  if (ini > fin) return []

  const [hs, bs, ts] = [
    await leerHorarios(od, consultorioId, op.con), await leerBloqueos(od, ini, fin, { consultorioId, con: op.con }), await turnosOcupados(od, ini, fin, op.con, op.excluirId),
  ]
  const desdeAbs = minutosAbs(a.fecha, a.hora) + (op.interno ? 0 : cfg.anticipacion_min_horas * 60)
  const dias: DiaDisponible[] = []
  for (let f = ini; f <= fin; f = sumarDias(f, 1)) {
    dias.push({
      fecha: f,
      franjas: calcularFranjas({
        fecha: f, duracion, intervalo: cfg.intervalo_min, horarios: hs, ocupados: ocupadosDelDia(f, ts, bs), desdeAbs,
      }),
    })
  }
  return dias
}
