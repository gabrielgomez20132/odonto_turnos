import type { DatosPaso, Grafo, Nodo } from '@/lib/flujo-modelo'
import { normalizarTelefono } from '@/lib/telefono'
import { dniValido } from '@/lib/validar'
import { elegir, listar, plano } from './texto'

// Motor de los flujos. Es puro: avanza por el grafo y delega todo lo que tenga efecto (mandar, reservar, derivar) en `Efectos`.
// Por eso el mismo motor sirve para el chat real y para el simulador del editor. Portado del de break_crm.

export type EstadoFlujo = {
  /** Paso donde se quedó esperando al paciente. */
  nodo: string | null
  vars: Record<string, string>
  /** Respuestas que se anotan en el turno. */
  notas: { p: string; r: string }[]
  fallos: number
}
export const estadoNuevo = (vars: Record<string, string> = {}): EstadoFlujo => ({ nodo: null, vars, notas: [], fallos: 0 })

export interface Efectos {
  decir(texto: string): void
  /** Texto de un paso informativo del consultorio. */
  informar(tipo: 'obras' | 'ubicacion'): Promise<string>
  /** Entra a un paso cerrado. Devuelve la salida si terminó en el momento, o null si quedó charlando. */
  bloque(n: Nodo<'turno' | 'mis_turnos'>): Promise<string | null>
  derivar(motivo: string): Promise<void>
  respuestaGuardada(texto: string): Promise<string | null>
  situacion(): Promise<'open' | 'known' | 'new'>
}

const MAX_PASOS = 60

/** {{dato}} o, por si está vacío, {{dato|otro texto}} */
export const completar = (texto: string, vars: Record<string, string>) =>
  texto.replace(/\{\{\s*([\p{L}\w.]+)\s*(?:\|([^}]*))?\}\}/gu, (_, k: string, defecto?: string) => (vars[k] ?? '').trim() || (defecto ?? '').trim())

const siguiente = (g: Grafo, id: string, salida: string | null = null) => g.edges.find((e) => e.source === id && e.sourceHandle === salida)?.target ?? null
const nodo = (g: Grafo, id: string | null) => g.nodes.find((n) => n.id === id)
const menuDe = (d: DatosPaso['options'], vars: Record<string, string>) => listar(d.options.map((o) => ({ valor: o.id, texto: completar(o.label, vars) })))
/** Primera línea de la pregunta, para que la nota del turno se entienda sola. */
const titulo = (s: string) => s.replace(/[*_~]/g, '').split('\n').map((x) => x.trim()).filter(Boolean).at(-1)?.slice(0, 90) ?? ''

export async function iniciar(g: Grafo, e: EstadoFlujo, fx: Efectos) {
  e.fallos = 0
  e.notas = []
  await avanzar(g, e, fx, g.nodes.find((n) => n.type === 'start')?.id ?? null)
}

/** Sigue el flujo por la salida de un paso cerrado que ya terminó. */
export const continuar = (g: Grafo, e: EstadoFlujo, fx: Efectos, salida: string) => {
  const n = nodo(g, e.nodo)
  return avanzar(g, e, fx, n ? siguiente(g, n.id, n.type === 'mis_turnos' ? null : salida) : null)
}

const VALIDAR: Record<DatosPaso['question']['validation'], (s: string) => boolean> = {
  none: (s) => !!s.trim(),
  email: (s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim()),
  phone: (s) => !!normalizarTelefono(s),
  number: (s) => /^\d+([.,]\d+)?$/.test(s.trim()),
  dni: (s) => !!dniValido(s),
}

