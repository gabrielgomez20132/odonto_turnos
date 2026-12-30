'use client'

import { ArrowLeft, ArrowRight, ImagePlus, X } from 'lucide-react'
import { useId, useState } from 'react'

/** Achica la foto en el navegador antes de subirla: una de 8 MB del celular queda en unos 300 KB. */
async function achicar(f: File, max: number): Promise<Blob> {
  const img = await createImageBitmap(f, { imageOrientation: 'from-image' })
  const k = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  img.close()
  // Safari no genera WebP y devuelve PNG, que en una foto pesa mucho: en ese caso, JPG (salvo el logo, que puede ser transparente).
  const webp = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.84))
  if (webp?.type === 'image/webp' || max <= 500) return webp!
  return (await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.84)))!
}

async function subir(f: File, max: number): Promise<number> {
  let b: Blob
  try { b = await achicar(f, max) } catch { throw new Error('No pudimos leer esa foto. Probá con un JPG o PNG.') }
  const r = await fetch('/api/admin/imagen', { method: 'POST', body: b, headers: { 'Content-Type': 'application/octet-stream' } })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? 'No se pudo subir la foto. Probá de nuevo.')
  return d.id
}

function useSubida(max: number, alSubir: (id: number) => void) {
  const [estado, setEstado] = useState<{ subiendo: boolean; error?: string }>({ subiendo: false })
  const elegir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setEstado({ subiendo: true })
    try { alSubir(await subir(f, max)); setEstado({ subiendo: false }) } catch (x) { setEstado({ subiendo: false, error: (x as Error).message }) }
  }
  return { ...estado, elegir }
}

export function SubirFoto({ etiqueta, ayuda, valor, max, alCambiar }: { etiqueta: string; ayuda?: string; valor: number | null; max: number; alCambiar: (id: number | null) => void }) {
  const id = useId()
  const { subiendo, error, elegir } = useSubida(max, alCambiar)
  return (
    <div>
      <p className="etiqueta">{etiqueta}</p>
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {valor && <img src={`/api/imagen/${valor}`} alt="" className="size-20 rounded-xl bg-fondo object-contain" />}
        <div className="flex flex-wrap gap-2">
          <label htmlFor={id} className={`boton boton-borde boton-chico cursor-pointer focus-within:outline-3 focus-within:outline-azul ${subiendo ? 'opacity-50' : ''}`}>
            <ImagePlus className="size-4" aria-hidden /> {subiendo ? 'Subiendo…' : valor ? 'Cambiar' : 'Subir foto'}
            <input id={id} type="file" accept="image/*" className="sr-only" disabled={subiendo} onChange={elegir} />
          </label>
          {valor && <button type="button" className="boton boton-chico text-rojo hover:bg-rojo-claro" onClick={() => alCambiar(null)}>Quitar</button>}
        </div>
      </div>
      {error ? <p role="alert" className="mt-1.5 text-sm font-medium text-rojo">{error}</p> : ayuda && <p className="mt-1.5 text-sm text-tinta-2">{ayuda}</p>}
    </div>
  )
}

export function ListaFotos({ valor, max, alCambiar }: { valor: number[]; max: number; alCambiar: (x: number[]) => void }) {
  const id = useId()
  const { subiendo, error, elegir } = useSubida(1600, (n) => alCambiar([...valor, n]))
  const mover = (i: number, d: number) => { const v = [...valor]; [v[i], v[i + d]] = [v[i + d], v[i]]; alCambiar(v) }
  const boton = 'grid size-7 place-items-center rounded-md bg-white/90 text-tinta hover:bg-white disabled:opacity-40 [&>svg]:size-4'
  return (
    <div>
      <ul className="grid grid-cols-3 gap-2">
        {valor.map((f, i) => (
          <li key={f} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/imagen/${f}`} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-lg object-cover" />
            <div className="absolute inset-x-1 bottom-1 flex justify-between">
              <button type="button" className={boton} aria-label={`Mover la foto ${i + 1} antes`} disabled={i === 0} onClick={() => mover(i, -1)}><ArrowLeft /></button>
              <button type="button" className={boton} aria-label={`Quitar la foto ${i + 1}`} onClick={() => alCambiar(valor.filter((x) => x !== f))}><X /></button>
              <button type="button" className={boton} aria-label={`Mover la foto ${i + 1} después`} disabled={i === valor.length - 1} onClick={() => mover(i, 1)}><ArrowRight /></button>
            </div>
          </li>
        ))}
      </ul>
      {valor.length < max && (
        <label htmlFor={id} className={`boton boton-borde boton-chico mt-3 cursor-pointer focus-within:outline-3 focus-within:outline-azul ${subiendo ? 'opacity-50' : ''}`}>
          <ImagePlus className="size-4" aria-hidden /> {subiendo ? 'Subiendo…' : 'Agregar foto'}
          <input id={id} type="file" accept="image/*" className="sr-only" disabled={subiendo} onChange={elegir} />
        </label>
      )}
      {error && <p role="alert" className="mt-1.5 text-sm font-medium text-rojo">{error}</p>}
    </div>
  )
}
