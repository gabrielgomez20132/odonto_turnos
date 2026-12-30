import { configuracion, consultorios, horarios, obrasSociales, resumenHorarios, servicios } from '@/lib/catalogo'
import { consultar, consultarUno, ejecutar } from '@/lib/db'
import { disponibilidad } from '@/lib/disponibilidad'
import { duracion, faltanMinutos, fechaCorta, fechaLarga, fechaRelativa, hoy, mayuscula, sumarDias } from '@/lib/fechas'
import { datosTurno, lugar } from '@/lib/mensajes'
import { normalizarTelefono } from '@/lib/telefono'
import type { Configuracion, Paciente, Turno } from '@/lib/tipos'
import { cancelarTurno, crearTurno, ErrorTurno, marcarAsistencia, proximosPorTelefono, reprogramarTurno, turnoPorId } from '@/lib/turnos'
import { dniValido, nombreValido } from '@/lib/validar'
import { elegir, esNo, esSi, leerDia, leerHora, listar, plano, type Opcion } from './texto'

// Motor de la conversación. No sabe nada de WhatsApp: recibe un texto y devuelve respuestas.
// Por eso se puede probar desde la terminal con "npm run bot:simular".

export type Entrada = {
  /** Odontólogo dueño del WhatsApp que recibió el mensaje. */
  od: number
  jid: string
  /** null cuando WhatsApp oculta el número de quien escribe. */
  telefono: string | null
  nombre: string
  texto: string
}

type Datos = {
  opciones?: Opcion[]
  pacienteId?: number
  nombre?: string
  dni?: string
  credencial?: string
  telefono?: string
  servicioId?: number
  consultorioId?: number
  obraSocialId?: number
  pideCredencial?: boolean
  fecha?: string
  hora?: string
  horas?: string[]
  desde?: string
  turnoId?: number
  /** Turno que se está cambiando de horario. */
  cambiar?: number
  fallos?: number
}
type Conv = { paso: string | null; datos: Datos }
type Ctx = Entrada & { cfg: Configuracion; conv: Conv }

const VENCE_MIN = 45
const DIAS_POR_PAGINA = 6
const PALABRAS = /\b(turnos?|cita|menu|obras? social(es)?|odontolog\w*|dentista|consultorio|atienden|muela|caries)\b/
const VOLVER = '\n\n_Escribí *menú* para volver al inicio._'

export async function procesar(e: Entrada): Promise<string[]> {
  const cfg = await configuracion(e.od)
  if (!cfg.bot_activo || !e.texto.trim()) return []

  const fila = await consultarUno<{ paso: string | null; datos: string | null; silenciado: boolean; pausado: number; vencida: number }>(
    `SELECT paso, datos, silenciado, (pausado_hasta IS NOT NULL AND pausado_hasta > UTC_TIMESTAMP()) AS pausado,
            (ultimo_en < UTC_TIMESTAMP() - INTERVAL ? MINUTE) AS vencida
     FROM wa_conversaciones WHERE odontologo_id = ? AND jid = ?`, [VENCE_MIN, e.od, e.jid])
  if (fila?.silenciado) return []

  const t = plano(e.texto)
  const recordado = e.telefono ? await respuestaARecordatorio(e.od, e.telefono, t) : null

  // Si el odontólogo está charlando con esta persona, el bot no se mete (salvo para confirmar o cancelar un recordatorio).
  if (fila?.pausado && !recordado) return []

  const conv: Conv = fila && !fila.vencida ? { paso: fila.paso, datos: JSON.parse(fila.datos || '{}') } : { paso: null, datos: {} }
  if (!recordado && !conv.paso && cfg.bot_modo === 'palabras' && !PALABRAS.test(t)) return []

  const ctx: Ctx = { ...e, cfg, conv }
  const r = recordado ?? await responder(ctx, t)
  await guardar(ctx)
  return r
}

