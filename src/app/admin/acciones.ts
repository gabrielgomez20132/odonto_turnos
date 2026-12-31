'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { consultar, consultarUno, ejecutar, esDuplicado, transaccion } from '@/lib/db'
import { aMinutos, DIAS, hoy } from '@/lib/fechas'
import { feriados } from '@/lib/feriados'
import { consultorios, horarios } from '@/lib/catalogo'
import { exigirSesion } from '@/lib/sesion'
import type { Paciente } from '@/lib/tipos'
import { cambiarEstado, cancelarTurno, crearTurno, ErrorTurno, reprogramarTurno } from '@/lib/turnos'
import { descartarBorrador, guardarBorrador, publicarBorrador } from '@/lib/web'
import { webZ } from '@/lib/web-modelo'
import { dniZ, emailZ, erroresPorCampo, fechaZ, horaZ, idZ, nombreZ, telefonoZ } from '@/lib/validar'
import type { Estado } from './tipos-estado'

// Todas las acciones del backoffice verifican la sesión: se pueden invocar por POST sin pasar por la pantalla.
// Y toda escritura lleva "odontologo_id = od": un id de otro odontólogo simplemente no se encuentra.

const refrescar = () => revalidatePath('/', 'layout')
const casilla = z.preprocess((v) => v === 'on' || v === 'true' || v === '1', z.boolean())
const vacioANull = <T extends z.ZodType>(s: T) => z.preprocess((v) => (typeof v === 'string' && !v.trim() ? null : v), s.nullable())

async function intentar(fn: () => Promise<string>): Promise<Estado> {
  try {
    const ok = await fn()
    refrescar()
    return { ok }
  } catch (e) {
    if (e instanceof ErrorTurno) return { error: e.message }
    if (esDuplicado(e)) return { error: 'Ya existe uno con ese nombre.' }
    console.error(e)
    return { error: 'No se pudo guardar. Probá de nuevo.' }
  }
}

// ── Turnos ──────────────────────────────────────────────────────────

export async function accionTurno(id: number, que: 'confirmado' | 'atendido' | 'ausente' | 'cancelado', avisar: boolean): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  if (!idZ.safeParse(id).success) return { error: 'Turno inválido.' }
  return intentar(async () => {
    if (que === 'cancelado') { await cancelarTurno(od, id, 'consultorio', avisar); return 'Turno cancelado.' }
    if (!['confirmado', 'atendido', 'ausente'].includes(que)) throw new ErrorTurno('datos', 'Acción inválida.')
    await cambiarEstado(od, id, que, avisar)
    return { confirmado: 'Turno confirmado.', atendido: 'Marcado como atendido.', ausente: 'Marcado como ausente.' }[que]
  })
}

export async function moverTurno(id: number, fecha: string, hora: string, avisar: boolean): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  if (!fechaZ.safeParse(fecha).success || !horaZ.safeParse(hora).success) return { error: 'Elegí fecha y hora.' }
  return intentar(async () => { await reprogramarTurno(od, Number(id), fecha, hora, 'consultorio', avisar); return 'Turno cambiado.' })
}

export async function guardarNotaTurno(id: number, nota: string): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  return intentar(async () => {
    await ejecutar('UPDATE turnos SET nota_interna = ? WHERE odontologo_id = ? AND id = ?', [String(nota).slice(0, 5000), od, Number(id)])
    return 'Nota guardada.'
  })
}

export async function nuevoTurno(_: Estado, f: FormData): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const d = Object.fromEntries(f)
  const comun = z.object({ consultorioId: idZ, servicioId: idZ, obraSocialId: idZ, fecha: fechaZ, hora: horaZ, nota: z.string().trim().max(500).default(''), avisar: casilla }).safeParse(d)
  const persona = d.pacienteId
    ? z.object({ pacienteId: idZ }).safeParse(d)
    : z.object({ nombre: nombreZ, dni: vacioANull(dniZ), telefono: vacioANull(telefonoZ) }).safeParse(d)
  if (!comun.success || !persona.success) {
    return { campos: { ...(comun.error && erroresPorCampo(comun.error)), ...(persona.error && erroresPorCampo(persona.error)) } }
  }
  const p = persona.data as { pacienteId?: number; nombre?: string; dni?: string | null; telefono?: string | null }
  try {
    let telefono = p.telefono ?? null
    if (p.pacienteId) telefono = (await consultarUno<Paciente>('SELECT * FROM pacientes WHERE odontologo_id = ? AND id = ?', [od, p.pacienteId]))?.telefono ?? null
    await crearTurno(od, { ...comun.data, telefono, origen: 'consultorio', paciente: { id: p.pacienteId, nombre: p.nombre, dni: p.dni } })
  } catch (e) {
    if (e instanceof ErrorTurno) return { error: e.message }
    throw e
  }
  refrescar()
  redirect(`/admin?fecha=${comun.data.fecha}`)
}

