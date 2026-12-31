import { z } from 'zod'

// Qué es un flujo del bot. Se usa en el editor, en el servidor y en el proceso de WhatsApp.
// El formato es el mismo de break_crm ({ nodes, edges }), más los pasos propios de un consultorio.

/** Texto que nunca rechaza: si vino un número lo pasa a texto, y si es larguísimo lo recorta. */
const txt = (max: number) => z.coerce.string().catch('').transform((s) => s.slice(0, max))
const TEXTO = txt(3000).default('')
const VAR = z.coerce.string().catch('').default('').transform((s) => s.trim().slice(0, 40))

/** Los datos de cada tipo de paso. Lo que no está acá se descarta al guardar. */
const DATOS = {
  start: z.object({}),
  message: z.object({ text: TEXTO }),
  question: z.object({ text: TEXTO, variable: VAR, validation: z.enum(['none', 'email', 'phone', 'number', 'dni']).catch('none').default('none'), error_text: txt(500).default(''), en_nota: z.boolean().catch(true).default(true) }),
  options: z.object({
    text: TEXTO, variable: VAR, en_nota: z.boolean().catch(false).default(false),
    options: z.array(z.object({ id: z.string().min(1).max(60), label: txt(200) })).catch([]).default([]).transform((o) => o.slice(0, 20)),
  }),
  condition: z.object({ variable: VAR, operator: z.enum(['equals', 'not_equals', 'contains', 'exists', 'gt', 'lt']).catch('equals').default('equals'), value: txt(200).default('') }),
  set_variable: z.object({ variable: VAR, value: txt(500).default('') }),
  returning: z.object({}),
  turno: z.object({ servicio: txt(120).default('') }),
  mis_turnos: z.object({}),
  obras: z.object({}),
  ubicacion: z.object({}),
  preguntas: z.object({ text: TEXTO, sin_respuesta: txt(500).default('') }),
  handoff: z.object({ text: TEXTO, reason: txt(300).default('') }),
  end: z.object({ text: TEXTO }),
} as const
export type TipoPaso = keyof typeof DATOS
export type DatosPaso = { [K in TipoPaso]: z.infer<(typeof DATOS)[K]> }

export type Nodo<T extends TipoPaso = TipoPaso> = { [K in T]: { id: string; type: K; position: { x: number; y: number }; data: DatosPaso[K] } }[T]
export type Conexion = { id: string; source: string; target: string; sourceHandle: string | null }
export type Grafo = { nodes: Nodo[]; edges: Conexion[] }

export const PASOS: Record<Exclude<TipoPaso, 'start'>, { nombre: string; color: string; ayuda: string; grupo: 'charla' | 'consultorio' | 'camino' }> = {
  message: { nombre: 'Mensaje', color: '#2140c8', ayuda: 'Manda un texto y sigue', grupo: 'charla' },
  options: { nombre: 'Menú', color: '#6b3fc4', ayuda: 'El paciente elige una opción', grupo: 'charla' },
  question: { nombre: 'Pregunta', color: '#0f7a86', ayuda: 'Espera una respuesta y la guarda', grupo: 'charla' },
  preguntas: { nombre: 'Preguntas libres', color: '#0f6b5c', ayuda: 'Contesta con tus respuestas guardadas', grupo: 'charla' },
  turno: { nombre: 'Sacar turno', color: '#b23a56', ayuda: 'Toma el turno completo con tu agenda', grupo: 'consultorio' },
  mis_turnos: { nombre: 'Mis turnos', color: '#b23a56', ayuda: 'Ver, cambiar o cancelar', grupo: 'consultorio' },
  obras: { nombre: 'Obras sociales', color: '#b23a56', ayuda: 'Muestra las que tenés activas', grupo: 'consultorio' },
  ubicacion: { nombre: 'Dirección y horarios', color: '#b23a56', ayuda: 'De todos tus consultorios', grupo: 'consultorio' },
  returning: { nombre: '¿Ya es paciente?', color: '#8a5a00', ayuda: 'Separa nuevos, conocidos y con turno', grupo: 'camino' },
  condition: { nombre: 'Condición', color: '#8a5a00', ayuda: 'Sigue un camino u otro según un dato', grupo: 'camino' },
  set_variable: { nombre: 'Guardar dato', color: '#555c84', ayuda: 'Define un dato para usar después', grupo: 'camino' },
  handoff: { nombre: 'Pasar a una persona', color: '#c42836', ayuda: 'El bot se calla y te avisa', grupo: 'camino' },
  end: { nombre: 'Fin', color: '#1b2250', ayuda: 'Termina la charla', grupo: 'camino' },
}

