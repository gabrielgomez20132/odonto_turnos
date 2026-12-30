'use client'

import { X } from 'lucide-react'
import { useState, useTransition } from 'react'
import { agregarBloqueo, cargarFeriados, quitarBloqueo } from '@/app/admin/acciones'
import type { Estado } from '@/app/admin/tipos-estado'
import { Campo } from '@/componentes/reserva'
import { fechaCorta, fechaLarga, mayuscula } from '@/lib/fechas'
import type { Bloqueo, Consultorio } from '@/lib/tipos'
import { Mensaje } from './piezas'
import { useForm } from './use-form'

export function Bloqueos({ bloqueos, hoy, consultorios }: { bloqueos: Bloqueo[]; hoy: string; consultorios: Consultorio[] }) {
  const { form, campo, error, estado, guardando } = useForm(agregarBloqueo)
  const [aviso, setAviso] = useState<Estado>(null)
  const [haciendo, hacer] = useTransition()
  return (
    <section className="rounded-2xl bg-white p-5 sm:p-7">
      <h2 className="text-xl font-semibold">Vacaciones, feriados y ausencias</h2>
      <form {...form} className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4">
        <Campo id="fecha_desde" etiqueta="Desde" error={error('fecha_desde')}><input type="date" min={hoy} {...campo('fecha_desde', '')} /></Campo>
        <Campo id="fecha_hasta" etiqueta="Hasta" opcional error={error('fecha_hasta')}><input type="date" min={hoy} {...campo('fecha_hasta', '')} /></Campo>
        <Campo id="hora_desde" etiqueta="De las" opcional error={error('hora_desde')}><input type="time" step={300} {...campo('hora_desde', '')} /></Campo>
        <Campo id="hora_hasta" etiqueta="A las" opcional error={error('hora_hasta')}><input type="time" step={300} {...campo('hora_hasta', '')} /></Campo>
        {consultorios.length > 1 && <div className="col-span-2"><Campo id="consultorio_id" etiqueta="Dónde"><select {...campo('consultorio_id', '')}><option value="">En todos los consultorios</option>{consultorios.map((c) => <option key={c.id} value={c.id}>Solo en {c.nombre}</option>)}</select></Campo></div>}
        <div className="col-span-2"><Campo id="motivo" etiqueta="Motivo" ayuda="Solo lo ves vos. Sin horas, se bloquea el día completo." opcional><input {...campo('motivo', '')} placeholder="Congreso, vacaciones…" /></Campo></div>
        <div className="col-span-2 space-y-3"><Mensaje e={estado} /><button className="boton boton-azul" disabled={guardando}>Bloquear</button></div>
      </form>
      <div className="mb-1 mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-linea pt-5">
        <h3 className="text-lg font-semibold">Próximos</h3>
        <button type="button" className="boton-texto font-medium" disabled={haciendo} onClick={() => hacer(async () => setAviso(await cargarFeriados()))}>Cargar feriados nacionales</button>
      </div>
      <Mensaje e={aviso} />
      {!bloqueos.length && <p className="text-tinta-2">No hay días bloqueados.</p>}
      <ul className="max-h-[28rem] overflow-y-auto">
        {bloqueos.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-3 border-b border-linea py-2.5 last:border-0">
            <span><span className="font-semibold">{b.fecha_desde === b.fecha_hasta ? mayuscula(fechaLarga(b.fecha_desde)) : `${mayuscula(fechaCorta(b.fecha_desde))} al ${fechaCorta(b.fecha_hasta)}`}{b.hora_desde && `, ${b.hora_desde} a ${b.hora_hasta}`}</span>
              <span className="block text-sm text-tinta-2">{[b.motivo, consultorios.length > 1 && b.consultorio_id && `solo en ${consultorios.find((c) => c.id === b.consultorio_id)?.nombre}`].filter(Boolean).join(', ')}</span></span>
            <button type="button" disabled={haciendo} className="grid size-10 shrink-0 place-items-center rounded-full text-tinta-2 hover:bg-rojo-claro hover:text-rojo" aria-label={`Desbloquear ${fechaLarga(b.fecha_desde)}`} onClick={() => hacer(async () => { const r = await quitarBloqueo(b.id); setAviso(r?.error ? r : null) })}><X className="size-5" /></button>
          </li>
        ))}
      </ul>
    </section>
  )
}
