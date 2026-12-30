'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { cambiarDesdeWeb, cancelarDesdeWeb } from '@/app/(publica)/acciones'
import type { DiaDisponible } from '@/lib/disponibilidad'
import { fechaLarga } from '@/lib/fechas'
import { SelectorHorario } from './selector-horario'

export function AccionesTurno({ token }: { token: string }) {
  const router = useRouter()
  const [cambiando, setCambiando] = useState(false)
  const [dias, setDias] = useState<DiaDisponible[] | null>(null)
  const [v, setV] = useState<{ fecha?: string; hora?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState(false)
  const [ocupado, hacer] = useTransition()
  const dialogo = useRef<HTMLDialogElement>(null)

  const cargar = async () => {
    try {
      const r = await fetch(`/api/disponibilidad?turno=${token}`)
      if (!r.ok) throw new Error()
      setDias((await r.json()).dias)
    } catch { setError('No pudimos cargar los horarios. Cerrá y probá de nuevo.') }
  }
  const abrir = () => { setCambiando(true); setListo(false); setError(null); setV({}); setDias(null); cargar() }
  const cambiar = () => hacer(async () => {
    setError(null)
    const r = await cambiarDesdeWeb(token, v.fecha!, v.hora!)
    if (r.ok) { setCambiando(false); setListo(true); router.replace(`/turno/${token}`); scrollTo({ top: 0 }) }
    else { setError(r.error ?? null); setV({ fecha: v.fecha }); cargar() }
  })
  const cancelar = () => hacer(async () => {
    const r = await cancelarDesdeWeb(token)
    dialogo.current?.close()
    if (!r.ok) setError(r.error ?? null)
  })

  return (
    <div className="mt-5">
      {listo && <p role="status" className="mb-4 rounded-xl bg-verde-claro px-4 py-3 text-verde">Cambiamos tu turno. Arriba está el nuevo horario.</p>}
      {error && <p role="alert" className="mb-4 rounded-xl bg-rojo-claro px-4 py-3 text-rojo">{error}</p>}
      {!cambiando ? (
        <div className="flex flex-wrap gap-2.5">
          <button type="button" className="boton boton-borde" onClick={abrir}>Cambiar día u horario</button>
          <button type="button" className="boton hover:bg-white/50" onClick={() => dialogo.current?.showModal()}>Cancelar el turno</button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white p-5 sm:p-8">
          <h2 className="mb-5 text-2xl font-semibold">Elegí el nuevo horario</h2>
          {dias ? <SelectorHorario dias={dias} valor={v} alElegir={setV} /> : <p className="py-12 text-center text-tinta-2">Buscando horarios libres…</p>}
          <div className="mt-7 flex flex-wrap gap-2.5">
            <button type="button" className="boton boton-azul" disabled={!v.hora || ocupado} onClick={cambiar}>
              {ocupado ? 'Cambiando…' : v.hora ? `Cambiar al ${fechaLarga(v.fecha!)}, ${v.hora}` : 'Cambiar turno'}
            </button>
            <button type="button" className="boton boton-borde" onClick={() => setCambiando(false)}>Dejarlo como está</button>
          </div>
        </div>
      )}
      <dialog ref={dialogo} className="m-auto w-[min(92vw,26rem)] rounded-2xl p-6 text-tinta">
        <h2 className="text-2xl font-semibold">¿Cancelar el turno?</h2>
        <p className="mt-2 text-tinta-2">El horario queda libre para otra persona. Si querés otro día, también podés cambiarlo.</p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <button type="button" className="boton boton-rojo" onClick={cancelar} disabled={ocupado}>{ocupado ? 'Cancelando…' : 'Cancelar el turno'}</button>
          <button type="button" className="boton boton-borde" onClick={() => dialogo.current?.close()}>Mantenerlo</button>
        </div>
      </dialog>
    </div>
  )
}
