// Todo el sistema trabaja con fechas 'YYYY-MM-DD' y horas 'HH:MM' en hora local del consultorio.

export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

export const ZONA = process.env.APP_TIMEZONE || 'America/Argentina/Catamarca'

export function ahora(d = new Date()): { fecha: string; hora: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONA, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(d).map((x) => [x.type, x.value]),
  )
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}

export const hoy = () => ahora().fecha

const aUTC = (fecha: string) => {
  const [a, m, d] = fecha.split('-').map(Number)
  return Date.UTC(a, m - 1, d)
}

export function esFecha(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(aUTC(s)).toISOString().slice(0, 10) === s
}
export const esHora = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)

export const sumarDias = (fecha: string, n: number) => new Date(aUTC(fecha) + n * 864e5).toISOString().slice(0, 10)
export const diaSemana = (fecha: string) => new Date(aUTC(fecha)).getUTCDay()
export const lunesDe = (fecha: string) => sumarDias(fecha, -((diaSemana(fecha) + 6) % 7))

export const aMinutos = (hora: string) => {
  const [h, m] = hora.split(':').map(Number)
  return h * 60 + m
}
export const aHora = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** Minutos absolutos: sirve para comparar dos momentos de la agenda. */
export const minutosAbs = (fecha: string, hora: string) => aUTC(fecha) / 6e4 + aMinutos(hora)
/** Cuántos minutos faltan para ese momento (negativo si ya pasó). */
export const faltanMinutos = (fecha: string, hora: string) => {
  const a = ahora()
  return minutosAbs(fecha, hora) - minutosAbs(a.fecha, a.hora)
}

export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** "viernes 2 de enero" */
export function fechaLarga(fecha: string) {
  const [, m, d] = fecha.split('-').map(Number)
  return `${DIAS[diaSemana(fecha)]} ${d} de ${MESES[m - 1]}`
}
/** "vie 2/1" */
export function fechaCorta(fecha: string) {
  const [, m, d] = fecha.split('-').map(Number)
  return `${DIAS[diaSemana(fecha)].slice(0, 3)} ${d}/${m}`
}
/** "hoy", "mañana" o "viernes 2 de enero" */
export function fechaRelativa(fecha: string) {
  const h = hoy()
  if (fecha === h) return 'hoy'
  if (fecha === sumarDias(h, 1)) return 'mañana'
  return fechaLarga(fecha)
}
/** "2/1/2027" */
export function fechaNumerica(fecha: string) {
  const [a, m, d] = fecha.split('-').map(Number)
  return `${d}/${m}/${a}`
}
export function duracion(min: number) {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const r = min % 60
  return r ? `${h} h ${r} min` : `${h} h`
}
