import { consultarUno } from '@/lib/db'
import { inquilinoActual } from '@/lib/inquilino'

export async function GET(_: Request, { params }: RouteContext<'/api/imagen/[id]'>) {
  const i = await inquilinoActual()
  const id = Number((await params).id)
  const f = i && Number.isInteger(id) ? await consultarUno<{ tipo: string; datos: Buffer }>('SELECT tipo, datos FROM imagenes WHERE id = ? AND odontologo_id = ?', [id, i.id]) : null
  if (!f) return new Response('No encontramos esa imagen.', { status: 404 })
  // Cada foto tiene un id propio y no cambia: el navegador puede guardarla para siempre.
  return new Response(new Uint8Array(f.datos), { headers: { 'Content-Type': f.tipo, 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'" } })
}
