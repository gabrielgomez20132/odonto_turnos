import { configuracion, consultorios, servicios } from '@/lib/catalogo'
import { disponibilidad } from '@/lib/disponibilidad'
import { aMinutos, hoy, sumarDias } from '@/lib/fechas'
import { inquilinoActual } from '@/lib/inquilino'
import { turnoPorToken } from '@/lib/turnos'

// Horarios para la web. ?servicio=ID&consultorio=ID para un turno nuevo, ?turno=TOKEN para cambiar uno existente.
export async function GET(req: Request) {
  const i = await inquilinoActual()
  if (i?.estado !== 'activo') return Response.json({ error: 'No encontramos ese consultorio.' }, { status: 404 })
  const od = i.id
  const p = new URL(req.url).searchParams
  let consultorioId = Number(p.get('consultorio'))
  let duracion: number | undefined
  let excluirId: number | undefined
  if (p.has('turno')) {
    const t = await turnoPorToken(od, p.get('turno')!)
    if (t) { duracion = aMinutos(t.hora_fin) - aMinutos(t.hora_inicio); excluirId = t.id; consultorioId = t.consultorio_id }
  } else {
    if (!(await consultorios(od, true)).some((c) => c.id === consultorioId)) return Response.json({ error: 'No encontramos ese consultorio.' }, { status: 404 })
    duracion = (await servicios(od, true)).find((s) => s.id === Number(p.get('servicio')))?.duracion_min
  }
  if (!duracion) return Response.json({ error: 'No encontramos ese tratamiento.' }, { status: 404 })
  const { anticipacion_max_dias } = await configuracion(od)
  const dias = await disponibilidad(od, consultorioId, duracion, hoy(), sumarDias(hoy(), anticipacion_max_dias), { excluirId })
  return Response.json({ dias }, { headers: { 'Cache-Control': 'no-store' } })
}
