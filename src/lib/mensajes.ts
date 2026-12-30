import { ejecutar, type Conexion } from './db'
import { urlDe } from './dominios'
import { fechaLarga } from './fechas'
import type { Configuracion, Turno } from './tipos'

// Textos que salen por WhatsApp fuera de una conversación (avisos y recordatorios).

const primerNombre = (n: string) => n.trim().split(/\s+/)[0]
const enlace = (t: Turno, c: Configuracion) => `${urlDe(c.slug)}/turno/${t.token}`
const cuando = (t: Turno) => `*${fechaLarga(t.fecha)} a las ${t.hora_inicio}*`

/** Con más de un consultorio se nombra cuál es, para que nadie vaya al equivocado. */
export function lugar(t: Pick<Turno, 'consultorio' | 'direccion' | 'localidad'>, c: Pick<Configuracion, 'consultorios'>) {
  const dir = [t.direccion, t.localidad].filter(Boolean).join(', ')
  return c.consultorios > 1 ? [t.consultorio, dir].filter(Boolean).join(': ') : dir
}

export function datosTurno(t: Turno, c: Configuracion) {
  return [
    `📅 ${cuando(t)}`,
    `🦷 ${t.servicio}`,
    `💳 ${t.obra_social}`,
    lugar(t, c) && `📍 ${lugar(t, c)}`,
    t.indicaciones && `\n${t.indicaciones}`,
  ].filter(Boolean).join('\n')
}

export type TipoAviso = 'reservado' | 'confirmado' | 'cancelado' | 'reprogramado' | 'recordatorio'

export function textoAviso(tipo: TipoAviso, t: Turno, c: Configuracion): string {
  const n = primerNombre(t.paciente)
  switch (tipo) {
    case 'reservado':
      return t.estado === 'pendiente'
        ? `Hola ${n}, recibimos tu pedido de turno en ${c.nombre_consultorio}.\n\n${datosTurno(t, c)}\n\nTe avisamos por acá apenas lo confirmemos.\nVer o cancelar: ${enlace(t, c)}`
        : `Hola ${n}, tu turno en ${c.nombre_consultorio} quedó confirmado.\n\n${datosTurno(t, c)}\n\nVer, cambiar o cancelar: ${enlace(t, c)}`
    case 'confirmado':
      return `Hola ${n}, confirmamos tu turno en ${c.nombre_consultorio}.\n\n${datosTurno(t, c)}\n\nVer, cambiar o cancelar: ${enlace(t, c)}`
    case 'reprogramado':
      return `Hola ${n}, tu turno en ${c.nombre_consultorio} cambió de horario.\n\n${datosTurno(t, c)}\n\nVer, cambiar o cancelar: ${enlace(t, c)}`
    case 'cancelado':
      return `Hola ${n}, tuvimos que cancelar tu turno del ${cuando(t)} en ${c.nombre_consultorio}. Escribí *turno* para elegir otro horario.`
    case 'recordatorio':
      return `Hola ${n}, te recordamos tu turno en ${c.nombre_consultorio}.\n\n${datosTurno(t, c)}\n\nRespondé *confirmo* si venís o *cancelo* si no podés, así liberamos el lugar.`
  }
}

export async function encolar(tipo: TipoAviso, t: Turno, c: Configuracion, con?: Conexion) {
  const tel = t.telefono
  if (!tel) return
  await ejecutar(
    `INSERT INTO wa_salientes (odontologo_id, telefono, texto, tipo, turno_id, creado_en) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
    [c.odontologo_id, tel, textoAviso(tipo, t, c), tipo, t.id], con)
}