/** Por dónde puede seguir cada paso. Sin nombre = una sola salida. */
export function salidas(n: Pick<Nodo, 'type' | 'data'>): { id: string | null; nombre: string }[] {
  switch (n.type) {
    case 'options': return (n.data as DatosPaso['options']).options.map((o, i) => ({ id: o.id, nombre: `${i + 1}. ${o.label}` }))
    case 'condition': return [{ id: 'true', nombre: 'Sí' }, { id: 'false', nombre: 'No' }]
    case 'returning': return [{ id: 'open', nombre: 'Tiene un turno próximo' }, { id: 'known', nombre: 'Ya es paciente' }, { id: 'new', nombre: 'Es nuevo' }]
    case 'turno': return [{ id: 'hecho', nombre: 'Reservó' }, { id: 'no', nombre: 'No reservó' }]
    case 'preguntas': return [{ id: 'next', nombre: 'Escribe "menú"' }, { id: 'human', nombre: 'No hay respuesta' }]
    case 'handoff': case 'end': return []
    default: return [{ id: null, nombre: '' }]
  }
}

export const datosNuevos = (t: TipoPaso): Nodo['data'] => DATOS[t].parse(
  t === 'options' ? { options: [{ id: 'o1', label: 'Opción 1' }, { id: 'o2', label: 'Opción 2' }] }
    : t === 'handoff' ? { text: 'Dale. Dejá tu mensaje acá y te responden apenas puedan.' } : {})

/** Datos que se pueden usar en cualquier texto, escritos {{así}}. */
export const VARIABLES: [string, string][] = [
  ['nombre', 'Nombre de quien escribe'], ['profesional', 'Tu nombre'], ['consultorio', 'Nombre de tu página'], ['ubicacion', 'Tus direcciones con mapa y horarios'], ['direccion', 'Solo tus direcciones'], ['horarios', 'Solo tus horarios'],
  ['obras_sociales', 'Tus obras sociales activas'], ['precios', 'Tratamientos con precio'], ['proximo_turno', 'Su próximo turno, si tiene'],
]

/** En la prueba del editor, marca los mensajes que son una aclaración y no algo que diría el bot. */
export const ACLARACION = '\u2063'

// ── Leer, importar y revisar ────────────────────────────────────────

export const MAX_PASOS = 300
export class ErrorFlujo extends Error {}

const crudoZ = z.object({
  nodes: z.array(z.object({
    id: z.string().min(1).max(80), type: z.string(), data: z.record(z.string(), z.unknown()).catch({}).default({}),
    position: z.object({ x: z.coerce.number().catch(0), y: z.coerce.number().catch(0) }).catch({ x: 0, y: 0 }).default({ x: 0, y: 0 }),
  })).min(1).max(MAX_PASOS),
  edges: z.array(z.object({ source: z.string(), target: z.string(), sourceHandle: z.string().max(60).nullish().catch(null) })).max(1200),
})

