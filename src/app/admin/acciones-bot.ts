'use server'

import { revalidatePath } from 'next/cache'
import * as G from '@/lib/flujos-gestion'
import { exigirSesion } from '@/lib/sesion'
import type { Estado } from './tipos-estado'

// Flujos y respuestas del bot, desde el backoffice de cada odontólogo.

const od = async () => (await exigirSesion()).odontologo_id
const y = async <T>(r: Promise<T>) => { const x = await r; revalidatePath('/', 'layout'); return x }

export async function crearFlujo(nombre: string, plantilla: string) { return y(G.crear(await od(), nombre, plantilla)) }
export async function importarFlujo(contenido: string, archivo: string, activar: boolean) { return y(G.importar(await od(), contenido, archivo, activar)) }
export async function activarFlujo(id: number) { return y(G.activar(await od(), id)) }
export async function usarOriginal() { return y(G.original(await od())) }
export async function eliminarFlujo(id: number) { return y(G.eliminar(await od(), id)) }
export async function descargarFlujo(id: number) { return G.descargar(await od(), id) }
export async function guardarFlujo(id: number, nombre: string, grafo: unknown) { return G.guardar(await od(), id, nombre, grafo) }
export async function probarFlujo(grafo: unknown, texto: string | null, estado: unknown, situacion: string) { return G.simular(await od(), grafo, texto, estado, situacion) }

export async function guardarRespuesta(id: number | null, _: Estado, f: FormData): Promise<Estado> {
  return y(G.guardarRespuesta(await od(), { id, palabras: f.get('palabras'), respuesta: f.get('respuesta'), activa: f.get('activa') === 'on' }))
}
export async function borrarRespuesta(id: number) { return y(G.borrarRespuesta(await od(), id)) }
