import { plano } from '@/bot/texto'
import { configuracion, consultorios, horarios, obrasSociales, resumenHorarios, servicios } from './catalogo'
import { consultar, consultarUno, ejecutar, transaccion } from './db'
import { fechaLarga } from './fechas'
import { leerGrafo, type Grafo } from './flujo-modelo'
import { mostrarTelefono } from './telefono'
import { proximosPorTelefono } from './turnos'

export type FlujoResumen = { id: number; nombre: string; activo: boolean; sin_publicar: boolean; pasos: number }

export const flujos = async (od: number) => (await consultar<FlujoResumen & { sin_publicar: unknown }>(
  `SELECT id, nombre, activo, (publicado IS NULL OR CAST(publicado AS BINARY) <> CAST(grafo AS BINARY)) AS sin_publicar, JSON_LENGTH(grafo, '$.nodes') AS pasos FROM flujos WHERE odontologo_id = ? ORDER BY activo DESC, id DESC`, [od]))
  .map((f): FlujoResumen => ({ ...f, sin_publicar: !!Number(f.sin_publicar) }))

export async function flujo(od: number, id: number): Promise<{ id: number; nombre: string; activo: boolean; grafo: Grafo; sin_publicar: boolean } | null> {
  const f = await consultarUno<{ id: number; nombre: string; activo: boolean; grafo: string; publicado: string | null }>(
    'SELECT id, nombre, activo, grafo, publicado FROM flujos WHERE odontologo_id = ? AND id = ?', [od, id])
  return f && { id: f.id, nombre: f.nombre, activo: f.activo, sin_publicar: f.publicado !== f.grafo, grafo: leerGrafo(JSON.parse(f.grafo)).grafo }
}

/** El que usa el bot, o null si usa la conversación original. */
export async function flujoActivo(od: number): Promise<{ id: number; grafo: Grafo } | null> {
  const f = await consultarUno<{ id: number; publicado: string }>('SELECT id, publicado FROM flujos WHERE odontologo_id = ? AND activo = 1 AND publicado IS NOT NULL LIMIT 1', [od])
  if (!f) return null
  try { return { id: f.id, grafo: leerGrafo(JSON.parse(f.publicado)).grafo } } catch { return null } // ante la duda, el original
}

export const crearFlujo = async (od: number, nombre: string, g: Grafo) =>
  (await ejecutar('INSERT INTO flujos (odontologo_id, nombre, grafo, creado_en, actualizado_en) VALUES (?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())', [od, nombre, JSON.stringify(g)])).insertId

export const guardarFlujo = (od: number, id: number, nombre: string, g: Grafo) =>
  ejecutar('UPDATE flujos SET nombre = ?, grafo = ?, actualizado_en = UTC_TIMESTAMP() WHERE odontologo_id = ? AND id = ?', [nombre, JSON.stringify(g), od, id])

export const publicarFlujo = (od: number, id: number) => transaccion(async (con) => {
  const r = await ejecutar('UPDATE flujos SET publicado = grafo, activo = 1, actualizado_en = UTC_TIMESTAMP() WHERE odontologo_id = ? AND id = ?', [od, id], con)
  if (r.affectedRows) await ejecutar('UPDATE flujos SET activo = 0 WHERE odontologo_id = ? AND id <> ?', [od, id], con)
  return r.affectedRows > 0
})
export const usarBotOriginal = (od: number) => ejecutar('UPDATE flujos SET activo = 0 WHERE odontologo_id = ?', [od])
export const borrarFlujo = (od: number, id: number) => ejecutar('DELETE FROM flujos WHERE odontologo_id = ? AND id = ? AND activo = 0', [od, id])

// ── Respuestas guardadas ────────────────────────────────────────────

export type Respuesta = { id: number; palabras: string; respuesta: string; activa: boolean; usos: number }
export const respuestas = (od: number) => consultar<Respuesta>('SELECT id, palabras, respuesta, activa, usos FROM respuestas WHERE odontologo_id = ? ORDER BY id', [od])

