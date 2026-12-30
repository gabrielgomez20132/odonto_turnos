'use client'

import { Plus } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState, useTransition } from 'react'
import { activarSede, guardarSede } from '@/app/admin/acciones'
import type { Estado } from '@/app/admin/tipos-estado'
import { Campo } from '@/componentes/reserva'
import type { Consultorio } from '@/lib/tipos'
import { Mensaje } from './piezas'
import { useForm } from './use-form'

export function ListaConsultorios({ items, max }: { items: Consultorio[]; max: number }) {
  const [abierto, setAbierto] = useState<number | 'nuevo' | null>(null)
  const [aviso, setAviso] = useState<Estado>(null)
  const [haciendo, hacer] = useTransition()
  const lleno = items.filter((c) => c.activo).length >= max
  const listo = (e: Estado) => { setAviso(e); setAbierto(null) }
  return (
    <div className="max-w-3xl space-y-3">
      <Mensaje e={aviso} />
      {abierto === 'nuevo' ? <div className="rounded-2xl bg-white p-5"><Editor listo={listo} cerrar={() => setAbierto(null)} /></div>
        : lleno ? <p className="rounded-xl bg-azul-claro px-4 py-3">Ya usás todos los consultorios de tu plan. Para sumar otro, pedíselo al administrador.</p>
        : <button type="button" className="boton boton-azul" onClick={() => { setAbierto('nuevo'); setAviso(null) }}><Plus className="size-5" aria-hidden /> Agregar consultorio</button>}
      <ul className="space-y-3">
        {items.map((c) => (
          <li key={c.id} className="rounded-2xl bg-white px-5 py-5 sm:px-6">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <div className={`mr-auto ${c.activo ? '' : 'text-tinta-2'}`}>
                <p className="text-xl font-semibold">{c.nombre}{!c.activo && <span className="ml-2 rounded-md bg-linea px-2 py-0.5 text-sm font-medium text-tinta-2">Desactivado</span>}</p>
                <p className="text-tinta-2">{[c.direccion, c.localidad].filter(Boolean).join(', ') || 'Sin dirección cargada'}</p>
              </div>
              {c.activo && <Link href={`/admin/horarios?consultorio=${c.id}`} className="boton-texto grid place-items-center font-medium">Horarios</Link>}
              <button type="button" className="boton-texto font-medium" aria-expanded={abierto === c.id} onClick={() => setAbierto(abierto === c.id ? null : c.id)}>{abierto === c.id ? 'Cerrar' : 'Editar'}</button>
            </div>
            {abierto === c.id && (
              <div className="mt-4 border-t border-linea pt-5">
                <Editor c={c} listo={listo} cerrar={() => setAbierto(null)} />
                <button type="button" disabled={haciendo} className={`mt-3 min-h-10 font-medium underline-offset-4 hover:underline ${c.activo ? 'text-rojo' : 'text-azul'}`}
                  onClick={() => hacer(async () => setAviso(await activarSede(c.id, !c.activo)))}>{c.activo ? 'Desactivar este consultorio' : 'Volver a activarlo'}</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Editor({ c, listo, cerrar }: { c?: Consultorio; listo: (e: Estado) => void; cerrar: () => void }) {
  const { form, campo, error, estado, guardando } = useForm(guardarSede)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (estado?.ok) listo(estado) }, [estado])
  return (
    <form {...form} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={c?.id ?? ''} />
      <Campo id="nombre" etiqueta="Nombre" ayuda="Para distinguirlo, por ejemplo Centro o Valle Viejo." error={error('nombre')} ancho><input {...campo('nombre', c?.nombre)} autoFocus /></Campo>
      <Campo id="direccion" etiqueta="Dirección" error={error('direccion')}><input {...campo('direccion', c?.direccion)} placeholder="Calle y número, piso" /></Campo>
      <Campo id="localidad" etiqueta="Localidad" error={error('localidad')}><input {...campo('localidad', c?.localidad)} /></Campo>
      <Campo id="mapa_url" etiqueta="Enlace de Google Maps" ayuda="En Google Maps: Compartir, Copiar enlace. Si no lo ponés, buscamos por la dirección." opcional error={error('mapa_url')} ancho><input type="url" {...campo('mapa_url', c?.mapa_url)} /></Campo>
      <div className="space-y-3 sm:col-span-2"><Mensaje e={estado?.ok ? null : estado} /><div className="flex gap-2"><button className="boton boton-azul" disabled={guardando}>Guardar</button><button type="button" className="boton boton-borde" onClick={cerrar}>Volver</button></div></div>
    </form>
  )
}