/** Procesa lo que escribió el paciente en el paso donde el flujo estaba esperando. */
export async function recibir(g: Grafo, e: EstadoFlujo, fx: Efectos, texto: string): Promise<void> {
  const n = nodo(g, e.nodo)
  if (!n) return iniciar(g, e, fx)
  const pasar = (salida: string | null) => { e.fallos = 0; return avanzar(g, e, fx, siguiente(g, n.id, salida)) }

  if (n.type === 'question') {
    if (!VALIDAR[n.data.validation](texto)) {
      fx.decir(completar(n.data.error_text, e.vars) || 'No pude entender ese dato. ¿Me lo escribís de nuevo?')
      return
    }
    const r = texto.trim().slice(0, 500)
    if (n.data.variable) e.vars[n.data.variable] = r
    if (n.data.en_nota) e.notas.push({ p: titulo(completar(n.data.text, e.vars)), r })
    return pasar(null)
  }

  if (n.type === 'options') {
    const ops = n.data.options.map((o) => ({ valor: o.id, texto: completar(o.label, e.vars) }))
    const o = elegir(texto, ops)
    if (o) {
      if (n.data.variable) e.vars[n.data.variable] = o.texto
      if (n.data.en_nota) e.notas.push({ p: titulo(completar(n.data.text, e.vars)), r: o.texto })
      return pasar(o.valor)
    }
    const guardada = /^\d+$/.test(plano(texto)) ? null : await fx.respuestaGuardada(texto)
    if (guardada) {
      fx.decir(completar(guardada, e.vars))
      fx.decir(`¿Seguimos? Elegí una opción:\n\n${menuDe(n.data, e.vars)}`)
      return
    }
    // "turno" a secas, si el flujo tiene por dónde reservar, no necesita coincidir con una opción.
    const reservar = /\bturnos?\b/.test(plano(texto)) && g.nodes.find((x) => x.type === 'turno')
    if (reservar) { e.fallos = 0; return avanzar(g, e, fx, reservar.id) }
    e.fallos++
    fx.decir(`No reconocí esa opción. Respondé con el número:\n\n${menuDe(n.data, e.vars)}${e.fallos >= 2 ? '\n\n_Si preferís que te atienda una persona, escribí *persona*._' : ''}`)
    return
  }

  if (n.type === 'preguntas') {
    const guardada = await fx.respuestaGuardada(texto)
    if (guardada) { e.fallos = 0; fx.decir(completar(guardada, e.vars)); return }
    e.fallos++
    if (e.fallos < 2) {
      fx.decir(completar(n.data.sin_respuesta, e.vars) || 'Eso no lo sé. ¿Me lo preguntás con otras palabras? Para volver, escribí *menú*.')
      return
    }
    if (siguiente(g, n.id, 'human')) return pasar('human')
    e.nodo = null
    fx.decir('Eso no lo sé responder. Dejá tu mensaje acá y te contestan apenas puedan.')
    return fx.derivar(`Preguntó algo sin respuesta guardada: ${texto.slice(0, 200)}`)
  }

  return pasar(null)
}

const numero = (s: string) => Number(s.replace(/\./g, '').replace(',', '.')) || 0

async function avanzar(g: Grafo, e: EstadoFlujo, fx: Efectos, desde: string | null) {
  let id = desde
  for (let i = 0; i < MAX_PASOS && id; i++) {
    const n = nodo(g, id)
    if (!n) break
    const c = (t: string) => completar(t, e.vars)
    switch (n.type) {
      case 'message': fx.decir(c(n.data.text)); break
      case 'question': fx.decir(c(n.data.text)); e.nodo = n.id; return
      case 'options': fx.decir([c(n.data.text), menuDe(n.data, e.vars)].filter(Boolean).join('\n\n')); e.nodo = n.id; return
      case 'preguntas': fx.decir(c(n.data.text)); e.nodo = n.id; return
      case 'obras': case 'ubicacion': fx.decir(await fx.informar(n.type)); break
      case 'turno': case 'mis_turnos': {
        e.nodo = n.id
        const salida = await fx.bloque(n)
        if (salida === null) return
        id = siguiente(g, n.id, n.type === 'mis_turnos' ? null : salida)
        continue
      }
      case 'returning': {
        // Si una salida no está conectada, se usa la siguiente más general.
        const s = await fx.situacion()
        const orden = { open: ['open', 'known', 'new'], known: ['known', 'new'], new: ['new'] }[s]
        id = orden.map((x) => siguiente(g, n.id, x)).find(Boolean) ?? null
        continue
      }
      case 'condition': {
        const [v, x] = [e.vars[n.data.variable] ?? '', c(n.data.value)]
        const [pv, px] = [plano(v), plano(x)]
        const ok = { equals: pv === px, not_equals: pv !== px, contains: !!px && pv.includes(px), exists: !!pv, gt: numero(v) > numero(x), lt: numero(v) < numero(x) }[n.data.operator]
        id = siguiente(g, n.id, ok ? 'true' : 'false')
        continue
      }
      case 'set_variable': if (n.data.variable) e.vars[n.data.variable] = c(n.data.value); break
      case 'handoff': e.nodo = null; fx.decir(c(n.data.text)); return fx.derivar(c(n.data.reason) || 'Pidió hablar con una persona')
      case 'end': fx.decir(c(n.data.text)); e.nodo = null; return
      case 'start': break
    }
    id = siguiente(g, n.id)
  }
  e.nodo = null
}
