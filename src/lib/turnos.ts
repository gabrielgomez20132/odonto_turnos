import { randomBytes } from 'node:crypto'
import type { PoolConnection } from 'mysql2/promise'
import { consultar, consultarUno, ejecutar, transaccion, type Conexion } from './db'
import { configuracion } from './catalogo'
import { disponibilidad, turnosOcupados } from './disponibilidad'
import { aHora, aMinutos, ahora, faltanMinutos, hoy } from './fechas'
import { encolar } from './mensajes'
import type { EstadoTurno, Origen, Paciente, Servicio, Turno } from './tipos'

/** Error con un mensaje pensado para mostrarle a la persona. */
export class ErrorTurno extends Error {
  constructor(public codigo: 'ocupado' | 'limite' | 'datos' | 'tarde' | 'estado', mensaje: string) {
    super(mensaje)
  }
}

const SELECT = `
  SELECT t.*, p.nombre AS paciente, p.dni, p.nro_credencial, s.nombre AS servicio, s.duracion_min,
         o.nombre AS obra_social, o.indicaciones,
         c.nombre AS consultorio, c.direccion, c.localidad, c.mapa_url
  FROM turnos t
  JOIN pacientes p ON p.id = t.paciente_id
  JOIN servicios s ON s.id = t.servicio_id
  JOIN obras_sociales o ON o.id = t.obra_social_id
  JOIN consultorios c ON c.id = t.consultorio_id
  WHERE t.odontologo_id = ?`

const limpiar = (t: Turno): Turno => ({ ...t, hora_inicio: t.hora_inicio.slice(0, 5), hora_fin: t.hora_fin.slice(0, 5) })

export async function turnosEntre(od: number, desde: string, hasta: string, conCancelados = false) {
  return (await consultar<Turno>(
    `${SELECT} AND t.fecha BETWEEN ? AND ? ${conCancelados ? '' : "AND t.estado <> 'cancelado'"} ORDER BY t.fecha, t.hora_inicio, t.id`,
    [od, desde, hasta])).map(limpiar)
}
export async function turnoPorId(od: number, id: number, con?: Conexion) {
  const t = await consultarUno<Turno>(`${SELECT} AND t.id = ?`, [od, id], con)
  return t && limpiar(t)
}
export async function turnoPorToken(od: number, token: string) {
  if (!/^[0-9a-f]{32}$/.test(token)) return null
  const t = await consultarUno<Turno>(`${SELECT} AND t.token = ?`, [od, token])
  return t && limpiar(t)
}
export async function turnosDePaciente(od: number, pacienteId: number) {
  return (await consultar<Turno>(`${SELECT} AND t.paciente_id = ? ORDER BY t.fecha DESC, t.hora_inicio DESC`, [od, pacienteId])).map(limpiar)
}
/** Turnos que todavía no empezaron, asociados a un teléfono. */
export async function proximosPorTelefono(od: number, telefono: string) {
  const a = ahora()
  return (await consultar<Turno>(
    `${SELECT} AND t.telefono = ? AND t.estado IN ('pendiente','confirmado')
     AND (t.fecha > ? OR (t.fecha = ? AND t.hora_inicio > ?)) ORDER BY t.fecha, t.hora_inicio LIMIT 8`,
    [od, telefono, a.fecha, a.fecha, a.hora])).map(limpiar)
}

// Todas las escrituras de la agenda pasan por este candado, así dos personas
// que confirman el mismo horario a la vez no pueden quedar las dos con el turno.
// Es uno por odontólogo: las reservas de uno no frenan a los demás.
const candado = (con: PoolConnection, od: number) => con.query('SELECT odontologo_id FROM configuracion WHERE odontologo_id = ? FOR UPDATE', [od])

async function exigirLibre(con: PoolConnection, od: number, o: { consultorioId: number; duracion: number; fecha: string; hora: string; interno: boolean; excluirId?: number }) {
  if (o.interno) {
    // El consultorio puede dar sobreturnos fuera del horario habitual, pero nunca encima de otro turno.
    const ini = aMinutos(o.hora)
    const choca = (await turnosOcupados(od, o.fecha, o.fecha, con, o.excluirId)).some((x) => ini < x.hasta && ini + o.duracion > x.desde)
    if (choca) throw new ErrorTurno('ocupado', 'Ya hay otro turno en ese horario.')
    if (ini + o.duracion > 1440) throw new ErrorTurno('datos', 'El turno terminaría después de medianoche.')
    return
  }
  const [dia] = await disponibilidad(od, o.consultorioId, o.duracion, o.fecha, o.fecha, { con, excluirId: o.excluirId })
  if (!dia?.franjas.some((f) => f.libre && f.hora === o.hora)) {
    throw new ErrorTurno('ocupado', 'Ese horario se acaba de ocupar. Elegí otro, por favor.')
  }
}