async function guardar(c: Ctx) {
  await ejecutar(
    `INSERT INTO wa_conversaciones (odontologo_id, jid, telefono, nombre, paso, datos, atendido, ultimo_en) VALUES (?, ?, ?, ?, ?, ?, 1, UTC_TIMESTAMP())
     ON DUPLICATE KEY UPDATE telefono = COALESCE(VALUES(telefono), telefono), nombre = VALUES(nombre),
       paso = VALUES(paso), datos = VALUES(datos), atendido = 1, ultimo_en = VALUES(ultimo_en)`,
    [c.od, c.jid, c.telefono, c.nombre.slice(0, 120), c.conv.paso, JSON.stringify(c.conv.datos)])
}

/** El odontólogo respondió desde su celular: el bot se calla un rato en ese chat. */
export async function pausar(od: number, jid: string, telefono: string | null) {
  const cfg = await configuracion(od)
  if (!cfg.bot_pausa_horas) return
  // Queda anotado aunque el bot nunca haya hablado con esta persona: si el odontólogo le escribió
  // primero, el bot no debe meterse. Esas filas se borran solas al terminar la pausa.
  await ejecutar(
    `INSERT INTO wa_conversaciones (odontologo_id, jid, telefono, pausado_hasta, ultimo_en) VALUES (?, ?, ?, UTC_TIMESTAMP() + INTERVAL ? HOUR, UTC_TIMESTAMP())
     ON DUPLICATE KEY UPDATE pausado_hasta = VALUES(pausado_hasta), paso = NULL, datos = NULL`, [od, jid, telefono, cfg.bot_pausa_horas])
}

const ir = (c: Ctx, paso: string | null, datos: Datos = {}) => { c.conv = { paso, datos } }

async function respuestaARecordatorio(od: number, telefono: string, t: string): Promise<string[] | null> {
  const confirma = /^(si )?(confirmo|confirmado|confirmar|si confirmo|si voy|voy)$/.test(t)
  const cancela = /^(no )?(cancelo|no puedo|no voy|cancelar turno|cancelar el turno)$/.test(t)
  if (!confirma && !cancela) return null
  const turno = (await proximosPorTelefono(od, telefono)).find((x) => x.recordatorio_en && !(confirma && x.asistencia_confirmada))
  if (!turno) return null
  if (confirma) {
    await marcarAsistencia(od, turno.id)
    return [`¡Gracias! Te esperamos ${fechaRelativa(turno.fecha)} a las ${turno.hora_inicio}.`]
  }
  try {
    await cancelarTurno(od, turno.id, 'paciente')
    return [`Listo, cancelamos tu turno de ${fechaRelativa(turno.fecha)} a las ${turno.hora_inicio}. Si querés otro, escribí *turno*.`]
  } catch (e) {
    if (e instanceof ErrorTurno) return [`${e.message} Dejá tu mensaje acá y te responden apenas lo vean.`]
    throw e
  }
}

async function responder(c: Ctx, t: string): Promise<string[]> {
  if (/^(menu|inicio|volver|0|salir|empezar)$/.test(t)) return menu(c)
  const paso = c.conv.paso

  // Atajos que valen al empezar o desde el menú, para quien escribe una frase en vez de un número.
  if (!paso || paso === 'menu') {
    const porNumero = c.conv.datos.opciones && /^\d+$/.test(t) ? elegir(t, c.conv.datos.opciones)?.valor : null
    const intencion = porNumero
      ?? (/\b(cancelar|cambiar|reprogramar|mover|mis turnos|mi turno|anular)\b/.test(t) ? 'mios'
        : /\bobras? social|osep|osde|swiss|swift|pami|particular\b/.test(t) && !/\bturno\b/.test(t) ? 'obras'
        : /\b(direccion|donde (queda|esta|estan|atienden)|ubicacion|horarios?|a que hora)\b/.test(t) && !/\bturno\b/.test(t) ? 'lugar'
        : /\b(hablar|persona|humano|doctor|doctora|secretaria|consulta)\b/.test(t) && !/\bturno\b/.test(t) ? 'humano'
        : /\b(turno|cita|sacar|reservar)\b/.test(t) ? 'sacar' : null)
    switch (intencion) {
      case 'sacar': return empezarReserva(c)
      case 'mios': return misTurnos(c)
      case 'obras': return verObras(c)
      case 'lugar': return verLugar(c)
      case 'humano': return humano(c)
      default: return menu(c)
    }
  }

  switch (paso) {
    case 'quien': return elegirQuien(c)
    case 'servicio': return elegirServicio(c)
    case 'obra': return elegirObra(c)
    case 'consultorio': return elegirConsultorio(c)
    case 'dia': return elegirDia(c, t)
    case 'hora': return elegirHora(c)
    case 'nombre': return cargarNombre(c)
    case 'dni': return cargarDni(c)
    case 'credencial': return cargarCredencial(c, t)
    case 'telefono': return cargarTelefono(c)
    case 'resumen': return confirmar(c)
    case 'mios': return elegirMio(c)
    case 'accion': return elegirAccion(c)
    case 'cancelar': return confirmarCancelacion(c)
    default: return menu(c)
  }
}