// ── Pacientes ───────────────────────────────────────────────────────

export async function buscarPacientes(texto: string) {
  const { odontologo_id: od } = await exigirSesion()
  const t = `%${String(texto).trim().replace(/[%_\\]/g, '\\$&')}%`
  if (t.length < 4) return []
  return consultar<Pick<Paciente, 'id' | 'nombre' | 'dni' | 'telefono' | 'obra_social_id'>>(
    'SELECT id, nombre, dni, telefono, obra_social_id FROM pacientes WHERE odontologo_id = ? AND (nombre LIKE ? OR dni LIKE ? OR telefono LIKE ?) ORDER BY nombre LIMIT 8', [od, t, t, t])
}

export async function guardarPaciente(id: number, _: Estado, f: FormData): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const r = z.object({
    nombre: nombreZ, dni: vacioANull(dniZ), telefono: vacioANull(telefonoZ), email: vacioANull(emailZ),
    fecha_nacimiento: vacioANull(fechaZ), obra_social_id: vacioANull(idZ), nro_credencial: vacioANull(z.string().trim().max(60)),
    notas: vacioANull(z.string().max(10000)),
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  try {
    const antes = await consultarUno<Paciente>('SELECT * FROM pacientes WHERE odontologo_id = ? AND id = ?', [od, id])
    if (!antes) return { error: 'No encontramos ese paciente.' }
    if (r.data.obra_social_id && !(await consultarUno('SELECT id FROM obras_sociales WHERE odontologo_id = ? AND id = ?', [od, r.data.obra_social_id]))) return { error: 'No encontramos esa obra social.' }
    await ejecutar('UPDATE pacientes SET ? WHERE odontologo_id = ? AND id = ?', [r.data, od, id])
    // Los avisos salen al teléfono de cada turno: si cambió el de la ficha, se actualizan los que vienen.
    if (r.data.telefono && antes?.telefono !== r.data.telefono) {
      await ejecutar("UPDATE turnos SET telefono = ? WHERE odontologo_id = ? AND paciente_id = ? AND fecha >= ? AND estado IN ('pendiente','confirmado') AND telefono <=> ?",
        [r.data.telefono, od, id, hoy(), antes?.telefono ?? null])
    }
  } catch (e) {
    if (esDuplicado(e)) return { campos: { dni: 'Ya hay otro paciente con ese DNI.' } }
    throw e
  }
  refrescar()
  return { ok: 'Ficha guardada.' }
}

// ── Obras sociales y tratamientos ───────────────────────────────────

export async function guardarObra(_: Estado, f: FormData): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const r = z.object({
    id: vacioANull(idZ), nombre: z.string().trim().min(2, 'Escribí el nombre.').max(120),
    indicaciones: z.string().trim().max(500).default(''), pide_credencial: casilla,
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  const { id, ...d } = r.data
  return intentar(async () => {
    if (id) await ejecutar('UPDATE obras_sociales SET ? WHERE odontologo_id = ? AND id = ?', [d, od, id])
    else await ejecutar('INSERT INTO obras_sociales SET ?', [{ ...d, odontologo_id: od, activa: 1, orden: 40 }])
    return id ? 'Obra social guardada.' : 'Obra social agregada.'
  })
}

export async function guardarServicio(_: Estado, f: FormData): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const r = z.object({
    id: vacioANull(idZ), nombre: z.string().trim().min(2, 'Escribí el nombre.').max(120),
    descripcion: z.string().trim().max(500).default(''),
    duracion_min: z.coerce.number().int().min(10, 'Mínimo 10 minutos.').max(480, 'Máximo 8 horas.'),
    precio: vacioANull(z.coerce.number('Escribí solo números.').int().min(0).max(4_000_000_000)),
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  const { id, ...d } = r.data
  return intentar(async () => {
    if (id) await ejecutar('UPDATE servicios SET ? WHERE odontologo_id = ? AND id = ?', [d, od, id])
    else await ejecutar('INSERT INTO servicios SET ?', [{ ...d, odontologo_id: od, activo: 1, orden: 80 }])
    return id ? 'Tratamiento guardado.' : 'Tratamiento agregado.'
  })
}

export async function activar(tabla: 'obras_sociales' | 'servicios', id: number, activo: boolean): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const sql = {
    obras_sociales: 'UPDATE obras_sociales SET activa = ? WHERE odontologo_id = ? AND id = ?',
    servicios: 'UPDATE servicios SET activo = ? WHERE odontologo_id = ? AND id = ?',
  }[tabla]
  if (!sql) return { error: 'Acción inválida.' }
  return intentar(async () => { await ejecutar(sql, [activo ? 1 : 0, od, Number(id)]); return activo ? 'Activado.' : 'Desactivado.' })
}

/** Borra si nunca se usó; si ya tiene turnos, no se puede y hay que desactivar. */
export async function borrar(tabla: 'obras_sociales' | 'servicios', id: number): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const sql = { obras_sociales: 'DELETE FROM obras_sociales WHERE odontologo_id = ? AND id = ?', servicios: 'DELETE FROM servicios WHERE odontologo_id = ? AND id = ?' }[tabla]
  if (!sql) return { error: 'Acción inválida.' }
  try {
    await ejecutar(sql, [od, Number(id)])
  } catch (e) {
    if ((e as { code?: string }).code?.startsWith('ER_ROW_IS_REFERENCED')) return { error: 'Tiene turnos cargados, así que no se puede borrar. Desactivalo para que deje de aparecer.' }
    throw e
  }
  refrescar()
  return { ok: 'Borrado.' }
}

// ── Horarios ────────────────────────────────────────────────────────

export async function guardarHorarios(consultorioId: number, franjas: { dia_semana: number; desde: string; hasta: string }[]): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const cs = await consultorios(od)
  if (!cs.some((c) => c.id === consultorioId)) return { error: 'No encontramos ese consultorio.' }
  const r = z.array(z.object({ dia_semana: z.number().int().min(0).max(6), desde: horaZ, hasta: horaZ })).max(42).safeParse(franjas)
  if (!r.success) return { error: 'Completá todas las horas.' }
  const orden = [...r.data].sort((a, b) => a.dia_semana - b.dia_semana || a.desde.localeCompare(b.desde))
  for (const [i, h] of orden.entries()) {
    if (aMinutos(h.hasta) <= aMinutos(h.desde)) return { error: `La franja de ${h.desde} a ${h.hasta} termina antes de empezar.` }
    const sig = orden[i + 1]
    if (sig?.dia_semana === h.dia_semana && sig.desde < h.hasta) return { error: `Hay franjas que se pisan: ${h.desde} a ${h.hasta} y ${sig.desde} a ${sig.hasta}.` }
  }
  // Es una sola persona: no puede atender en dos lugares a la misma hora.
  const otros = (await horarios(od)).filter((x) => x.consultorio_id !== consultorioId)
  for (const h of orden) {
    const x = otros.find((o) => o.dia_semana === h.dia_semana && o.desde < h.hasta && o.hasta > h.desde)
    if (x) return { error: `El ${DIAS[h.dia_semana]} de ${x.desde} a ${x.hasta} ya atendés en ${cs.find((c) => c.id === x.consultorio_id)?.nombre}. No se pueden pisar.` }
  }
  return intentar(async () => {
    await transaccion(async (con) => {
      await ejecutar('DELETE FROM horarios WHERE consultorio_id = ?', [consultorioId], con)
      for (const h of orden) await ejecutar('INSERT INTO horarios SET ?', [{ ...h, consultorio_id: consultorioId }], con)
    })
    return 'Horarios guardados.'
  })
}

