'use client'

import Link from 'next/link'
import { startTransition, useActionState, useState } from 'react'
import { crearOdontologo } from '@/app/plataforma/acciones'
import { Mensaje } from '@/componentes/admin/piezas'
import { Campo } from '@/componentes/reserva'
import { sugerirSlug } from '@/lib/dominios'
import { EnlaceAcceso } from './enlace-acceso'

export function FormAlta({ base, adicional, dominio }: { base: number; adicional: number; dominio: string }) {
  const [e, enviar, guardando] = useActionState(crearOdontologo, null)
  const [nombre, setNombre] = useState('')
  const [slug, setSlug] = useState<string | null>(null)
  const [n, setN] = useState('1')
  const [precio, setPrecio] = useState<string | null>(null)
  const sugerido = base + adicional * Math.max(0, (Number(n) || 1) - 1)
  const err = (k: string) => e?.campos?.[k]
  const inv = (k: string) => ({ id: k, name: k, className: 'campo', 'aria-invalid': !!err(k) })

  if (e?.enlace) {
    return (
      <div className="max-w-2xl space-y-5 rounded-2xl bg-white p-5 sm:p-8">
        <h2 className="text-2xl font-semibold">{e.nombre} ya tiene su sistema</h2>
        <EnlaceAcceso enlace={e.enlace} nombre={e.nombre!} telefono={e.telefono} />
        <div className="flex flex-wrap gap-2 border-t border-linea pt-5"><Link href={`/admin/odontologos/${e.id}`} className="boton boton-borde">Ver su cuenta</Link><Link href="/admin" className="boton boton-borde">Volver a la lista</Link></div>
      </div>
    )
  }
  return (
    <form noValidate onSubmit={(x) => { x.preventDefault(); const f = new FormData(x.currentTarget); startTransition(() => enviar(f)) }} className="grid max-w-3xl gap-x-4 gap-y-5 rounded-2xl bg-white p-5 sm:grid-cols-2 sm:p-8">
      <Campo id="nombre" etiqueta="Nombre, como lo ven los pacientes" error={err('nombre')} ancho><input {...inv('nombre')} value={nombre} onChange={(x) => setNombre(x.target.value)} placeholder="Dra. Ana Pérez" autoFocus /></Campo>
      <Campo id="slug" etiqueta="Dirección de su página" error={err('slug')} ayuda="Con guiones, no guion bajo: el guion bajo no funciona en una dirección web." ancho>
        <div className="flex items-stretch">
          <input {...inv('slug')} className="campo rounded-r-none" value={slug ?? sugerirSlug(nombre)} onChange={(x) => setSlug(x.target.value.toLowerCase())} />
          <span className="flex max-w-[62%] shrink-0 items-center rounded-r-xl border border-l-0 border-linea bg-fondo px-3 text-sm text-tinta-2 sm:text-base"><span className="truncate">.{dominio}</span></span>
        </div>
      </Campo>
      <Campo id="email" etiqueta="Correo para ingresar" error={err('email')}><input {...inv('email')} type="email" /></Campo>
      <Campo id="telefono" etiqueta="WhatsApp" opcional error={err('telefono')}><input {...inv('telefono')} type="tel" placeholder="383 412 3456" /></Campo>
      <Campo id="localidad" etiqueta="Localidad" opcional ancho><input {...inv('localidad')} /></Campo>
      <Campo id="max_consultorios" etiqueta="Consultorios incluidos" ayuda="Cuántos puede cargar. Los agrega él desde su backoffice." error={err('max_consultorios')}><input {...inv('max_consultorios')} type="number" min={1} value={n} onChange={(x) => setN(x.target.value)} /></Campo>
      <Campo id="precio_mensual" etiqueta="Precio por mes" ayuda={base || adicional ? `Sugerido según tus precios: $ ${sugerido.toLocaleString('es-AR')}.` : 'Cargá tus precios en Ajustes y se calcula solo.'} error={err('precio_mensual')}><input {...inv('precio_mensual')} inputMode="numeric" value={precio ?? String(sugerido)} onChange={(x) => setPrecio(x.target.value)} /></Campo>
      <div className="space-y-4 sm:col-span-2"><Mensaje e={e} /><button className="boton boton-azul px-8 text-lg" disabled={guardando}>{guardando ? 'Creando…' : 'Dar de alta'}</button></div>
    </form>
  )
}