/** No se entendió: se repite la lista y, si insiste, se ofrece hablar con una persona. */
function noEntendi(c: Ctx, ayuda: string): string[] {
  const fallos = (c.conv.datos.fallos ?? 0) + 1
  c.conv.datos.fallos = fallos
  const lista = c.conv.datos.opciones?.length ? `\n\n${listar(c.conv.datos.opciones)}` : ''
  return [`${ayuda}${lista}${fallos >= 2 ? '\n\n_Si preferís que te atienda una persona, escribí *menú* y elegí "Hablar con el consultorio"._' : ''}`]
}

// ── Menú e información ──────────────────────────────────────────────

const MENU: Opcion[] = [
  { valor: 'sacar', texto: 'Sacar un turno' },
  { valor: 'mios', texto: 'Ver, cambiar o cancelar mis turnos' },
  { valor: 'obras', texto: 'Obras sociales' },
  { valor: 'lugar', texto: 'Dirección y horarios' },
  { valor: 'humano', texto: 'Hablar con el consultorio' },
]

async function menu(c: Ctx): Promise<string[]> {
  ir(c, 'menu', { opciones: MENU })
  const saludo = c.cfg.bot_saludo.trim() || `Hola, soy el asistente de turnos de *${c.cfg.nombre_consultorio}*.`
  return [`${saludo}\n\n¿Qué necesitás? Respondé con el número:\n\n${listar(MENU)}`]
}

async function verObras(c: Ctx) {
  const os = await obrasSociales(c.od, true)
  ir(c, 'menu', { opciones: MENU })
  return [`Trabajamos con:\n\n${os.map((o) => `• ${o.nombre}`).join('\n')}\n\nSi la tuya no está, podés atenderte de forma particular.\n\nEscribí *turno* para sacar uno.${VOLVER}`]
}

async function verLugar(c: Ctx) {
  ir(c, 'menu', { opciones: MENU })
  const [cs, hs] = [await consultorios(c.od, true), await horarios(c.od)]
  const bloques = cs.map((x) => {
    const dir = lugar({ consultorio: x.nombre, ...x }, c.cfg)
    const h = resumenHorarios(hs.filter((y) => y.consultorio_id === x.id))
    return [dir && `📍 ${dir}`, x.mapa_url, h.length && `🕘 ${h.map((y) => `${y.dias}: ${y.franjas}`).join('\n🕘 ')}`].filter(Boolean).join('\n')
  })
  return [`${bloques.filter(Boolean).join('\n\n')}\n\nEscribí *turno* para sacar uno.${VOLVER}`]
}

async function humano(c: Ctx) {
  ir(c, null)
  await guardar(c)
  await ejecutar('UPDATE wa_conversaciones SET pausado_hasta = UTC_TIMESTAMP() + INTERVAL ? HOUR WHERE odontologo_id = ? AND jid = ?',
    [Math.max(c.cfg.bot_pausa_horas, 1), c.od, c.jid])
  return ['Dale. Dejá tu mensaje acá y te responden personalmente apenas puedan. Mientras tanto yo no contesto en este chat.']
}