export type DatosPaciente = {
  id?: number
  nombre?: string
  dni?: string | null
  email?: string | null
  nroCredencial?: string | null
}

async function resolverPaciente(con: PoolConnection, od: number, d: DatosPaciente, telefono: string | null, obraSocialId: number, interno: boolean) {
  let p: Paciente | null = null
  if (d.id) p = await consultarUno<Paciente>('SELECT * FROM pacientes WHERE odontologo_id = ? AND id = ?', [od, d.id], con)
  else if (d.dni) p = await consultarUno<Paciente>('SELECT * FROM pacientes WHERE odontologo_id = ? AND dni = ?', [od, d.dni], con)

  if (p) {
    // Conocer un DNI no alcanza para cambiar la ficha de otra persona: solo se actualiza
    // si carga el consultorio, si el teléfono coincide o si la ficha no tenía teléfono.
    if (interno || !p.telefono || p.telefono === telefono) {
      await ejecutar(
        `UPDATE pacientes SET telefono = COALESCE(telefono, ?), email = COALESCE(?, email),
         obra_social_id = ?, nro_credencial = COALESCE(?, nro_credencial) WHERE id = ?`,
        [telefono, d.email || null, obraSocialId, d.nroCredencial || null, p.id], con)
    }
    return p.id
  }
  if (!d.nombre) throw new ErrorTurno('datos', 'Falta el nombre del paciente.')
  const r = await ejecutar(
    `INSERT INTO pacientes (odontologo_id, nombre, dni, telefono, email, obra_social_id, nro_credencial, creado_en)
     VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
    [od, d.nombre, d.dni || null, telefono, d.email || null, obraSocialId, d.nroCredencial || null], con)
  return r.insertId
}

export async function crearTurno(od: number, o: {
  consultorioId: number; servicioId: number; obraSocialId: number; fecha: string; hora: string
  paciente: DatosPaciente; telefono: string | null; origen: Origen; nota?: string
  /** Mandar aviso por WhatsApp (el bot no lo necesita: ya respondió en la charla). */
  avisar?: boolean
}): Promise<Turno> {
  const interno = o.origen === 'consultorio'
  return transaccion(async (con) => {
    await candado(con, od)
    const cfg = await configuracion(od, con)
    const servicio = await consultarUno<Servicio>(
      `SELECT * FROM servicios WHERE odontologo_id = ? AND id = ? ${interno ? '' : 'AND activo = 1'}`, [od, o.servicioId], con)
    const obra = await consultarUno<{ id: number }>(
      `SELECT id FROM obras_sociales WHERE odontologo_id = ? AND id = ? ${interno ? '' : 'AND activa = 1'}`, [od, o.obraSocialId], con)
    const lugar = await consultarUno<{ id: number }>(
      'SELECT id FROM consultorios WHERE odontologo_id = ? AND id = ? AND activo = 1', [od, o.consultorioId], con)
    if (!lugar) throw new ErrorTurno('datos', 'Ese consultorio ya no está disponible.')
    if (!servicio || !obra) throw new ErrorTurno('datos', 'Ese tratamiento u obra social ya no está disponible.')
    await exigirLibre(con, od, { consultorioId: o.consultorioId, duracion: servicio.duracion_min, fecha: o.fecha, hora: o.hora, interno })

    const pacienteId = await resolverPaciente(con, od, o.paciente, o.telefono, o.obraSocialId, interno)
    if (!interno) {
      const n = await consultarUno<{ n: number }>(
        `SELECT COUNT(*) AS n FROM turnos WHERE paciente_id = ? AND estado IN ('pendiente','confirmado') AND fecha >= ?`,
        [pacienteId, hoy()], con)
      if (n!.n >= cfg.max_turnos_paciente) {
        throw new ErrorTurno('limite', `Ya tenés ${n!.n} ${n!.n === 1 ? 'turno pendiente' : 'turnos pendientes'}. Si necesitás otro, escribinos.`)
      }
    }

    const estado: EstadoTurno = interno || cfg.confirmacion_automatica ? 'confirmado' : 'pendiente'
    const r = await ejecutar(
      `INSERT INTO turnos (odontologo_id, consultorio_id, token, paciente_id, servicio_id, obra_social_id, telefono, fecha, hora_inicio, hora_fin, estado, origen, nota, creado_en, actualizado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
      [od, o.consultorioId, randomBytes(16).toString('hex'), pacienteId, o.servicioId, o.obraSocialId, o.telefono, o.fecha, o.hora,
        aHora(aMinutos(o.hora) + servicio.duracion_min), estado, o.origen, o.nota ?? ''], con)
    const t = (await turnoPorId(od, r.insertId, con))!
    if (o.avisar) await encolar('reservado', t, cfg, con)
    return t
  })
}

