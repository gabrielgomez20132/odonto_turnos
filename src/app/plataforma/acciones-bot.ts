'use server'

import { revalidatePath } from 'next/cache'
import { consultarUno } from '@/lib/db'
import * as G from '@/lib/flujos-gestion'
import { exigirAdministrador } from '@/lib/sesion'
import { idZ } from '@/lib/validar'

// Lo mismo que en el backoffice, pero hecho por el administrador sobre la cuenta de un odontólogo.

async function od(id: number) {
  await exigirAdministrador()
  const o = await consultarUno<{ id: number }>('SELECT id FROM odontologos WHERE id = ?', [idZ.parse(id)])
  if (!o) throw new Error('No existe ese odontólogo.')
  return o.id
}
const y = async <T>(r: Promise<T>) => { const x = await r; revalidatePath('/', 'layout'); return x }

export async function crearFlujoDe(o: number, nombre: string, plantilla: string) { return y(G.crear(await od(o), nombre, plantilla)) }
export async function importarFlujoDe(o: number, contenido: string, archivo: string, activar: boolean) { return y(G.importar(await od(o), contenido, archivo, activar)) }
export async function activarFlujoDe(o: number, id: number) { return y(G.activar(await od(o), id)) }
export async function usarOriginalDe(o: number) { return y(G.original(await od(o))) }
export async function eliminarFlujoDe(o: number, id: number) { return y(G.eliminar(await od(o), id)) }
export async function descargarFlujoDe(o: number, id: number) { return G.descargar(await od(o), id) }
export async function guardarFlujoDe(o: number, id: number, nombre: string, grafo: unknown) { return G.guardar(await od(o), id, nombre, grafo) }
export async function probarFlujoDe(o: number, grafo: unknown, texto: string | null, estado: unknown, situacion: string) { return G.simular(await od(o), grafo, texto, estado, situacion) }
