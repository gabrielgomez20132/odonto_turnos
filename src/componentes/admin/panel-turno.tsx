'use client'

import { X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { accionTurno, guardarNotaTurno, moverTurno } from '@/app/admin/acciones'
import type { Estado } from '@/app/admin/tipos-estado'
import { IconoWhatsApp } from '@/componentes/marca'
import { faltanMinutos, fechaLarga, mayuscula } from '@/lib/fechas'
import { enlaceWhatsApp, mostrarTelefono } from '@/lib/telefono'
import type { Turno } from '@/lib/tipos'
import { Insignia, Mensaje, ORIGEN } from './piezas'

export function PanelTurno({ t, cerrar, whatsapp, varios }: { t: Turno; cerrar: string; whatsapp: boolean; varios: boolean }) {
  const router = useRouter()
  const ref = useRef<HTMLDialogElement>(null)
  const [estado, setEstado] = useState<Estado>(null)
  const [modo, setModo] = useState<'ver' | 'mover' | 'cancelar'>('ver')
  const [avisar, setAvisar] = useState(!!t.telefono)
  const [cuando, setCuando] = useState({ fecha: t.fecha, hora: t.hora_inicio })
  const [nota, setNota] = useState(t.nota_interna ?? '')
  const [haciendo, hacer] = useTransition()
  useEffect(() => { ref.current?.showModal() }, [])

  const salir = () => router.push(cerrar, { scroll: false })
  const correr = (fn: () => Promise<Estado>, luego?: () => void) => hacer(async () => {
    const e = await fn()
    setEstado(e)
    if (e?.ok) { setModo('ver'); luego?.() }
  })
  const activo = t.estado === 'pendiente' || t.estado === 'confirmado'
  const empezo = faltanMinutos(t.fecha, t.hora_inicio) <= 0

  const casillaAviso = t.telefono && (
    <label className="flex min-h-11 items-center gap-2.5">
      <input type="checkbox" className="size-5 accent-azul" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} />
      <span>Avisarle por WhatsApp{!whatsapp && <span className="block text-sm text-tinta-2">Está desconectado: sale si lo vinculás en las próximas 12 h.</span>}</span>
    </label>
  )

  return (
    <dialog ref={ref} onClose={salir} onClick={(e) => { if (e.target === ref.current) ref.current?.close() }} aria-label={`Turno de ${t.paciente}`}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-md overflow-y-auto bg-white p-0 text-tinta">
      <div className="space-y-6 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Insignia t={t} />
            <h2 className="mt-2 text-3xl font-semibold">{t.paciente}</h2>
            <p className="mt-1 text-lg">{mayuscula(fechaLarga(t.fecha))}, {t.hora_inicio} a {t.hora_fin}</p>
          </div>
          <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-fondo" onClick={() => ref.current?.close()} aria-label="Cerrar"><X /></button>
        </div>

        <Mensaje e={estado} />

        {modo === 'ver' && (activo || t.estado === 'cancelado' || empezo) && (
          <div className="flex flex-wrap gap-2">
            {t.estado === 'pendiente' && <button type="button" className="boton boton-azul" disabled={haciendo} onClick={() => correr(() => accionTurno(t.id, 'confirmado', avisar))}>Confirmar{avisar && t.telefono ? ' y avisar' : ''}</button>}
            {empezo && t.estado !== 'atendido' && t.estado !== 'cancelado' && <button type="button" className="boton boton-azul" disabled={haciendo} onClick={() => correr(() => accionTurno(t.id, 'atendido', false))}>Vino, atendido</button>}
            {empezo && t.estado !== 'ausente' && t.estado !== 'cancelado' && <button type="button" className="boton boton-borde" disabled={haciendo} onClick={() => correr(() => accionTurno(t.id, 'ausente', false))}>No vino</button>}
            {activo && <button type="button" className="boton boton-borde" onClick={() => { setModo('mover'); setEstado(null) }}>Cambiar horario</button>}
            {activo && <button type="button" className="boton text-rojo hover:bg-rojo-claro" onClick={() => { setModo('cancelar'); setEstado(null) }}>Cancelar</button>}
            {t.estado === 'cancelado' && !empezo && <button type="button" className="boton boton-borde" disabled={haciendo} onClick={() => correr(() => accionTurno(t.id, 'confirmado', false))}>Reactivar turno</button>}
          </div>
        )}
        {modo === 'mover' && (
          <div className="space-y-4 rounded-2xl bg-fondo p-4">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="etiqueta" htmlFor="m-fecha">Fecha</label><input id="m-fecha" type="date" className="campo" value={cuando.fecha} onChange={(e) => setCuando({ ...cuando, fecha: e.target.value })} /></div>
              <div><label className="etiqueta" htmlFor="m-hora">Hora</label><input id="m-hora" type="time" step={300} className="campo" value={cuando.hora} onChange={(e) => setCuando({ ...cuando, hora: e.target.value })} /></div>
            </div>
            {casillaAviso}
            <div className="flex gap-2">
              <button type="button" className="boton boton-azul" disabled={haciendo} onClick={() => correr(() => moverTurno(t.id, cuando.fecha, cuando.hora, avisar), () => router.push(`/admin?fecha=${cuando.fecha}&turno=${t.id}`, { scroll: false }))}>Guardar horario</button>
              <button type="button" className="boton boton-borde" onClick={() => setModo('ver')}>Volver</button>
            </div>
          </div>
        )}
        {modo === 'cancelar' && (
          <div className="space-y-3 rounded-2xl bg-rojo-claro p-4">
            <p className="font-semibold">¿Cancelar este turno? El horario queda libre.</p>
            {casillaAviso}
            <div className="flex gap-2">
              <button type="button" className="boton boton-rojo" disabled={haciendo} onClick={() => correr(() => accionTurno(t.id, 'cancelado', avisar))}>Cancelar turno</button>
              <button type="button" className="boton boton-borde" onClick={() => setModo('ver')}>Mantenerlo</button>
            </div>
          </div>
        )}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-linea pt-5">
          <Dato t="Tratamiento">{t.servicio}</Dato>
          <Dato t="Obra social">{t.obra_social}</Dato>
          {varios && <Dato t="Consultorio">{t.consultorio}</Dato>}
          <Dato t="DNI">{t.dni ?? 'Sin cargar'}</Dato>
          <Dato t="Credencial">{t.nro_credencial ?? 'Sin cargar'}</Dato>
          <Dato t="Sacado">{mayuscula(ORIGEN[t.origen])}</Dato>
          {t.estado === 'cancelado' && <Dato t="Canceló">{t.cancelado_por === 'paciente' ? 'El paciente' : 'El consultorio'}</Dato>}
        </dl>
        {t.nota && <div><p className="text-sm text-tinta-2">Lo que escribió el paciente</p><p className="mt-1 whitespace-pre-line rounded-xl bg-encia-clara px-4 py-3">{t.nota}</p></div>}

        <div>
          <label className="etiqueta" htmlFor="nota-interna">Nota privada</label>
          <textarea id="nota-interna" className="campo min-h-24" value={nota} onChange={(e) => setNota(e.target.value)} />
          {nota !== (t.nota_interna ?? '') && <button type="button" className="boton boton-borde boton-chico mt-2" disabled={haciendo} onClick={() => correr(() => guardarNotaTurno(t.id, nota))}>Guardar nota</button>}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-linea pt-5">
          <Link href={`/admin/pacientes/${t.paciente_id}`} className="boton boton-borde">Ver ficha</Link>
          {t.telefono && <a href={enlaceWhatsApp(t.telefono)} target="_blank" rel="noreferrer" className="boton boton-borde"><IconoWhatsApp /> {mostrarTelefono(t.telefono)}</a>}
        </div>
      </div>
    </dialog>
  )
}
const Dato = ({ t, children }: { t: string; children: React.ReactNode }) => <div><dt className="text-sm text-tinta-2">{t}</dt><dd className="font-semibold leading-snug">{children}</dd></div>