// ── Sacar un turno ──────────────────────────────────────────────────

async function empezarReserva(c: Ctx): Promise<string[]> {
  if (!c.telefono) return pedirServicio(c, {})
  const conocidos = await consultar<Paciente>(
    `SELECT p.* FROM pacientes p WHERE p.odontologo_id = ? AND p.telefono = ? ORDER BY p.id DESC LIMIT 6`, [c.od, c.telefono])
  if (!conocidos.length) return pedirServicio(c, {})
  const opciones = [
    ...conocidos.map((p) => ({ valor: String(p.id), texto: p.nombre })),
    { valor: 'otra', texto: 'Otra persona' },
  ]
  ir(c, 'quien', { opciones })
  return [`¿Para quién es el turno?\n\n${listar(opciones)}`]
}

async function elegirQuien(c: Ctx) {
  const o = elegir(c.texto, c.conv.datos.opciones!)
  if (!o) return noEntendi(c, 'No te entendí. Respondé con el número de la persona:')
  return pedirServicio(c, o.valor === 'otra' ? {} : { pacienteId: Number(o.valor) })
}

async function pedirServicio(c: Ctx, d: Datos) {
  const opciones = (await servicios(c.od, true)).map((s) => ({ valor: String(s.id), texto: s.nombre, extra: duracion(s.duracion_min) }))
  if (!opciones.length) { ir(c, null); return ['Por ahora no estamos dando turnos por acá. Dejá tu mensaje y te respondemos.'] }
  ir(c, 'servicio', { ...d, opciones })
  return [`¿Qué necesitás hacerte?\n\n${listar(opciones)}\n\n_Si no estás seguro, elegí la consulta._`]
}

async function elegirServicio(c: Ctx) {
  const o = elegir(c.texto, c.conv.datos.opciones!)
  if (!o) return noEntendi(c, 'No te entendí. Respondé con el número del tratamiento:')
  const opciones = (await obrasSociales(c.od, true)).map((s) => ({ valor: String(s.id), texto: s.nombre }))
  ir(c, 'obra', { ...c.conv.datos, fallos: 0, servicioId: Number(o.valor), opciones })
  return [`¿Con qué obra social te atendés?\n\n${listar(opciones)}`]
}

async function elegirObra(c: Ctx) {
  // "swift medical" es una forma muy común de escribir Swiss Medical.
  const o = elegir(c.texto.replace(/swi(f|t)\w*/i, 'Swiss'), c.conv.datos.opciones!)
  if (!o) return noEntendi(c, 'Esa no la encontré. Elegí una de la lista, o *particular* si la tuya no está:')
  const os = (await obrasSociales(c.od, true)).find((x) => x.id === Number(o.valor))
  return elegirDonde(c, { ...c.conv.datos, fallos: 0, obraSocialId: Number(o.valor), pideCredencial: !!os?.pide_credencial })
}

/** Con un solo consultorio se saltea la pregunta. */
async function elegirDonde(c: Ctx, d: Datos): Promise<string[]> {
  const cs = await consultorios(c.od, true)
  if (cs.length === 1) return ofrecerDias(c, { ...d, consultorioId: cs[0].id })
  if (!cs.length) { ir(c, null); return ['Por ahora no estamos dando turnos por acá. Dejá tu mensaje y te respondemos.'] }
  const opciones = cs.map((x) => ({ valor: String(x.id), texto: x.nombre, extra: [x.direccion, x.localidad].filter(Boolean).join(', ') || undefined }))
  ir(c, 'consultorio', { ...d, opciones })
  return [`¿En qué consultorio te queda mejor?\n\n${listar(opciones)}`]
}

async function elegirConsultorio(c: Ctx) {
  const o = elegir(c.texto, c.conv.datos.opciones!)
  if (!o) return noEntendi(c, 'No te entendí. Respondé con el número del consultorio:')
  return ofrecerDias(c, { ...c.conv.datos, fallos: 0, consultorioId: Number(o.valor) })
}

