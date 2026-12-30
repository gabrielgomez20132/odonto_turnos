'use client'

import { startTransition, useActionState, useEffect, useState } from 'react'
import { buscarPacientes, nuevoTurno } from '@/app/admin/acciones'
import { Campo } from '@/componentes/reserva'
import { SelectorHorario } from '@/componentes/selector-horario'
import type { DiaDisponible } from '@/lib/disponibilidad'
import { duracion } from '@/lib/fechas'
import { mostrarTelefono } from '@/lib/telefono'
import type { Consultorio, ObraSocial, Paciente, Servicio } from '@/lib/tipos'
import { Mensaje } from './piezas'

type P = Pick<Paciente, 'id' | 'nombre' | 'dni' | 'telefono' | 'obra_social_id'>

export function FormTurno({ consultorios, consultorio, servicios, obras, paciente, fecha, hora }: { consultorios: Consultorio[]; consultorio?: number; servicios: Servicio[]; obras: ObraSocial[]; paciente: P | null; fecha: string; hora: string }) {
  const [e, accion, guardando] = useActionState(nuevoTurno, null)
  const [elegido, setElegido] = useState<P | null>(paciente)
  const [d, setD] = useState({ nombre: '', dni: '', telefono: '', nota: '', consultorioId: String(consultorios.find((c) => c.id === consultorio)?.id ?? consultorios[0]?.id ?? ''), servicioId: String(servicios[0]?.id ?? ''), obraSocialId: String(paciente?.obra_social_id ?? obras[0]?.id ?? '') })
  const [cuando, setCuando] = useState<{ fecha?: string; hora?: string }>({ fecha, hora })
  const [avisar, setAvisar] = useState(true)
  const [halladosDe, setHallados] = useState<{ q: string; r: P[] }>({ q: '', r: [] })
  const [dias, setDias] = useState<DiaDisponible[] | null>(null)
  const hallados = halladosDe.q === d.nombre && !elegido ? halladosDe.r : []

  useEffect(() => {
    if (elegido || d.nombre.trim().length < 2) return
    const q = d.nombre
    const i = setTimeout(async () => setHallados({ q, r: await buscarPacientes(q) }), 250)
    return () => clearTimeout(i)
  }, [d.nombre, elegido])

  const campo = (n: keyof typeof d) => ({
    name: n, id: n, value: d[n], 'aria-invalid': !!e?.campos?.[n],
    onChange: (x: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setD({ ...d, [n]: x.target.value }),
  })
  const verLibres = async () => setDias((await (await fetch(`/api/disponibilidad?servicio=${d.servicioId}&consultorio=${d.consultorioId}`)).json()).dias ?? [])

  return (
    // onSubmit en vez de action: así React no vacía el formulario cuando hay un error.
    <form onSubmit={(x) => { x.preventDefault(); const f = new FormData(x.currentTarget); startTransition(() => accion(f)) }}
      className="max-w-3xl space-y-8 rounded-2xl bg-white p-5 sm:p-8" noValidate>
      <fieldset>
        <legend className="mb-4 font-titulo text-xl font-semibold">Paciente</legend>
        {elegido ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-azul-claro px-4 py-3">
            <input type="hidden" name="pacienteId" value={elegido.id} />
            <p className="mr-auto"><strong className="text-lg">{elegido.nombre}</strong><span className="block text-sm">{[elegido.dni && `DNI ${elegido.dni}`, elegido.telefono && mostrarTelefono(elegido.telefono)].filter(Boolean).join(', ') || 'Sin DNI ni teléfono'}</span></p>
            <button type="button" className="boton-texto font-medium" onClick={() => setElegido(null)}>Elegir otro</button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="nombre" etiqueta="Nombre y apellido" ayuda="Si ya vino antes, escribí parte del nombre o el DNI y elegilo." error={e?.campos?.nombre} ancho>
              <input className="campo" autoComplete="off" autoFocus {...campo('nombre')} />
              {hallados.length > 0 && (
                <ul className="mt-1.5 overflow-hidden rounded-xl border border-linea">
                  {hallados.map((p) => (
                    <li key={p.id}><button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-azul-claro"
                      onClick={() => { setElegido(p); if (p.obra_social_id && obras.some((o) => o.id === p.obra_social_id)) setD({ ...d, obraSocialId: String(p.obra_social_id) }) }}>
                      <span className="font-semibold">{p.nombre}</span><span className="text-sm text-tinta-2">{p.dni && `DNI ${p.dni}`}</span></button></li>
                  ))}
                </ul>
              )}
            </Campo>
            <Campo id="dni" etiqueta="DNI" opcional error={e?.campos?.dni}><input className="campo" inputMode="numeric" {...campo('dni')} /></Campo>
            <Campo id="telefono" etiqueta="Celular" opcional error={e?.campos?.telefono}><input className="campo" type="tel" placeholder="383 412 3456" {...campo('telefono')} /></Campo>
          </div>
        )}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-4 font-titulo text-xl font-semibold">Turno</legend>
        {consultorios.length > 1
          ? <Campo id="consultorioId" etiqueta="Consultorio" ancho><select className="campo" {...campo('consultorioId')} onInput={() => setDias(null)}>{consultorios.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Campo>
          : <input type="hidden" name="consultorioId" value={d.consultorioId} />}
        <Campo id="servicioId" etiqueta="Tratamiento"><select className="campo" {...campo('servicioId')} onInput={() => setDias(null)}>{servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre} ({duracion(s.duracion_min)})</option>)}</select></Campo>
        <Campo id="obraSocialId" etiqueta="Obra social"><select className="campo" {...campo('obraSocialId')}>{obras.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}</select></Campo>
        <Campo id="fecha" etiqueta="Fecha" error={e?.campos?.fecha}><input id="fecha" name="fecha" type="date" className="campo" value={cuando.fecha ?? ''} onChange={(x) => setCuando({ ...cuando, fecha: x.target.value })} /></Campo>
        <Campo id="hora" etiqueta="Hora" ayuda="Podés dar un sobreturno fuera de tu horario." error={e?.campos?.hora}><input id="hora" name="hora" type="time" step={300} className="campo" value={cuando.hora ?? ''} onChange={(x) => setCuando({ ...cuando, hora: x.target.value })} /></Campo>
        <div className="sm:col-span-2">
          {dias ? <SelectorHorario dias={dias} valor={cuando} alElegir={setCuando} /> : <button type="button" className="boton boton-borde" onClick={verLibres}>Ver horarios libres</button>}
        </div>
        <Campo id="nota" etiqueta="Nota" opcional ancho><textarea className="campo min-h-20" {...campo('nota')} /></Campo>
      </fieldset>

      <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="avisar" className="size-5 accent-azul" checked={avisar} onChange={(x) => setAvisar(x.target.checked)} /> Mandarle la confirmación por WhatsApp</label>
      <Mensaje e={e} />
      <button className="boton boton-azul px-8 text-lg" disabled={guardando}>{guardando ? 'Guardando…' : 'Dar turno'}</button>
    </form>
  )
}
