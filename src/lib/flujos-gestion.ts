import { z } from 'zod'
import type { Estado } from '@/app/admin/tipos-estado'
import { probar } from '@/bot/conversacion'
import { consultarUno, ejecutar } from './db'
import { ErrorFlujo, importarArchivo, leerGrafo, PLANTILLAS, revisar, type Grafo } from './flujo-modelo'
import { borrarFlujo, crearFlujo, flujo, flujos, guardarFlujo, publicarFlujo, separarPalabras, usarBotOriginal } from './flujos'

// Lo que se puede hacer con los flujos. Lo usan el backoffice del odontólogo y el dashboard del administrador:
// cada uno verifica primero su sesión y después llama acá con el odontólogo que corresponde.

export type ConId = (Estado & { id?: number; avisos?: string[] }) | null
const MAX_FLUJOS = 30
const nombreZ = z.string().trim().min(1).max(120)

async function hayLugar(od: number) {
  return (await consultarUno<{ n: number }>('SELECT COUNT(*) AS n FROM flujos WHERE odontologo_id = ?', [od]))!.n < MAX_FLUJOS
}

export async function crear(od: number, nombre: unknown, plantilla: unknown): Promise<ConId> {
  const n = nombreZ.safeParse(nombre)
  if (!n.success) return { error: 'Escribí un nombre para el flujo.' }
  const p = PLANTILLAS.find((x) => x.id === plantilla) ?? PLANTILLAS[0]
  if (!(await hayLugar(od))) return { error: `Hay ${MAX_FLUJOS} flujos. Eliminá alguno que no uses.` }
  return { ok: 'Flujo creado.', id: await crearFlujo(od, n.data, leerGrafo(p.crudo).grafo) }
}

/** `contenido` es el texto del archivo. Entra pausado, salvo que se pida activarlo. */
export async function importar(od: number, contenido: unknown, archivo: unknown, activar: boolean): Promise<ConId> {
  if (typeof contenido !== 'string' || contenido.length > 900_000) return { error: 'El archivo es demasiado grande para ser un flujo.' }
  if (!(await hayLugar(od))) return { error: `Hay ${MAX_FLUJOS} flujos. Eliminá alguno que no uses.` }
  try {
    const { nombre, grafo, avisos } = importarArchivo(JSON.parse(contenido.replace(/^\uFEFF/, '')), String(archivo ?? '').replace(/\.json$/i, '') || undefined)
    const graves = revisar(grafo).filter((p) => p.grave)
    const id = await crearFlujo(od, nombre, grafo)
    if (!activar) return { ok: `Importé "${nombre}" (${grafo.nodes.length} pasos). Está pausado: revisalo y activalo cuando quieras.`, id, avisos }
    if (graves.length) return { error: `Importé "${nombre}", pero no lo activé: ${graves[0].texto}`, id, avisos }
    await publicarFlujo(od, id)
    return { ok: `Importé "${nombre}" (${grafo.nodes.length} pasos) y el bot ya lo está usando.`, id, avisos }
  } catch (e) {
    if (e instanceof SyntaxError) return { error: 'Ese archivo no es un JSON válido.' }
    if (e instanceof ErrorFlujo) return { error: e.message }
    throw e
  }
}

export async function guardar(od: number, id: unknown, nombre: unknown, grafo: unknown): Promise<Estado> {
  try {
    const n = nombreZ.safeParse(nombre)
    const r = await guardarFlujo(od, Number(id), n.success ? n.data : 'Sin nombre', leerGrafo(grafo).grafo)
    return r.affectedRows ? { ok: '' } : { error: 'Este flujo ya no existe.' }
  } catch (e) {
    if (e instanceof ErrorFlujo) return { error: e.message }
    throw e
  }
}

export async function activar(od: number, id: unknown): Promise<Estado> {
  const f = await flujo(od, Number(id))
  if (!f) return { error: 'Este flujo ya no existe.' }
  const graves = revisar(f.grafo).filter((p) => p.grave)
  if (graves.length) return { error: `Todavía no se puede publicar: ${graves[0].texto}` }
  await publicarFlujo(od, f.id)
  return { ok: 'Publicado. El bot ya contesta con este flujo.' }
}

export async function original(od: number): Promise<Estado> {
  await usarBotOriginal(od)
  return { ok: 'El bot volvió a la conversación original. Tus flujos quedaron guardados.' }
}

export async function eliminar(od: number, id: unknown): Promise<Estado> {
  const r = await borrarFlujo(od, Number(id))
  return r.affectedRows ? { ok: 'Flujo eliminado.' } : { error: 'No se puede eliminar el flujo que está usando el bot.' }
}

export async function descargar(od: number, id: unknown): Promise<{ format: string; version: number; name: string; graph: Grafo } | null> {
  const f = await flujo(od, Number(id))
  return f && { format: 'odonto-turnos-flow', version: 1, name: f.nombre, graph: f.grafo }
}

export async function simular(od: number, grafo: unknown, texto: unknown, estado: unknown, situacion: unknown): Promise<{ respuestas: string[]; estado: unknown; nodo: string | null; error?: string }> {
  const s = situacion === 'known' || situacion === 'open' ? situacion : 'new'
  try {
    return await probar(od, leerGrafo(grafo).grafo, typeof texto === 'string' ? texto.slice(0, 2000) : null, estado, s)
  } catch (e) {
    if (!(e instanceof ErrorFlujo)) console.error(e)
    return { respuestas: [], estado: null, nodo: null, error: e instanceof ErrorFlujo ? e.message : 'La prueba se cortó. Empezala de nuevo.' }
  }
}

export async function guardarRespuesta(od: number, d: { id?: unknown; palabras?: unknown; respuesta?: unknown; activa?: unknown }): Promise<Estado> {
  const palabras = separarPalabras(String(d.palabras ?? ''))
  const respuesta = String(d.respuesta ?? '').trim().slice(0, 3000)
  if (!palabras.length) return { campos: { palabras: 'Escribí al menos una palabra de 3 letras o más.' } }
  if (!respuesta) return { campos: { respuesta: 'Escribí qué contesta el bot.' } }
  const fila = { palabras: palabras.join(', ').slice(0, 500), respuesta, activa: d.activa === false ? 0 : 1 }
  if (d.id) await ejecutar('UPDATE respuestas SET ? WHERE odontologo_id = ? AND id = ?', [fila, od, Number(d.id)])
  else {
    if ((await consultarUno<{ n: number }>('SELECT COUNT(*) AS n FROM respuestas WHERE odontologo_id = ?', [od]))!.n >= 100) return { error: 'Llegaste a las 100 respuestas.' }
    await ejecutar('INSERT INTO respuestas SET ?', [{ ...fila, odontologo_id: od }])
  }
  return { ok: 'Respuesta guardada.' }
}
export async function borrarRespuesta(od: number, id: unknown): Promise<Estado> {
  await ejecutar('DELETE FROM respuestas WHERE odontologo_id = ? AND id = ?', [od, Number(id)])
  return { ok: 'Respuesta eliminada.' }
}

export { flujos }
