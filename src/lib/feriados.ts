import { diaSemana, sumarDias } from './fechas'

function pascua(anio: number): string {
  const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const x = h + l - 7 * m + 114
  return `${anio}-${String(Math.floor(x / 31)).padStart(2, '0')}-${String((x % 31) + 1).padStart(2, '0')}`
}

/** Los trasladables pasan al lunes: anterior si caen martes o miércoles, siguiente si caen jueves o viernes (ley 27.399). */
function trasladar(f: string) {
  const d = diaSemana(f)
  if (d === 2 || d === 3) return sumarDias(f, 1 - d)
  if (d === 4 || d === 5) return sumarDias(f, 8 - d)
  return f
}

/** Feriados nacionales argentinos calculados. No incluye los días no laborables "puente", que se decretan cada año. */
export function feriados(anio: number): { fecha: string; motivo: string }[] {
  const p = pascua(anio)
  const f = (md: string) => `${anio}-${md}`
  return [
    { fecha: f('01-01'), motivo: 'Año Nuevo' },
    { fecha: sumarDias(p, -48), motivo: 'Carnaval' },
    { fecha: sumarDias(p, -47), motivo: 'Carnaval' },
    { fecha: f('03-24'), motivo: 'Día de la Memoria' },
    { fecha: sumarDias(p, -2), motivo: 'Viernes Santo' },
    { fecha: f('04-02'), motivo: 'Día del Veterano y de los Caídos en Malvinas' },
    { fecha: f('05-01'), motivo: 'Día del Trabajador' },
    { fecha: f('05-25'), motivo: 'Revolución de Mayo' },
    { fecha: trasladar(f('06-17')), motivo: 'Paso a la Inmortalidad de Güemes' },
    { fecha: f('06-20'), motivo: 'Día de la Bandera' },
    { fecha: f('07-09'), motivo: 'Día de la Independencia' },
    { fecha: trasladar(f('08-17')), motivo: 'Paso a la Inmortalidad de San Martín' },
    { fecha: trasladar(f('10-12')), motivo: 'Día del Respeto a la Diversidad Cultural' },
    { fecha: trasladar(f('11-20')), motivo: 'Día de la Soberanía Nacional' },
    { fecha: f('12-08'), motivo: 'Inmaculada Concepción' },
    { fecha: f('12-25'), motivo: 'Navidad' },
  ].sort((a, b) => a.fecha.localeCompare(b.fecha))
}