/** Convierte cualquier cosa en un grafo válido, o explica por qué no se puede. `avisos` cuenta lo que hubo que adaptar. */
export function leerGrafo(dato: unknown): { grafo: Grafo; avisos: string[] } {
  const r = crudoZ.safeParse(dato)
  if (!r.success) throw new ErrorFlujo('El archivo no tiene el formato de un flujo: tiene que traer "nodes" y "edges".')
  const avisos: string[] = []
  let { nodes, edges } = r.data
  if (new Set(nodes.map((n) => n.id)).size !== nodes.length) throw new ErrorFlujo('Hay dos pasos con el mismo id.')

  // Pasos de break_crm que en un consultorio no existen: se sacan y se une lo de antes con lo de después.
  for (const [tipo, nombre] of [['tag', 'Etiquetar'], ['create_lead', 'Crear oportunidad']] as const) {
    const fuera = nodes.filter((n) => n.type === tipo)
    if (!fuera.length) continue
    avisos.push(`Saqué ${fuera.length === 1 ? 'el paso' : `${fuera.length} pasos`} "${nombre}", que acá no existe. El resto quedó unido.`)
    for (const n of fuera) {
      const sigue = edges.find((e) => e.source === n.id)?.target
      edges = edges.flatMap((e) => (e.source === n.id ? [] : e.target !== n.id ? [e] : sigue && sigue !== n.id ? [{ ...e, target: sigue }] : []))
    }
    nodes = nodes.filter((n) => n.type !== tipo)
  }
  const conIA = nodes.filter((n) => n.type === 'ai_chat')
  if (conIA.length) {
    avisos.push('Cambié "Chat con IA" por "Preguntas libres": contesta con tus respuestas guardadas, sin IA.')
    nodes = nodes.map((n) => (n.type === 'ai_chat' ? { ...n, type: 'preguntas', data: { text: String(n.data.intro ?? '') } } : n))
  }

  const limpios = nodes.map((n): Nodo => {
    if (!(n.type in DATOS)) throw new ErrorFlujo(`No conozco el tipo de paso "${n.type.slice(0, 40)}".`)
    const data = DATOS[n.type as TipoPaso].safeParse(n.data)
    if (!data.success) throw new ErrorFlujo(`El paso "${n.id}" tiene datos que no se entienden.`)
    const ops = n.type === 'options' ? (data.data as DatosPaso['options']).options : []
    if (new Set(ops.map((o) => o.id)).size !== ops.length) throw new ErrorFlujo(`El menú "${n.id}" tiene dos opciones con el mismo id.`)
    return { id: n.id, type: n.type, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) }, data: data.data } as Nodo
  })
  if (limpios.filter((n) => n.type === 'start').length !== 1) throw new ErrorFlujo('El flujo tiene que tener un paso de inicio, y uno solo.')

  // Cada salida lleva a un solo lugar. Las que no existen o apuntan a la nada se descartan.
  const porId = new Map(limpios.map((n) => [n.id, n]))
  const vistas = new Set<string>()
  const conexiones: Conexion[] = []
  let rotas = 0
  for (const e of edges) {
    const n = porId.get(e.source)
    const s = n && salidas(n)
    // En break_crm una salida única puede venir sin nombre o con "next".
    const h = s?.length === 1 && s[0].id === null ? null : e.sourceHandle ?? null
    const clave = `${e.source}|${h}`
    if (!s?.some((x) => x.id === h) || !porId.has(e.target) || porId.get(e.target)!.type === 'start') { rotas++; continue }
    if (vistas.has(clave)) continue
    vistas.add(clave)
    conexiones.push({ id: `e-${clave}`, source: e.source, target: e.target, sourceHandle: h })
  }
  if (rotas) avisos.push(`Descarté ${rotas === 1 ? '1 conexión que no llevaba' : `${rotas} conexiones que no llevaban`} a ningún paso.`)
  return { grafo: { nodes: limpios, edges: conexiones }, avisos }
}

/** Lee un archivo: acepta { nodes, edges } o el que descarga break_crm, con { name, graph }. */
export function importarArchivo(dato: unknown, respaldo = 'Flujo importado'): { nombre: string; grafo: Grafo; avisos: string[] } {
  const d = (dato ?? {}) as { name?: unknown; nombre?: unknown; graph?: unknown; grafo?: unknown }
  const nombre = String(d.nombre ?? d.name ?? respaldo).trim().slice(0, 120) || respaldo
  return { nombre, ...leerGrafo(d.graph ?? d.grafo ?? dato) }
}

export type Problema = { nodo?: string; texto: string; grave: boolean }
const ESPERAN = new Set<TipoPaso>(['question', 'options', 'preguntas', 'turno', 'handoff', 'end'])

