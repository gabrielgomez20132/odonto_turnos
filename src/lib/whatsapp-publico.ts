import { cache } from 'react'
import { configuracion } from './catalogo'
import { consultarUno } from './db'

const estadoWA = cache((od: number) => consultarUno<{ telefono: string | null; ok: number }>(
  "SELECT telefono, (estado = 'conectado' AND latido_en > UTC_TIMESTAMP() - INTERVAL 1 MINUTE) AS ok FROM wa_estado WHERE odontologo_id = ?", [od]))

/** ¿El bot de este odontólogo está conectado y mandando mensajes en este momento? */
export const whatsappConectado = async (od: number) => !!(await estadoWA(od))?.ok

/** Número al que escriben los pacientes: el vinculado al bot o, si no hay, el que figura en los ajustes. */
export async function telefonoPublico(od: number): Promise<string | null> {
  const w = await estadoWA(od)
  return (w?.ok && w.telefono) || (await configuracion(od)).telefono || null
}