async function duracionBuscada(od: number, d: Datos): Promise<number> {
  if (d.cambiar) {
    const t = await turnoPorId(od, d.cambiar)
    if (t) return (Date.parse(`1970-01-01T${t.hora_fin}Z`) - Date.parse(`1970-01-01T${t.hora_inicio}Z`)) / 6e4
  }
  return (await servicios(od)).find((s) => s.id === d.servicioId)?.duracion_min ?? 30
}

async function ofrecerDias(c: Ctx, d: Datos, prefijo = ''): Promise<string[]> {
  const desde = d.desde ?? hoy()
  const dias = (await disponibilidad(c.od, d.consultorioId!, await duracionBuscada(c.od, d), desde, '9999-12-31', { excluirId: d.cambiar }))
    .map((x) => ({ fecha: x.fecha, libres: x.franjas.filter((f) => f.libre).length })).filter((x) => x.libres)
  if (!dias.length) {
    if (desde > hoy()) return ofrecerDias(c, { ...d, desde: undefined }, 'No hay más días libres después de esos. Vuelvo a mostrarte los primeros.\n\n')
    ir(c, null)
    return ['En este momento no quedan turnos libres. Dejá tu mensaje acá y te avisan si se libera alguno.']
  }
  const pagina = dias.slice(0, DIAS_POR_PAGINA)
  const opciones: Opcion[] = pagina.map((x) => ({
    valor: x.fecha, texto: mayuscula(fechaLarga(x.fecha)), extra: x.libres === 1 ? 'queda 1 horario' : `${x.libres} horarios`,
  }))
  if (dias.length > DIAS_POR_PAGINA) opciones.push({ valor: `mas:${sumarDias(pagina.at(-1)!.fecha, 1)}`, texto: 'Ver más días' })
  ir(c, 'dia', { ...d, opciones })
  return [`${prefijo}¿Qué día te queda bien?\n\n${listar(opciones)}`]
}

async function elegirDia(c: Ctx, t: string) {
  const d = c.conv.datos
  const o = elegir(c.texto, d.opciones!)
  if (o?.valor.startsWith('mas:') || /^(mas|mas dias|otro dia|otros dias)$/.test(t)) {
    const mas = d.opciones!.find((x) => x.valor.startsWith('mas:'))
    if (mas) return ofrecerDias(c, { ...d, fallos: 0, desde: mas.valor.slice(4) })
  }
  // "31" no es una opción de la lista, pero sí puede ser el día del mes.
  const suelto = /^(?:el )?(\d{1,2})$/.exec(t)?.[1]
  const fecha = o && !o.valor.startsWith('mas:') ? o.valor
    : leerDia(c.texto) ?? (suelto && d.opciones!.find((x) => Number(x.valor.slice(8)) === Number(suelto))?.valor)
  if (!fecha) return noEntendi(c, 'No te entendí el día. Respondé con el número, o escribilo así: *viernes* o *5/3*:')
  return ofrecerHoras(c, { ...d, fallos: 0, fecha })
}

async function ofrecerHoras(c: Ctx, d: Datos, prefijo = ''): Promise<string[]> {
  const [dia] = await disponibilidad(c.od, d.consultorioId!, await duracionBuscada(c.od, d), d.fecha!, d.fecha!, { excluirId: d.cambiar })
  const libres = dia?.franjas.filter((f) => f.libre) ?? []
  if (!libres.length) return ofrecerDias(c, { ...d, fecha: undefined }, `${prefijo}Para el ${fechaLarga(d.fecha!)} no hay lugar.\n\n`)
  const horas = libres.map((f) => f.hora)
  ir(c, 'hora', { ...d, opciones: undefined, horas })
  return [`${prefijo}Horarios libres del *${fechaLarga(d.fecha!)}*:\n\n${grilla(horas)}\n\nEscribí el que prefieras, por ejemplo *${horas[0]}*. Para ver otra fecha, escribí *otro día*.`]
}