export const separarPalabras = (s: string) => [...new Set(s.split(/[,\n]/).map(plano).filter((x) => x.length >= 3))].slice(0, 30)

/** La que tenga más palabras clave presentes, como palabras completas. Si empatan, la más específica. */
export async function buscarRespuesta(od: number, texto: string, contar = true): Promise<string | null> {
  const t = ` ${plano(texto)} `
  let mejor: { id: number; respuesta: string; puntaje: number } | null = null
  for (const r of await consultar<Respuesta>('SELECT * FROM respuestas WHERE odontologo_id = ? AND activa = 1', [od])) {
    const presentes = separarPalabras(r.palabras).filter((p) => t.includes(` ${p} `))
    const puntaje = presentes.length * 1000 + presentes.join('').length
    if (presentes.length && puntaje > (mejor?.puntaje ?? 0)) mejor = { id: r.id, respuesta: r.respuesta, puntaje }
  }
  if (mejor && contar) await ejecutar('UPDATE respuestas SET usos = usos + 1 WHERE odontologo_id = ? AND id = ?', [od, mejor.id])
  return mejor?.respuesta ?? null
}

// ── Datos para completar los textos ─────────────────────────────────

export async function textoUbicacion(od: number): Promise<string> {
  const [cs, hs] = [await consultorios(od, true), await horarios(od)]
  return cs.map((x) => {
    const dir = [x.direccion, x.localidad].filter(Boolean).join(', ')
    const h = resumenHorarios(hs.filter((y) => y.consultorio_id === x.id))
    const donde = cs.length > 1 ? [x.nombre, dir].filter(Boolean).join(': ') : dir
    return [donde && `📍 ${donde}`, x.mapa_url, ...h.map((y) => `🕘 ${y.dias}: ${y.franjas}`)].filter(Boolean).join('\n')
  }).filter(Boolean).join('\n\n')
}
export const textoObras = async (od: number) =>
  `Trabajamos con:\n\n${(await obrasSociales(od, true)).map((o) => `• ${o.nombre}`).join('\n')}`

export async function variables(od: number, telefono: string | null, contacto: string): Promise<{ vars: Record<string, string>; situacion: 'open' | 'known' | 'new' }> {
  const [c, cs, hs, os, ss, proximos, paciente, ubicacion] = await Promise.all([
    configuracion(od), consultorios(od, true), horarios(od), obrasSociales(od, true), servicios(od, true),
    telefono ? proximosPorTelefono(od, telefono) : [],
    telefono ? consultarUno<{ nombre: string }>('SELECT nombre FROM pacientes WHERE odontologo_id = ? AND telefono = ? ORDER BY id LIMIT 1', [od, telefono]) : null,
    textoUbicacion(od),
  ])
  const prox = proximos[0]
  return {
    situacion: prox ? 'open' : paciente ? 'known' : 'new',
    vars: {
      nombre: (paciente?.nombre ?? contacto).trim().split(/\s+/)[0] ?? '',
      profesional: c.nombre_profesional, consultorio: c.nombre_consultorio, telefono: mostrarTelefono(telefono), ubicacion,
      direccion: cs.map((x) => [x.direccion, x.localidad].filter(Boolean).join(', ')).filter(Boolean).join('\n'),
      horarios: cs.map((x) => [cs.length > 1 && `${x.nombre}:`, ...resumenHorarios(hs.filter((h) => h.consultorio_id === x.id)).map((h) => `${h.dias}: ${h.franjas}`)].filter(Boolean).join('\n')).join('\n\n'),
      obras_sociales: os.map((o) => `• ${o.nombre}`).join('\n'),
      precios: ss.filter((s) => s.precio).map((s) => `• ${s.nombre}: $ ${s.precio!.toLocaleString('es-AR')}`).join('\n'),
      proximo_turno: prox ? `${fechaLarga(prox.fecha)} a las ${prox.hora_inicio}` : '',
    },
  }
}
