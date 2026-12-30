// Límite simple de intentos en memoria. Alcanza para un solo servidor, que es el caso de un consultorio.
const intentos = new Map<string, number[]>()

export function permitido(clave: string, max: number, ventanaMs: number): boolean {
  const t = Date.now()
  const lista = (intentos.get(clave) ?? []).filter((x) => t - x < ventanaMs)
  if (lista.length >= max) return false
  lista.push(t)
  intentos.set(clave, lista)
  if (intentos.size > 5000) for (const [k, v] of intentos) if (t - v[v.length - 1] > ventanaMs) intentos.delete(k)
  return true
}
