import { z } from 'zod'
import { esFecha, esHora } from './fechas'
import { normalizarTelefono } from './telefono'

export const nombreValido = (s: string) => {
  const n = s.trim().replace(/\s+/g, ' ')
  return /^[\p{L}'’.\- ]{5,120}$/u.test(n) && n.includes(' ') ? n : null
}
export const dniValido = (s: string) => {
  const d = s.replace(/[.\s-]/g, '')
  return /^\d{7,8}$/.test(d) ? d : null
}

const id = z.coerce.number().int().positive()
export const fechaZ = z.string().refine(esFecha, 'La fecha no es válida.')
export const horaZ = z.string().refine(esHora, 'La hora no es válida.')
export const idZ = id

const conTransformacion = (fn: (s: string) => string | null, msg: string) =>
  z.string().transform((s, ctx) => {
    const r = fn(s)
    if (r === null) ctx.addIssue({ code: 'custom', message: msg })
    return r ?? ''
  })

export const nombreZ = conTransformacion(nombreValido, 'Escribí nombre y apellido.')
export const dniZ = conTransformacion(dniValido, 'El DNI tiene 7 u 8 números.')
export const telefonoZ = conTransformacion(normalizarTelefono, 'Escribí el celular con código de área, por ejemplo 383 412 3456.')
export const emailZ = z.union([z.literal(''), z.email('Revisá el correo: falta algo.')])

export const reservaZ = z.object({
  consultorioId: id,
  servicioId: id,
  obraSocialId: id,
  fecha: fechaZ,
  hora: horaZ,
  nombre: nombreZ,
  dni: dniZ,
  telefono: telefonoZ,
  email: emailZ.default(''),
  nroCredencial: z.string().trim().max(60).default(''),
  nota: z.string().trim().max(500).default(''),
})

/** Primer mensaje de error de cada campo. */
export function erroresPorCampo(e: z.ZodError): Record<string, string> {
  const r: Record<string, string> = {}
  for (const i of e.issues) r[String(i.path[0] ?? '_')] ??= i.message
  return r
}
