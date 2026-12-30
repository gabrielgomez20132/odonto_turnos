'use server'

import { revalidatePath } from 'next/cache'
import { permitido } from '@/lib/limite'
import { ipCliente } from '@/lib/sesion'
import { cancelarTurno, crearTurno, ErrorTurno, reprogramarTurno, turnoPorToken } from '@/lib/turnos'
import { erroresPorCampo, fechaZ, horaZ, reservaZ } from '@/lib/validar'

export type Resultado =
  | { ok: true; token: string }
  | { ok: false; error?: string; campos?: Record<string, string>; ocupado?: boolean }

function comoResultado(e: unknown): Resultado {
  if (e instanceof ErrorTurno) return { ok: false, error: e.message, ocupado: e.codigo === 'ocupado' }
  console.error(e)
  return { ok: false, error: 'No pudimos guardar el turno. Probá de nuevo en un momento.' }
}

export async function reservar(datos: Record<string, unknown>): Promise<Resultado> {
  // Campo trampa: las personas no lo ven, los robots lo completan.
  if (datos.sitio) return { ok: false, error: 'No pudimos guardar el turno.' }
  const r = reservaZ.safeParse(datos)
  if (!r.success) return { ok: false, campos: erroresPorCampo(r.error) }
  if (!permitido(`reserva:${await ipCliente()}`, 8, 60 * 60_000)) {
    return { ok: false, error: 'Hiciste muchas reservas seguidas. Probá más tarde o escribinos por WhatsApp.' }
  }
  const d = r.data
  try {
    const t = await crearTurno({
      servicioId: d.servicioId, obraSocialId: d.obraSocialId, fecha: d.fecha, hora: d.hora, telefono: d.telefono,
      paciente: { nombre: d.nombre, dni: d.dni, email: d.email, nroCredencial: d.nroCredencial },
      nota: d.nota, origen: 'web', avisar: true,
    })
    return { ok: true, token: t.token }
  } catch (e) {
    return comoResultado(e)
  }
}

// Las dos acciones siguientes se autorizan con el token secreto del enlace del turno.

export async function cancelarDesdeWeb(token: string): Promise<Resultado> {
  const t = await turnoPorToken(String(token))
  if (!t) return { ok: false, error: 'No encontramos ese turno.' }
  try {
    await cancelarTurno(t.id, 'paciente')
    revalidatePath(`/turno/${token}`)
    return { ok: true, token }
  } catch (e) {
    return comoResultado(e)
  }
}

export async function cambiarDesdeWeb(token: string, fecha: string, hora: string): Promise<Resultado> {
  const t = await turnoPorToken(String(token))
  if (!t) return { ok: false, error: 'No encontramos ese turno.' }
  if (!fechaZ.safeParse(fecha).success || !horaZ.safeParse(hora).success) return { ok: false, error: 'Elegí un día y un horario.' }
  try {
    await reprogramarTurno(t.id, fecha, hora, 'paciente', true)
    revalidatePath(`/turno/${token}`)
    return { ok: true, token }
  } catch (e) {
    return comoResultado(e)
  }
}