/** Lo que hay que mirar antes de publicar. Los graves no dejan publicar. */
export function revisar(g: Grafo): Problema[] {
  const p: Problema[] = []
  const sigue = (id: string, h?: string | null) => g.edges.filter((e) => e.source === id && (h === undefined || e.sourceHandle === h)).map((e) => e.target)
  const inicio = g.nodes.find((n) => n.type === 'start')
  if (!inicio || !sigue(inicio.id).length) p.push({ nodo: inicio?.id, texto: 'El inicio no está conectado a ningún paso.', grave: true })
  const alcanzados = new Set<string>()
  const pila = inicio ? [inicio.id] : []
  while (pila.length) { const id = pila.pop()!; if (!alcanzados.has(id)) { alcanzados.add(id); pila.push(...sigue(id)) } }

  for (const n of g.nodes) {
    if (!alcanzados.has(n.id)) { p.push({ nodo: n.id, texto: 'No se llega nunca a este paso: le falta una conexión de entrada.', grave: false }); continue }
    if (n.type === 'message' && !n.data.text.trim()) p.push({ nodo: n.id, texto: 'El mensaje está vacío.', grave: true })
    if (n.type === 'question' && !n.data.text.trim()) p.push({ nodo: n.id, texto: 'La pregunta está vacía.', grave: true })
    if (n.type === 'options') {
      if (!n.data.options.length) p.push({ nodo: n.id, texto: 'El menú no tiene opciones.', grave: true })
      for (const o of n.data.options) {
        if (!o.label.trim()) p.push({ nodo: n.id, texto: 'Hay una opción sin texto.', grave: true })
        else if (!sigue(n.id, o.id).length) p.push({ nodo: n.id, texto: `La opción "${o.label}" no lleva a ningún lado: la charla termina ahí.`, grave: false })
      }
    }
    if ((n.type === 'condition' || n.type === 'set_variable') && !n.data.variable) p.push({ nodo: n.id, texto: 'Falta elegir el dato.', grave: true })
  }

  // Una vuelta sin ningún paso que espere al paciente mandaría mensajes sin parar.
  const color = new Map<string, 1 | 2>()
  const vuelta = (id: string): boolean => {
    const n = g.nodes.find((x) => x.id === id)!
    if (ESPERAN.has(n.type) || color.get(id) === 2) return false
    if (color.get(id) === 1) return true
    color.set(id, 1)
    const r = sigue(id).some(vuelta)
    color.set(id, 2)
    return r
  }
  const enVuelta = [...alcanzados].find((id) => vuelta(id))
  if (enVuelta) p.push({ nodo: enVuelta, texto: 'Estos pasos dan vueltas entre sí sin esperar al paciente. Poné un menú o una pregunta en el medio.', grave: true })
  if (![...alcanzados].some((id) => g.nodes.find((n) => n.id === id)!.type === 'turno')) p.push({ texto: 'No hay ningún camino que llegue a "Sacar turno".', grave: false })
  return p
}

// ── Plantillas ──────────────────────────────────────────────────────

const n = <T extends TipoPaso>(id: string, type: T, x: number, y: number, data: Record<string, unknown> = {}) => ({ id, type, position: { x, y }, data })
const e = (source: string, target: string, sourceHandle: string | null = null) => ({ source, target, sourceHandle })
const MENU = [{ id: 'sacar', label: 'Sacar un turno' }, { id: 'mios', label: 'Ver, cambiar o cancelar mis turnos' }, { id: 'obras', label: 'Obras sociales' }, { id: 'lugar', label: 'Dirección y horarios' }, { id: 'humano', label: 'Hablar con el consultorio' }]

