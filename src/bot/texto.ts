import { DIAS, MESES, diaSemana, esFecha, hoy, sumarDias } from '@/lib/fechas'

/** minúsculas, sin acentos ni signos: "¡Mañana, sí!" → "manana si" */
export const plano = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}:.\/ ]/gu, ' ').replace(/\s+/g, ' ').trim()

export type Opcion = { valor: string; texto: string; extra?: string }

export const listar = (ops: Opcion[]) => ops.map((o, i) => `*${i + 1}.* ${o.texto}${o.extra ? ` _(${o.extra})_` : ''}`).join('\n')

/** Entiende el número de la lista ("2", "la 2", "opcion 2") o el nombre de la opción ("osep"). */
export function elegir(texto: string, ops: Opcion[]): Opcion | null {
  const t = plano(texto).replace(/\.$/, '')
  const n = /^(?:(?:la|el|opcion|numero|nro) )*(\d{1,2})$/.exec(t)
  if (n) return ops[Number(n[1]) - 1] ?? null
  if (t.length < 3) return null
  const exacta = ops.find((o) => plano(o.texto) === t)
  if (exacta) return exacta
  const parecidas = ops.filter((o) => {
    const p = plano(o.texto)
    return p.includes(t) || (p.length >= 4 && ` ${t} `.includes(` ${p} `))
      || t.split(' ').some((w) => w.length >= 4 && !VACIAS.has(w) && p.split(' ').includes(w))
  })
  return parecidas.length === 1 ? parecidas[0] : null
}
const VACIAS = new Set(['para', 'quiero', 'turno', 'tengo', 'dental', 'salud', 'medical', 'hola', 'necesito'])

/** "10:30", "10.30", "10", "a las 5", "5 de la tarde" → 'HH:MM' si está entre los horarios ofrecidos. */
export function leerHora(texto: string, ofrecidas: string[]): string | null {
  const t = plano(texto)
  if (/\d\/\d|\d de [a-z]+(ro|zo|il|yo|io|to|bre)\b/.test(t)) return null // es una fecha
  const m = /(?:^|\D)(\d{1,2})(?:[:.](\d{2}))?(?!\d)/.exec(t)
  if (!m) return null
  const h = Number(m[1])
  const min = m[2] ?? (/\by media\b/.test(t) ? '30' : '00')
  const posibles = [h, h + 12].map((x) => `${String(x).padStart(2, '0')}:${min}`).filter((x) => ofrecidas.includes(x))
  if (posibles.length === 2) return /tarde|noche|pm/.test(t) ? posibles[1] : posibles[0]
  return posibles[0] ?? null
}

/** "hoy", "mañana", "el viernes", "5/1", "5 de enero" → 'YYYY-MM-DD' */
export function leerDia(texto: string): string | null {
  const t = plano(texto)
  const h = hoy()
  if (/\bpasado manana\b/.test(t)) return sumarDias(h, 2)
  if (/\bhoy\b/.test(t)) return h
  if (/\bmanana\b/.test(t) && !/(la|de|por la) manana\b/.test(t)) return sumarDias(h, 1)
  const dm = /\b(\d{1,2})\/(\d{1,2})\b/.exec(t)
  const mes = MESES.findIndex((x) => t.includes(`de ${plano(x)}`))
  const dd = /\b(\d{1,2}) de\b/.exec(t)
  const par = dm ? [Number(dm[1]), Number(dm[2])] : mes >= 0 && dd ? [Number(dd[1]), mes + 1] : null
  if (par) {
    const anio = Number(h.slice(0, 4))
    for (const a of [anio, anio + 1]) {
      const f = `${a}-${String(par[1]).padStart(2, '0')}-${String(par[0]).padStart(2, '0')}`
      if (esFecha(f) && f >= h) return f
    }
    return null
  }
  const d = DIAS.findIndex((x) => new RegExp(`\\b${plano(x)}\\b`).test(t))
  if (d >= 0) return sumarDias(h, (d - diaSemana(h) + 7) % 7)
  return null
}

export const esSi = (t: string) => /^(1|si|sii+|ok|okey|dale|confirmo|confirmar|correcto|perfecto|listo|de una)$/.test(plano(t))
export const esNo = (t: string) => /^(2|no|noo+|cambiar|cancelar|cancelo)$/.test(plano(t))
