'use client'

import { Plus } from 'lucide-react'
import { useEffect, useState, useTransition } from 'react'
import { activar, borrar, guardarObra, guardarServicio } from '@/app/admin/acciones'
import type { Estado } from '@/app/admin/tipos-estado'
import { Campo } from '@/componentes/reserva'
import { duracion } from '@/lib/fechas'
import type { ObraSocial, Servicio } from '@/lib/tipos'
import { Mensaje } from './piezas'
import { useForm } from './use-form'

type Props = { tipo: 'obras'; items: ObraSocial[] } | { tipo: 'servicios'; items: Servicio[] }

/** Lista con interruptor y edición en el lugar. La usan obras sociales y tratamientos. */
export function ListaEditable(props: Props) {
  const esObra = props.tipo === 'obras'
  const tabla = esObra ? 'obras_sociales' : 'servicios'
  const [abierto, setAbierto] = useState<number | 'nuevo' | null>(null)
  const [aviso, setAviso] = useState<Estado>(null)
  const [haciendo, hacer] = useTransition()
  const correr = (fn: () => Promise<Estado>) => hacer(async () => { const e = await fn(); setAviso(e?.error ? e : null) })
  const cerrar = () => setAbierto(null)
  const editor = (x?: ObraSocial | Servicio) => (esObra
    ? <EditorObra o={x as ObraSocial | undefined} cerrar={cerrar} />
    : <EditorServicio s={x as Servicio | undefined} cerrar={cerrar} />)

  return (
    <div className="max-w-3xl space-y-3">
      {abierto === 'nuevo'
        ? <div className="rounded-2xl bg-white p-5">{editor()}</div>
        : <button type="button" className="boton boton-azul" onClick={() => setAbierto('nuevo')}><Plus className="size-5" aria-hidden /> {esObra ? 'Agregar obra social' : 'Agregar tratamiento'}</button>}
      <Mensaje e={aviso} />
      <ul className="overflow-hidden rounded-2xl bg-white">
        {props.items.map((x) => {
          const activo = 'activa' in x ? x.activa : x.activo
          const detalle = 'activa' in x ? x.indicaciones : `${duracion(x.duracion_min)}. ${x.descripcion}`
          const precio = 'precio' in x && x.precio ? `$ ${x.precio.toLocaleString('es-AR')}` : null
          return (
            <li key={x.id} className="border-b border-linea px-5 py-4 last:border-0">
              <div className="flex items-center gap-4">
                <button type="button" role="switch" aria-checked={activo} aria-label={`${x.nombre}: ${activo ? 'activa' : 'inactiva'}`} disabled={haciendo}
                  onClick={() => correr(() => activar(tabla, x.id, !activo))}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${activo ? 'bg-azul' : 'bg-tinta-2/40'}`}>
                  <span className={`absolute left-1 top-1 size-5 rounded-full bg-white transition-transform ${activo ? 'translate-x-5' : ''}`} />
                </button>
                <div className={`mr-auto min-w-0 ${activo ? '' : 'text-tinta-2'}`}><p className="text-lg font-semibold leading-snug">{x.nombre}</p><p className="text-sm text-tinta-2">{precio && <><span className="precio-chico">{precio}</span>, </>}{detalle}</p></div>
                <button type="button" className="boton-texto shrink-0 font-medium" aria-expanded={abierto === x.id} onClick={() => setAbierto(abierto === x.id ? null : x.id)}>{abierto === x.id ? 'Cerrar' : 'Editar'}</button>
              </div>
              {abierto === x.id && (
                <div className="mt-4 border-t border-linea pt-4">
                  {editor(x)}
                  <button type="button" className="mt-3 min-h-10 font-medium text-rojo underline-offset-4 hover:underline" disabled={haciendo} onClick={() => correr(() => borrar(tabla, x.id))}>Borrar {x.nombre}</button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function useCerrarAlGuardar(e: Estado, cerrar: () => void) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (e?.ok) cerrar() }, [e])
}
const Botones = ({ guardando, estado, cerrar }: { guardando: boolean; estado: Estado; cerrar: () => void }) => (
  <div className="space-y-3 sm:col-span-2"><Mensaje e={estado} /><div className="flex gap-2"><button className="boton boton-azul" disabled={guardando}>Guardar</button><button type="button" className="boton boton-borde" onClick={cerrar}>Volver</button></div></div>
)

function EditorObra({ o, cerrar }: { o?: ObraSocial; cerrar: () => void }) {
  const { form, campo, error, estado, guardando } = useForm(guardarObra)
  useCerrarAlGuardar(estado, cerrar)
  return (
    <form {...form} className="grid gap-4">
      <input type="hidden" name="id" value={o?.id ?? ''} />
      <Campo id="nombre" etiqueta="Nombre" error={error('nombre')}><input {...campo('nombre', o?.nombre)} autoFocus /></Campo>
      <Campo id="indicaciones" etiqueta="Qué tiene que traer o saber el paciente" ayuda="Se muestra en la web, al reservar y en los mensajes. Por ejemplo: orden autorizada, coseguro, planes que no cubren." error={error('indicaciones')}><textarea {...campo('indicaciones', o?.indicaciones)} className="campo min-h-20" /></Campo>
      <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="pide_credencial" className="size-5 accent-azul" defaultChecked={o?.pide_credencial ?? true} /> Pedir el número de credencial al sacar turno</label>
      <Botones guardando={guardando} estado={estado} cerrar={cerrar} />
    </form>
  )
}

function EditorServicio({ s, cerrar }: { s?: Servicio; cerrar: () => void }) {
  const { form, campo, error, estado, guardando } = useForm(guardarServicio)
  useCerrarAlGuardar(estado, cerrar)
  return (
    <form {...form} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={s?.id ?? ''} />
      <Campo id="nombre" etiqueta="Nombre" error={error('nombre')} ancho><input {...campo('nombre', s?.nombre)} autoFocus /></Campo>
      <Campo id="descripcion" etiqueta="Descripción corta" opcional ancho><input {...campo('descripcion', s?.descripcion)} /></Campo>
      <Campo id="duracion_min" etiqueta="Cuánto dura (minutos)" ayuda="Es el lugar que ocupa en la agenda." error={error('duracion_min')}><input type="number" step={5} {...campo('duracion_min', s?.duracion_min ?? 30)} /></Campo>
      <Campo id="precio" etiqueta="Precio particular" ayuda="Si lo dejás vacío, no se muestra." opcional error={error('precio')}><input inputMode="numeric" {...campo('precio', s?.precio)} /></Campo>
      <Botones guardando={guardando} estado={estado} cerrar={cerrar} />
    </form>
  )
}