export const PLANTILLAS: { id: string; nombre: string; ayuda: string; crudo: { nodes: unknown[]; edges: unknown[] } }[] = [
  {
    id: 'corta', nombre: 'Corto', ayuda: 'Un saludo y cuatro opciones. Lo más rápido para el paciente.',
    crudo: {
      nodes: [
        n('inicio', 'start', 0, 200),
        n('menu', 'options', 330, 100, {
          text: '¡Hola! 👋 Soy el asistente de *{{consultorio}}* 🦷\n¿En qué te ayudo?',
          options: [{ id: 'sacar', label: 'Sacar un turno' }, { id: 'mios', label: 'Ver o cambiar mi turno' }, { id: 'info', label: 'Obras sociales y dirección' }, { id: 'humano', label: 'Hablar con el consultorio' }],
        }),
        n('turno', 'turno', 720, -110), n('mios', 'mis_turnos', 720, 60),
        n('info', 'message', 720, 170, { text: 'Atendemos por:\n{{obras_sociales}}\n\n{{ubicacion}}\n\nPara sacar un turno, escribí *turno* 😊' }),
        n('persona', 'handoff', 720, 340, { text: '¡Dale! 🙌 Dejá tu mensaje acá y te responden apenas puedan.', reason: 'Pidió hablar con el consultorio' }),
      ],
      edges: [e('inicio', 'menu'), e('menu', 'turno', 'sacar'), e('menu', 'mios', 'mios'), e('menu', 'info', 'info'), e('menu', 'persona', 'humano')],
    },
  },
  {
    id: 'basica', nombre: 'Como el original', ayuda: 'El menú que trae el sistema, para cambiarle lo que quieras.',
    crudo: {
      nodes: [
        n('inicio', 'start', 0, 200),
        n('menu', 'options', 330, 60, { text: 'Hola, soy el asistente de turnos de *{{consultorio}}*.\n\n¿Qué necesitás? Respondé con el número:', options: MENU }),
        n('turno', 'turno', 720, -140), n('mios', 'mis_turnos', 720, 30), n('obras', 'obras', 720, 130), n('lugar', 'ubicacion', 720, 230),
        n('persona', 'handoff', 720, 340, { text: 'Dale. Dejá tu mensaje acá y te responden personalmente apenas puedan.', reason: 'Pidió hablar con el consultorio' }),
        n('algomas', 'options', 1080, 130, { text: '¿Necesitás algo más?', options: [{ id: 'sacar', label: 'Sacar un turno' }, { id: 'menu', label: 'Volver al menú' }, { id: 'no', label: 'No, gracias' }] }),
        n('fin', 'end', 1440, 240, { text: 'Gracias por escribir. Cuando necesites, escribí *turno*.' }),
      ],
      edges: [e('inicio', 'menu'), e('menu', 'turno', 'sacar'), e('menu', 'mios', 'mios'), e('menu', 'obras', 'obras'), e('menu', 'lugar', 'lugar'), e('menu', 'persona', 'humano'),
        e('obras', 'algomas'), e('lugar', 'algomas'), e('algomas', 'turno', 'sacar'), e('algomas', 'menu', 'menu'), e('algomas', 'fin', 'no')],
    },
  },
  {
    id: 'completa', nombre: 'Con urgencias', ayuda: 'Saluda distinto a quien ya se atendió y pregunta qué pasó en una urgencia.',
    crudo: {
      nodes: [
        n('inicio', 'start', 0, 240), n('quien', 'returning', 330, 200),
        n('conturno', 'message', 630, 20, { text: 'Hola, {{nombre|qué tal}}. Tenés un turno el {{proximo_turno}}.' }),
        n('conocido', 'message', 630, 200, { text: 'Hola, {{nombre|qué tal}}. Qué bueno verte de nuevo por *{{consultorio}}*.' }),
        n('nuevo', 'message', 630, 380, { text: 'Hola, bienvenido a *{{consultorio}}*. Soy el asistente de turnos.' }),
        n('menu', 'options', 950, 160, { text: '¿Qué necesitás? Respondé con el número:', options: [{ id: 'sacar', label: 'Sacar un turno' }, { id: 'urgencia', label: 'Tengo una urgencia' }, { id: 'mios', label: 'Ver, cambiar o cancelar mis turnos' }, { id: 'preguntas', label: 'Hacer una consulta' }, { id: 'humano', label: 'Hablar con el consultorio' }] }),
        n('turno', 'turno', 1350, -60),
        n('quepaso', 'question', 1350, 110, { text: 'Contame en una línea qué te pasó.', variable: 'urgencia', en_nota: true }),
        n('turnourgente', 'turno', 1670, 90, { servicio: 'Urgencia por dolor' }),
        n('sinlugar', 'handoff', 1990, 170, { text: 'Le aviso al consultorio para ver cómo ayudarte. Dejá tu mensaje acá.', reason: 'Urgencia sin turno: {{urgencia}}' }),
        n('mios', 'mis_turnos', 1350, 260),
        n('preguntas', 'preguntas', 1350, 360, { text: 'Preguntame lo que quieras: precios, obras sociales, horarios. Para volver, escribí *menú*.' }),
        n('persona', 'handoff', 1350, 540, { text: 'Dale. Dejá tu mensaje acá y te responden apenas puedan.', reason: 'Pidió hablar con el consultorio' }),
      ],
      edges: [e('inicio', 'quien'), e('quien', 'conturno', 'open'), e('quien', 'conocido', 'known'), e('quien', 'nuevo', 'new'), e('conturno', 'menu'), e('conocido', 'menu'), e('nuevo', 'menu'),
        e('menu', 'turno', 'sacar'), e('menu', 'quepaso', 'urgencia'), e('menu', 'mios', 'mios'), e('menu', 'preguntas', 'preguntas'), e('menu', 'persona', 'humano'),
        e('quepaso', 'turnourgente'), e('turnourgente', 'sinlugar', 'no'), e('preguntas', 'menu', 'next'), e('preguntas', 'persona', 'human')],
    },
  },
  { id: 'vacia', nombre: 'Empezar de cero', ayuda: 'Solo el inicio.', crudo: { nodes: [n('inicio', 'start', 0, 0)], edges: [] } },
]