// Los horarios no se numeran: "10" tiene que significar las 10, no la opción 10.
const grilla = (horas: string[]) => [
  ['Mañana', horas.filter((h) => h < '13:00')], ['Tarde', horas.filter((h) => h >= '13:00')],
].filter(([, x]) => x.length).map(([n, x]) => `*${n}:* ${(x as string[]).join(', ')}`).join('\n')

async function elegirHora(c: Ctx) {
  const d = c.conv.datos
  const hora = leerHora(c.texto, d.horas ?? [])
  if (!hora && /\botro\b|\botra fecha\b/.test(plano(c.texto))) return ofrecerDias(c, { ...d, fallos: 0, fecha: undefined })
  if (!hora) {
    const otroDia = leerDia(c.texto)
    if (otroDia) return ofrecerHoras(c, { ...d, fallos: 0, fecha: otroDia })
    return noEntendi(c, `Ese horario no está libre. Podés elegir entre:\n\n${grilla(d.horas ?? [])}`)
  }
  const sig = { ...d, fallos: 0, hora }
  if (d.cambiar) return aplicarCambio(c, sig)
  return pedirLoQueFalta(c, sig)
}

async function pedirLoQueFalta(c: Ctx, d: Datos): Promise<string[]> {
  const base = { ...d, opciones: undefined }
  if (!d.pacienteId && !d.nombre) { ir(c, 'nombre', base); return ['¿A nombre de quién? Escribí *nombre y apellido*.'] }
  if (!d.pacienteId && !d.dni) { ir(c, 'dni', base); return ['¿Cuál es el *DNI*? Solo los números.'] }
  if (d.pideCredencial && d.credencial === undefined) {
    const p = d.pacienteId ? await consultarUno<Paciente>('SELECT * FROM pacientes WHERE odontologo_id = ? AND id = ?', [c.od, d.pacienteId]) : null
    if (!p?.nro_credencial || p.obra_social_id !== d.obraSocialId) {
      ir(c, 'credencial', base)
      return ['¿Me pasás el *número de credencial* de la obra social? Si no lo tenés a mano, escribí *no tengo*.']
    }
  }
  if (!c.telefono && !d.telefono) { ir(c, 'telefono', base); return ['¿A qué *celular* te avisamos? Con código de área, por ejemplo 383 412 3456.'] }
  return pedirConfirmacion(c, d)
}

const cargarNombre = async (c: Ctx) => {
  const n = nombreValido(c.texto)
  if (!n) return noEntendi(c, 'Necesito nombre y apellido, por ejemplo *Laura Gómez*.')
  return pedirLoQueFalta(c, { ...c.conv.datos, fallos: 0, nombre: n.split(' ').map((x) => (x === x.toLowerCase() || x === x.toUpperCase() ? mayuscula(x.toLowerCase()) : x)).join(' ') })
}
const cargarDni = async (c: Ctx) => {
  const dni = dniValido(c.texto.replace(/^\D+/, ''))
  if (!dni) return noEntendi(c, 'Ese DNI no parece completo. Son 7 u 8 números, por ejemplo *30123456*.')
  return pedirLoQueFalta(c, { ...c.conv.datos, fallos: 0, dni })
}
const cargarCredencial = async (c: Ctx, t: string) =>
  pedirLoQueFalta(c, { ...c.conv.datos, fallos: 0, credencial: /\bno\b|despues|luego/.test(t) || !/\d/.test(t) ? '' : c.texto.trim().slice(0, 60) })
const cargarTelefono = async (c: Ctx) => {
  const telefono = normalizarTelefono(c.texto)
  if (!telefono) return noEntendi(c, 'No pude leer ese número. Escribilo con código de área, por ejemplo *383 412 3456*.')
  return pedirLoQueFalta(c, { ...c.conv.datos, fallos: 0, telefono })
}