export async function agregarBloqueo(_: Estado, f: FormData): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const r = z.object({
    fecha_desde: fechaZ, fecha_hasta: vacioANull(fechaZ), hora_desde: vacioANull(horaZ), hora_hasta: vacioANull(horaZ),
    motivo: z.string().trim().max(160).default(''), consultorio_id: vacioANull(idZ),
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  if (r.data.consultorio_id && !(await consultorios(od)).some((c) => c.id === r.data.consultorio_id)) return { error: 'No encontramos ese consultorio.' }
  const d = { ...r.data, fecha_hasta: r.data.fecha_hasta ?? r.data.fecha_desde }
  if (d.fecha_hasta < d.fecha_desde) return { campos: { fecha_hasta: 'Tiene que ser posterior al inicio.' } }
  if (!!d.hora_desde !== !!d.hora_hasta) return { campos: { hora_hasta: 'Completá las dos horas, o ninguna para bloquear el día entero.' } }
  if (d.hora_desde && d.hora_hasta! <= d.hora_desde) return { campos: { hora_hasta: 'Tiene que ser posterior al inicio.' } }
  const n = await consultarUno<{ n: number }>(
    `SELECT COUNT(*) n FROM turnos WHERE odontologo_id = ? AND estado IN ('pendiente','confirmado') AND fecha BETWEEN ? AND ? AND hora_inicio < ? AND hora_fin > ? AND consultorio_id = COALESCE(?, consultorio_id)`,
    [od, d.fecha_desde, d.fecha_hasta, d.hora_hasta ?? '24:00', d.hora_desde ?? '00:00', d.consultorio_id])
  return intentar(async () => {
    await ejecutar('INSERT INTO bloqueos SET ?', [{ ...d, odontologo_id: od }])
    return n!.n ? `Bloqueado. Ojo: ya hay ${n!.n} ${n!.n === 1 ? 'turno dado' : 'turnos dados'} en esas fechas, revisalos en la agenda.` : 'Bloqueado. Nadie va a poder sacar turno en esas fechas.'
  })
}

export async function quitarBloqueo(id: number): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  return intentar(async () => { await ejecutar('DELETE FROM bloqueos WHERE odontologo_id = ? AND id = ?', [od, Number(id)]); return 'Desbloqueado.' })
}

