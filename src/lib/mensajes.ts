import { ejecutar, type Conexion } from './db'
import { fechaLarga } from './fechas'
import type { Configuracion, Turno } from './tipos'

// Textos que salen por WhatsApp fuera de una conversación (avisos y recordatorios).

const primerNombre = (n: string) => n.trim().split(/\s+/)[0]
const enlace = (t: Turno) => `${process.env.APP_URL || 'http://localhost:3000'}/turno/${t.token}`
const cuando = (t: Turno) => `*${fechaLarga(t.fecha)} a las ${t.hora_inicio}*`
const lugar = (c: Configuracion) => [c.direccion, c.localidad].filter(Boolean).join(', ')

export function datosTurno(t: Turno, c: Configuracion) {
  return [
    `📅 ${cuando(t)}`,
    `🦷 ${t.servicio}`,
    `💳 ${t.obra_social}`,
    lugar(c) && `📍 ${lugar(c)}`,
    t.indicaciones && `\n${t.indicaciones}`,
  ].filter(Boolean).join('\n')
}

export type TipoAviso = 'reservado' | 'confirmado' | 'cancelado' | 'reprogramado' | 'recordatorio'

export function textoAviso(tipo: TipoAviso, t: Turno, c: Configuracion): string {
  const n = primerNombre(t.paciente)
  switch (tipo) {
    case 'reservado':
      return t.estado === 'pendiente'
        ? `Hola ${n}, recibimos tu pedido de turno en ${c.nombre_consultorio}.\n\n${datosTurno(t, c)}\n\nTe avisamos por acá apenas lo confirmemos.\nVer o cancelar: ${enlace(t)}`
        : `Hola ${n}, tu turno en ${c.nombre_consultorio} quedó confirmado.\n\n${datosTurno(t, c)}\n\nVer, cambiar o cancelar: ${enlace(t)}`
    case 'confirmado':
      return `Hola ${n}, confirmamos tu turno en ${c.nombre_consultorio}.\n\n${datosTurno(t, c)}\n\nVer, cambiar o cancelar: ${enlace(t)}`
    case 'reprogramado':
      return `Hola ${n}, tu turno en ${c.nombre_consultorio} cambió de horario.\n\n${datosTurno(t, c)}\n\nVer, cambiar o cancelar: ${enlace(t)}`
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
    `INSERT INTO wa_salientes (telefono, texto, tipo, turno_id, creado_en) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())`,
    [tel, textoAviso(tipo, t, c), tipo, t.id], con)
}