async function pedirConfirmacion(c: Ctx, d: Datos) {
  const s = (await servicios(c.od)).find((x) => x.id === d.servicioId)!
  const o = (await obrasSociales(c.od)).find((x) => x.id === d.obraSocialId)!
  const p = d.pacienteId ? await consultarUno<Paciente>('SELECT * FROM pacientes WHERE odontologo_id = ? AND id = ?', [c.od, d.pacienteId]) : null
  const donde = (await consultorios(c.od)).find((x) => x.id === d.consultorioId)
  const opciones = [{ valor: 'si', texto: 'Confirmar el turno' }, { valor: 'dia', texto: 'Cambiar día u horario' }, { valor: 'no', texto: 'No, dejarlo así' }]
  ir(c, 'resumen', { ...d, opciones })
  return [[
    'Revisá que esté bien:', '',
    `📅 *${mayuscula(fechaLarga(d.fecha!))} a las ${d.hora}*`,
    `👤 ${p?.nombre ?? d.nombre}`,
    `🦷 ${s.nombre}`,
    `💳 ${o.nombre}`,
    ...(donde && c.cfg.consultorios > 1 ? [`📍 ${lugar({ consultorio: donde.nombre, ...donde }, c.cfg)}`] : []), '',
    listar(opciones),
  ].join('\n')]
}

async function confirmar(c: Ctx): Promise<string[]> {
  const d = c.conv.datos
  const o = esSi(c.texto) ? 'si' : elegir(c.texto, d.opciones!)?.valor ?? (esNo(c.texto) ? 'no' : null)
  if (o === 'dia') return ofrecerDias(c, { ...d, fallos: 0, fecha: undefined, hora: undefined, desde: undefined })
  if (o === 'no') { ir(c, null); return ['Sin problema, no reservé nada. Cuando quieras, escribí *turno*.'] }
  if (o !== 'si') return noEntendi(c, 'Respondé con el número:')
  try {
    const t = await crearTurno(c.od, {
      consultorioId: d.consultorioId!, servicioId: d.servicioId!, obraSocialId: d.obraSocialId!, fecha: d.fecha!, hora: d.hora!,
      paciente: { id: d.pacienteId, nombre: d.nombre, dni: d.dni, nroCredencial: d.credencial },
      telefono: c.telefono ?? d.telefono ?? null, origen: 'whatsapp',
    })
    ir(c, null)
    return [cierre(t, c.cfg)]
  } catch (e) {
    if (!(e instanceof ErrorTurno)) throw e
    if (e.codigo === 'ocupado') return ofrecerHoras(c, { ...d, fallos: 0, hora: undefined }, 'Uy, ese horario se acaba de ocupar.\n\n')
    ir(c, null)
    return [`${e.message}\n\nEscribí *mis turnos* para verlos.`]
  }
}

const cierre = (t: Turno, cfg: Configuracion) =>
  t.estado === 'pendiente'
    ? `Recibimos tu pedido.\n\n${datosTurno(t, cfg)}\n\nTe avisamos por acá apenas lo confirmemos.`
    : `¡Listo, ${t.paciente.split(' ')[0]}! Tu turno quedó confirmado.\n\n${datosTurno(t, cfg)}\n\n${
      cfg.recordatorio_activo ? 'Te vamos a mandar un recordatorio antes. ' : ''}Si no podés venir, escribí *mis turnos* y lo cambiás o cancelás.`

// ── Mis turnos ──────────────────────────────────────────────────────

async function misTurnos(c: Ctx): Promise<string[]> {
  if (!c.telefono) {
    ir(c, null)
    return [`WhatsApp no me muestra tu número, así que no puedo buscar tus turnos. Usá el enlace que recibiste al reservar, o dejá tu mensaje y te ayudan.`]
  }
  const ts = await proximosPorTelefono(c.od, c.telefono)
  if (!ts.length) { ir(c, 'menu', { opciones: MENU }); return [`No tenés turnos próximos con este número. Escribí *turno* para sacar uno.`] }
  if (ts.length === 1) return mostrarAcciones(c, ts[0])
  const opciones = ts.map((t) => ({ valor: String(t.id), texto: `${mayuscula(fechaCorta(t.fecha))} ${t.hora_inicio}, ${t.paciente}`, extra: t.servicio }))
  ir(c, 'mios', { opciones })
  return [`Estos son tus próximos turnos. ¿Cuál querés ver?\n\n${listar(opciones)}`]
}

