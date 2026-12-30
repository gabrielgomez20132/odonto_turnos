import { configuracion, servicios } from '@/lib/catalogo'
import { disponibilidad } from '@/lib/disponibilidad'
import { aMinutos, hoy, sumarDias } from '@/lib/fechas'
import { turnoPorToken } from '@/lib/turnos'

// Horarios para la web. ?servicio=ID para un turno nuevo, ?turno=TOKEN para cambiar uno existente.
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams
  let duracion: number | undefined
  let excluirId: number | undefined
  if (p.has('turno')) {
    const t = await turnoPorToken(p.get('turno')!)
    if (t) { duracion = aMinutos(t.hora_fin) - aMinutos(t.hora_inicio); excluirId = t.id }
  } else {
    duracion = (await servicios(true)).find((s) => s.id === Number(p.get('servicio')))?.duracion_min
  }
  if (!duracion) return Response.json({ error: 'No encontramos ese tratamiento.' }, { status: 404 })
  const { anticipacion_max_dias } = await configuracion()
  const dias = await disponibilidad(duracion, hoy(), sumarDias(hoy(), anticipacion_max_dias), { excluirId })
  return Response.json({ dias }, { headers: { 'Cache-Control': 'no-store' } })
}