export async function cargarFeriados(): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  return intentar(async () => {
    const anio = Number(hoy().slice(0, 4))
    let n = 0
    for (const f of [...feriados(anio), ...feriados(anio + 1)].filter((x) => x.fecha >= hoy())) {
      const ya = await consultarUno('SELECT id FROM bloqueos WHERE odontologo_id = ? AND consultorio_id IS NULL AND fecha_desde <= ? AND fecha_hasta >= ? AND hora_desde IS NULL', [od, f.fecha, f.fecha])
      if (!ya) { await ejecutar('INSERT INTO bloqueos SET ?', [{ odontologo_id: od, fecha_desde: f.fecha, fecha_hasta: f.fecha, motivo: f.motivo }]); n++ }
    }
    return n ? `Agregamos ${n} ${n === 1 ? 'feriado' : 'feriados'}.` : 'Los feriados ya estaban cargados.'
  })
}

// ── Ajustes y WhatsApp ──────────────────────────────────────────────

const num = (min: number, max: number) => z.coerce.number().int().min(min, `Mínimo ${min}.`).max(max, `Máximo ${max}.`)
const texto = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres.`)

export async function guardarConsultorio(_: Estado, f: FormData): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const r = z.object({
    nombre_consultorio: texto(120).min(2, 'Escribí el nombre.'), nombre_profesional: texto(120), matricula: texto(60),
    telefono: z.preprocess((v) => v, z.union([z.literal(''), telefonoZ])), email: emailZ, instagram: texto(80).regex(/^@?[\w.]*$/, 'Solo el usuario, sin enlace.'),
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  return intentar(async () => { await ejecutar('UPDATE configuracion SET ? WHERE odontologo_id = ?', [r.data, od]); return 'Datos guardados.' })
}

export async function guardarReglas(_: Estado, f: FormData): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const r = z.object({
    intervalo_min: num(5, 120), anticipacion_min_horas: num(0, 168), anticipacion_max_dias: num(1, 365),
    cancelacion_min_horas: num(0, 168), max_turnos_paciente: num(1, 20), confirmacion_automatica: casilla,
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  return intentar(async () => { await ejecutar('UPDATE configuracion SET ? WHERE odontologo_id = ?', [r.data, od]); return 'Reglas guardadas.' })
}

export async function guardarBot(_: Estado, f: FormData): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const r = z.object({
    bot_activo: casilla, bot_modo: z.enum(['siempre', 'palabras']), bot_saludo: texto(500), bot_pausa_horas: num(0, 72),
    recordatorio_activo: casilla, recordatorio_horas: num(2, 72),
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  return intentar(async () => { await ejecutar('UPDATE configuracion SET ? WHERE odontologo_id = ?', [r.data, od]); return 'Cambios guardados.' })
}

export async function comandoWhatsApp(comando: 'vincular' | 'desvincular'): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  if (!['vincular', 'desvincular'].includes(comando)) return { error: 'Acción inválida.' }
  await ejecutar('UPDATE wa_estado SET comando = ?, aviso = NULL WHERE odontologo_id = ?', [comando, od])
  return { ok: '' }
}

export async function chatBot(jid: string, que: 'silenciar' | 'reanudar' | 'atendido'): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  if (que === 'atendido') {
    return intentar(async () => {
      await ejecutar('UPDATE wa_conversaciones SET pide_atencion = NULL WHERE odontologo_id = ? AND jid = ?', [od, String(jid)])
      return 'Listo, ya no figura como pendiente.'
    })
  }
  return intentar(async () => {
    await ejecutar(que === 'silenciar'
      ? 'UPDATE wa_conversaciones SET silenciado = 1, paso = NULL, datos = NULL WHERE odontologo_id = ? AND jid = ?'
      : 'UPDATE wa_conversaciones SET silenciado = 0, pausado_hasta = NULL, pide_atencion = NULL WHERE odontologo_id = ? AND jid = ?', [od, String(jid)])
    return que === 'silenciar' ? 'El bot no va a responder más en ese chat.' : 'El bot vuelve a responder en ese chat.'
  })
}

// ── Consultorios ────────────────────────────────────────────────────

/** Cuántos puede tener activos según lo contratado. */
async function cupo(od: number, excepto = 0) {
  return (await consultarUno<{ max: number; hay: number }>(
    `SELECT o.max_consultorios AS max, (SELECT COUNT(*) FROM consultorios c WHERE c.odontologo_id = o.id AND c.activo = 1 AND c.id <> ?) AS hay
     FROM odontologos o WHERE o.id = ?`, [excepto, od]))!
}
const SIN_CUPO = (max: number) => `Tu plan incluye ${max} ${max === 1 ? 'consultorio' : 'consultorios'}. Para sumar otro, pedíselo al administrador.`

export async function guardarSede(_: Estado, f: FormData): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const r = z.object({
    id: vacioANull(idZ), nombre: texto(120).min(2, 'Ponele un nombre para reconocerlo.'), direccion: texto(200), localidad: texto(120),
    mapa_url: z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Pegá el enlace completo, con https://' }).max(500)]),
  }).safeParse(Object.fromEntries(f))
  if (!r.success) return { campos: erroresPorCampo(r.error) }
  const { id, ...d } = r.data
  if (!id) { const c = await cupo(od); if (c.hay >= c.max) return { error: SIN_CUPO(c.max) } }
  return intentar(async () => {
    if (id) await ejecutar('UPDATE consultorios SET ? WHERE odontologo_id = ? AND id = ?', [d, od, id])
    else await ejecutar('INSERT INTO consultorios SET ?', [{ ...d, odontologo_id: od }])
    return id ? 'Consultorio guardado.' : 'Consultorio agregado. Ahora cargale los horarios.'
  })
}

export async function activarSede(id: number, activo: boolean): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const c = await cupo(od, Number(id))
  if (activo && c.hay >= c.max) return { error: SIN_CUPO(c.max) }
  if (!activo && !c.hay) return { error: 'Tiene que quedar al menos un consultorio activo.' }
  if (!activo) {
    const n = await consultarUno<{ n: number }>(
      `SELECT COUNT(*) AS n FROM turnos WHERE odontologo_id = ? AND consultorio_id = ? AND fecha >= ? AND estado IN ('pendiente','confirmado')`, [od, Number(id), hoy()])
    if (n!.n) return { error: `Tiene ${n!.n} ${n!.n === 1 ? 'turno próximo' : 'turnos próximos'}. Cancelalos o esperá a que pasen antes de desactivarlo.` }
  }
  return intentar(async () => {
    await ejecutar('UPDATE consultorios SET activo = ? WHERE odontologo_id = ? AND id = ?', [activo ? 1 : 0, od, Number(id)])
    return activo ? 'Consultorio activado.' : 'Consultorio desactivado.'
  })
}

// ── Página web ──────────────────────────────────────────────────────

export async function guardarWeb(dato: unknown): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  const r = webZ.safeParse(dato)
  if (!r.success) return { error: 'Hay un texto demasiado largo o un dato que no se entiende.' }
  await guardarBorrador(od, r.data)
  return { ok: '' }
}
export async function publicarWeb(): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  return intentar(async () => { await publicarBorrador(od); return 'Tu página está publicada.' })
}
export async function descartarWeb(): Promise<Estado> {
  const { odontologo_id: od } = await exigirSesion()
  return intentar(async () => { await descartarBorrador(od); return 'Descartamos los cambios.' })
}