async function mostrarAcciones(c: Ctx, t: Turno) {
  const opciones = [{ valor: 'cambiar', texto: 'Cambiar día u horario' }, { valor: 'cancelar', texto: 'Cancelar el turno' }, { valor: 'nada', texto: 'Dejarlo como está' }]
  ir(c, 'accion', { opciones, turnoId: t.id })
  return [`Tu turno${t.estado === 'pendiente' ? ' (falta que lo confirmemos)' : ''}:\n\n${datosTurno(t, c.cfg)}\n👤 ${t.paciente}\n\n${listar(opciones)}`]
}

async function elegirMio(c: Ctx) {
  const o = elegir(c.texto, c.conv.datos.opciones!)
  const t = o && await turnoPorId(c.od, Number(o.valor))
  if (!t) return noEntendi(c, 'Respondé con el número del turno:')
  return mostrarAcciones(c, t)
}

async function elegirAccion(c: Ctx) {
  const d = c.conv.datos
  const o = elegir(c.texto, d.opciones!)
  if (!o) return noEntendi(c, 'Respondé con el número:')
  const t = await turnoPorId(c.od, d.turnoId!)
  if (!t || o.valor === 'nada') { ir(c, null); return ['Perfecto, queda como está.'] }
  if (faltanMinutos(t.fecha, t.hora_inicio) < c.cfg.cancelacion_min_horas * 60) {
    ir(c, null)
    return [`Falta muy poco para el turno (menos de ${c.cfg.cancelacion_min_horas} h) y no lo puedo cambiar desde acá. Dejá tu mensaje y te responden apenas lo vean.`]
  }
  if (o.valor === 'cambiar') return ofrecerDias(c, { cambiar: t.id, servicioId: t.servicio_id, consultorioId: t.consultorio_id })
  const opciones = [{ valor: 'si', texto: 'Sí, cancelar' }, { valor: 'no', texto: 'No, lo mantengo' }]
  ir(c, 'cancelar', { turnoId: t.id, opciones })
  return [`¿Cancelamos el turno del ${fechaLarga(t.fecha)} a las ${t.hora_inicio}?\n\n${listar(opciones)}`]
}

async function confirmarCancelacion(c: Ctx) {
  const d = c.conv.datos
  const si = esSi(c.texto) || elegir(c.texto, d.opciones!)?.valor === 'si'
  if (!si && !esNo(c.texto)) return noEntendi(c, 'Respondé con el número:')
  ir(c, null)
  if (!si) return ['Perfecto, el turno sigue en pie.']
  try {
    await cancelarTurno(c.od, d.turnoId!, 'paciente')
    return ['Listo, el turno quedó cancelado. Gracias por avisar. Si querés otro, escribí *turno*.']
  } catch (e) {
    if (e instanceof ErrorTurno) return [e.message]
    throw e
  }
}

async function aplicarCambio(c: Ctx, d: Datos): Promise<string[]> {
  try {
    const t = await reprogramarTurno(c.od, d.cambiar!, d.fecha!, d.hora!, 'paciente')
    ir(c, null)
    return [`Listo, cambiamos tu turno.\n\n${datosTurno(t, c.cfg)}${t.estado === 'pendiente' ? '\n\nTe avisamos por acá apenas lo confirmemos.' : ''}`]
  } catch (e) {
    if (!(e instanceof ErrorTurno)) throw e
    if (e.codigo === 'ocupado') return ofrecerHoras(c, { ...d, hora: undefined }, 'Uy, ese horario se acaba de ocupar.\n\n')
    ir(c, null)
    return [e.message]
  }
}