const activo = (t: Turno | null): t is Turno => !!t && (t.estado === 'pendiente' || t.estado === 'confirmado')

function exigirATiempo(t: Turno, horas: number) {
  if (faltanMinutos(t.fecha, t.hora_inicio) < horas * 60) {
    throw new ErrorTurno('tarde', faltanMinutos(t.fecha, t.hora_inicio) <= 0
      ? 'Ese turno ya pasó.'
      : `Falta muy poco para el turno (menos de ${horas} h). Escribinos por WhatsApp para avisar.`)
  }
}

export async function cancelarTurno(od: number, id: number, por: 'paciente' | 'consultorio', avisar = false) {
  return transaccion(async (con) => {
    await candado(con, od)
    const cfg = await configuracion(od, con)
    const t = await turnoPorId(od, id, con)
    if (!activo(t)) throw new ErrorTurno('estado', 'Ese turno ya no está activo.')
    if (por === 'paciente') exigirATiempo(t, cfg.cancelacion_min_horas)
    await ejecutar(`UPDATE turnos SET estado = 'cancelado', cancelado_por = ?, actualizado_en = UTC_TIMESTAMP() WHERE id = ?`, [por, id], con)
    if (avisar) await encolar('cancelado', t, cfg, con)
    return (await turnoPorId(od, id, con))!
  })
}

export async function reprogramarTurno(od: number, id: number, fecha: string, hora: string, por: 'paciente' | 'consultorio', avisar = false) {
  return transaccion(async (con) => {
    await candado(con, od)
    const cfg = await configuracion(od, con)
    const t = await turnoPorId(od, id, con)
    if (!activo(t)) throw new ErrorTurno('estado', 'Ese turno ya no está activo.')
    if (por === 'paciente') exigirATiempo(t, cfg.cancelacion_min_horas)
    const interno = por === 'consultorio'
    // Se conserva la duración con la que se dio el turno, aunque después haya cambiado la del tratamiento.
    const dur = aMinutos(t.hora_fin) - aMinutos(t.hora_inicio)
    await exigirLibre(con, od, { consultorioId: t.consultorio_id, duracion: dur, fecha, hora, interno, excluirId: id })
    const estado: EstadoTurno = interno || cfg.confirmacion_automatica ? 'confirmado' : 'pendiente'
    await ejecutar(
      `UPDATE turnos SET fecha = ?, hora_inicio = ?, hora_fin = ?, estado = ?, asistencia_confirmada = 0,
       recordatorio_en = NULL, actualizado_en = UTC_TIMESTAMP() WHERE id = ?`,
      [fecha, hora, aHora(aMinutos(hora) + dur), estado, id], con)
    const nuevo = (await turnoPorId(od, id, con))!
    if (avisar) await encolar('reprogramado', nuevo, cfg, con)
    return nuevo
  })
}

/** Cambios de estado que hace el consultorio (confirmar, atendido, ausente, reactivar). */
export async function cambiarEstado(od: number, id: number, estado: Exclude<EstadoTurno, 'cancelado'>, avisar = false) {
  return transaccion(async (con) => {
    await candado(con, od)
    const t = await turnoPorId(od, id, con)
    if (!t) throw new ErrorTurno('estado', 'No encontramos ese turno.')
    if (t.estado === 'cancelado') {
      await exigirLibre(con, od, { consultorioId: t.consultorio_id, duracion: aMinutos(t.hora_fin) - aMinutos(t.hora_inicio), fecha: t.fecha, hora: t.hora_inicio, interno: true, excluirId: id })
    }
    await ejecutar(`UPDATE turnos SET estado = ?, cancelado_por = NULL, actualizado_en = UTC_TIMESTAMP() WHERE id = ?`, [estado, id], con)
    const nuevo = (await turnoPorId(od, id, con))!
    if (avisar && estado === 'confirmado') await encolar('confirmado', nuevo, await configuracion(od, con), con)
    return nuevo
  })
}

export const marcarAsistencia = (od: number, id: number) =>
  ejecutar(`UPDATE turnos SET asistencia_confirmada = 1, actualizado_en = UTC_TIMESTAMP() WHERE odontologo_id = ? AND id = ? AND estado IN ('pendiente','confirmado')`, [od, id])
