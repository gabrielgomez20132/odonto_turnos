'use client'

import { X } from 'lucide-react'
import { useState, useTransition } from 'react'
import { borrarPago, cambiarSuspension, editarOdontologo, nuevoEnlace, registrarPago, type EstadoAlta } from '@/app/plataforma/acciones'
import type { Estado } from '@/app/admin/tipos-estado'
import { Mensaje } from '@/componentes/admin/piezas'
import { useForm } from '@/componentes/admin/use-form'
import { Campo } from '@/componentes/reserva'
import { MESES } from '@/lib/fechas'
import type { ResumenOdontologo } from '@/lib/plataforma'
import { EnlaceAcceso } from './enlace-acceso'

const pesos = (n: number) => `$ ${n.toLocaleString('es-AR')}`
const mesDe = (p: string) => `${MESES[Number(p.slice(5)) - 1]} de ${p.slice(0, 4)}`

export function DetalleOdontologo({ o, pagos, dominio, mes }: { o: ResumenOdontologo; pagos: { id: number; periodo: string; importe: number }[]; dominio: string; mes: string }) {
  const datos = useForm(editarOdontologo.bind(null, o.id))
  const pago = useForm(registrarPago.bind(null, o.id))
  const [enlace, setEnlace] = useState<EstadoAlta>(null)
  const [aviso, setAviso] = useState<Estado>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [haciendo, hacer] = useTransition()
  const suspendido = o.estado === 'suspendido'
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <form {...datos.form} className="grid gap-x-4 gap-y-5 rounded-2xl bg-white p-5 sm:grid-cols-2 sm:p-7">
        <h2 className="text-xl font-semibold sm:col-span-2">Plan y datos</h2>
        <Campo id="max_consultorios" etiqueta="Consultorios incluidos" ayuda={`Hoy usa ${o.consultorios}.`} error={datos.error('max_consultorios')}><input type="number" min={1} {...datos.campo('max_consultorios', o.max_consultorios)} /></Campo>
        <Campo id="precio_mensual" etiqueta="Precio por mes" error={datos.error('precio_mensual')}><input inputMode="numeric" {...datos.campo('precio_mensual', o.precio_mensual)} /></Campo>
        <Campo id="nombre" etiqueta="Nombre" error={datos.error('nombre')}><input {...datos.campo('nombre', o.nombre)} /></Campo>
        <Campo id="email" etiqueta="Correo para ingresar" error={datos.error('email')}><input type="email" {...datos.campo('email', o.email)} /></Campo>
        <Campo id="slug" etiqueta="Dirección" ayuda={`Termina en .${dominio}. Si la cambiás, los enlaces que ya compartió dejan de andar.`} error={datos.error('slug')} ancho><input {...datos.campo('slug', o.slug)} /></Campo>
        <Campo id="notas" etiqueta="Notas tuyas" ayuda="Él no las ve." opcional ancho><textarea {...datos.campo('notas', o.notas)} className="campo min-h-24" /></Campo>
        <div className="space-y-4 sm:col-span-2"><Mensaje e={datos.estado} /><button className="boton boton-azul" disabled={datos.guardando}>Guardar</button></div>
      </form>

      <div className="space-y-6">
        <section className="rounded-2xl bg-white p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Pagos</h2>
          <form key={o.precio_mensual} {...pago.form} className="mt-4 grid grid-cols-2 gap-3">
            <Campo id="periodo" etiqueta="Mes" error={pago.error('periodo')}><input type="month" {...pago.campo('periodo', mes)} /></Campo>
            <Campo id="importe" etiqueta="Importe" error={pago.error('importe')}><input inputMode="numeric" {...pago.campo('importe', o.precio_mensual)} /></Campo>
            <div className="col-span-2 space-y-3"><Mensaje e={pago.estado} /><button className="boton boton-borde" disabled={pago.guardando}>Registrar pago</button></div>
          </form>
          <ul className="mt-4">
            {pagos.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 border-t border-linea py-2">
                <span className="first-letter:uppercase">{mesDe(p.periodo)}</span>
                <span className="flex items-center gap-1 font-semibold tabular-nums">{pesos(p.importe)}
                  <button type="button" className="grid size-9 place-items-center rounded-full text-tinta-2 hover:bg-rojo-claro hover:text-rojo" aria-label={`Borrar el pago de ${mesDe(p.periodo)}`} disabled={haciendo}
                    onClick={() => { if (confirm(`¿Borrar el pago de ${mesDe(p.periodo)}?`)) hacer(async () => setAviso(await borrarPago(p.id))) }}><X className="size-4" /></button></span>
              </li>
            ))}
          </ul>
          {!pagos.length && <p className="text-tinta-2">Todavía no registraste pagos.</p>}
        </section>

        <section className="space-y-4 rounded-2xl bg-white p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Acceso</h2>
          {enlace?.enlace ? <EnlaceAcceso enlace={enlace.enlace} nombre={enlace.nombre!} telefono={enlace.telefono} /> : (
            <>
              <p className="text-tinta-2">Si perdió el enlace o se olvidó la contraseña, generá uno nuevo para que elija otra.</p>
              <button type="button" className="boton boton-borde" disabled={haciendo || suspendido} onClick={() => hacer(async () => setEnlace(await nuevoEnlace(o.id)))}>Generar enlace de acceso</button>
            </>
          )}
          <div className="space-y-3 border-t border-linea pt-4">
            <Mensaje e={aviso} />
            {suspendido ? <button type="button" className="boton boton-azul" disabled={haciendo} onClick={() => hacer(async () => setAviso(await cambiarSuspension(o.id, false)))}>Reactivar</button>
              : confirmando ? (
                <div className="space-y-3 rounded-xl bg-rojo-claro p-4">
                  <p>Su página, su backoffice y su bot dejan de funcionar hasta que lo reactives. No se borra nada.</p>
                  <div className="flex gap-2"><button type="button" className="boton boton-rojo" disabled={haciendo} onClick={() => hacer(async () => { setAviso(await cambiarSuspension(o.id, true)); setConfirmando(false) })}>Suspender</button><button type="button" className="boton boton-borde" onClick={() => setConfirmando(false)}>Volver</button></div>
                </div>
              ) : <button type="button" className="min-h-10 font-medium text-rojo underline-offset-4 hover:underline" onClick={() => setConfirmando(true)}>Suspender esta cuenta</button>}
          </div>
        </section>
      </div>
    </div>
  )
}
