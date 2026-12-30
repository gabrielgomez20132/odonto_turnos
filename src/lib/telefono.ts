/**
 * Lleva un teléfono argentino escrito de cualquier forma al formato de WhatsApp: 549 + área + número.
 * Acepta "0383 15 412-3456", "+54 9 383 4123456", "3834123456"… Devuelve null si no se entiende.
 * Los números de otros países se aceptan si empiezan con "+".
 */
export function normalizarTelefono(entrada: string): string | null {
  let d = entrada.replace(/\D/g, '')
  if (entrada.trim().startsWith('+') && !d.startsWith('54')) return d.length >= 8 && d.length <= 15 ? d : null
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('54') && d.length >= 12) d = d.slice(2)
  if (d.startsWith('9') && d.length > 10) d = d.slice(1) // ningún código de área empieza con 9
  if (d.startsWith('0')) d = d.slice(1)
  if (d.length === 12) {
    // Con el "15" viejo en el medio: área de 2 (solo Buenos Aires), 3 o 4 cifras.
    const area = d.startsWith('1115') ? 2 : [3, 4].find((n) => d.slice(n, n + 2) === '15')
    if (area) d = d.slice(0, area) + d.slice(area + 2)
  }
  return /^[1-9]\d{9}$/.test(d) ? `549${d}` : null
}

/** Para mostrar: 5493834123456 → "383 412-3456" */
export function mostrarTelefono(t: string | null | undefined): string {
  if (!t) return ''
  const m = /^549(\d{10})$/.exec(t)
  if (!m) return `+${t}`
  const n = m[1]
  const area = n.startsWith('11') ? 2 : 3
  return `${n.slice(0, area)} ${n.slice(area, -4)}-${n.slice(-4)}`
}

export const enlaceWhatsApp = (t: string, texto?: string) =>
  `https://wa.me/${t}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
