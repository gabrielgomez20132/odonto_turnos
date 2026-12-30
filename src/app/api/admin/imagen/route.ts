import { consultar, ejecutar } from '@/lib/db'
import { usuarioActual } from '@/lib/sesion'
import { webBorrador, webPublicada } from '@/lib/web'
import { imagenesDe } from '@/lib/web-modelo'

const MAX_BYTES = 3 * 1024 * 1024
const MAX_FOTOS = 80

/** El tipo se decide por el contenido, no por lo que dice el navegador. SVG no se acepta porque puede traer código. */
function tipoDe(b: Buffer): string | null {
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  return null
}

export async function POST(req: Request) {
  const u = await usuarioActual()
  if (!u) return Response.json({ error: 'Se cerró tu sesión. Volvé a ingresar.' }, { status: 401 })
  const origen = req.headers.get('origin')
  if (!origen || new URL(origen).host !== req.headers.get('host')) return Response.json({ error: 'Pedido no permitido.' }, { status: 403 })
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES) return Response.json({ error: 'La foto es demasiado pesada.' }, { status: 413 })
  const datos = Buffer.from(await req.arrayBuffer())
  if (datos.length > MAX_BYTES) return Response.json({ error: 'La foto es demasiado pesada.' }, { status: 413 })
  const tipo = tipoDe(datos)
  if (!tipo) return Response.json({ error: 'Ese archivo no es una foto. Usá JPG, PNG o WebP.' }, { status: 415 })

  const od = u.odontologo_id
  const guardadas = await consultar<{ id: number }>('SELECT id FROM imagenes WHERE odontologo_id = ? ORDER BY id', [od])
  if (guardadas.length >= MAX_FOTOS) {
    // Se reemplaza la más vieja que no esté en uso, ni publicada ni en borrador.
    const enUso = new Set([...imagenesDe(await webPublicada(od)), ...imagenesDe((await webBorrador(od)).web)])
    const libre = guardadas.find((x) => !enUso.has(x.id))
    if (!libre) return Response.json({ error: `Llegaste al máximo de ${MAX_FOTOS} fotos.` }, { status: 409 })
    await ejecutar('DELETE FROM imagenes WHERE odontologo_id = ? AND id = ?', [od, libre.id])
  }
  const r = await ejecutar('INSERT INTO imagenes (odontologo_id, tipo, datos, creado_en) VALUES (?, ?, ?, UTC_TIMESTAMP())', [od, tipo, datos])
  return Response.json({ id: r.insertId })
}
