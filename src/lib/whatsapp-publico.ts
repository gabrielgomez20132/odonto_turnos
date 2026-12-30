import { cache } from 'react'
import { configuracion } from './catalogo'
import { consultarUno } from './db'

const estadoWA = cache(() => consultarUno<{ telefono: string | null; ok: number }>(
  "SELECT telefono, (estado = 'conectado' AND latido_en > UTC_TIMESTAMP() - INTERVAL 1 MINUTE) AS ok FROM wa_estado WHERE id = 1"))

/** ¿El bot está conectado y mandando mensajes en este momento? */
export const whatsappConectado = async () => !!(await estadoWA())?.ok

/** Número al que escriben los pacientes: el vinculado al bot o, si no hay, el que figura en los ajustes. */
export async function telefonoPublico(): Promise<string | null> {
  const w = await estadoWA()
  return (w?.ok && w.telefono) || (await configuracion()).telefono || null
}
