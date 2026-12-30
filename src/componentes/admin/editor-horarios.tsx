'use client'

import { Plus, X } from 'lucide-react'
import { useState, useTransition } from 'react'
import { guardarHorarios } from '@/app/admin/acciones'
import type { Estado } from '@/app/admin/tipos-estado'
import { DIAS, mayuscula } from '@/lib/fechas'
import type { Horario } from '@/lib/tipos'
import { Mensaje } from './piezas'

type F = { clave: number; dia_semana: number; desde: string; hasta: string }
let sig = 1

export function EditorHorarios({ consultorioId, inicial }: { consultorioId: number; inicial: Horario[] }) {
  const [fs, setFs] = useState<F[]>(() => inicial.map(({ id, dia_semana, desde, hasta }) => ({ clave: -id, dia_semana, desde, hasta })))
  const [e, setE] = useState<Estado>(null)
  const [cambios, setCambios] = useState(false)
  const [guardando, guardar] = useTransition()
  const poner = (x: F[]) => { setFs(x); setCambios(true); setE(null) }
  const agregar = (d: number) => {
    const suyas = fs.filter((f) => f.dia_semana === d)
    poner([...fs, { clave: sig++, dia_semana: d, ...(suyas.length ? { desde: '17:00', hasta: '21:00' } : { desde: '09:00', hasta: '13:00' }) }])
  }
  const copiarLunes = () => {
    const lunes = fs.filter((f) => f.dia_semana === 1)
    poner([...fs.filter((f) => ![2, 3, 4, 5].includes(f.dia_semana)), ...[2, 3, 4, 5].flatMap((d) => lunes.map((l) => ({ ...l, clave: sig++, dia_semana: d })))])
  }
  return (
    <section className="rounded-2xl bg-white p-5 sm:p-7">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Días de atención</h2>
        {fs.some((f) => f.dia_semana === 1) && <button type="button" className="boton-texto font-medium" onClick={copiarLunes}>Copiar el lunes a toda la semana</button>}
      </div>
      <ul>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const suyas = fs.filter((f) => f.dia_semana === d)
          return (
            <li key={d} className="grid grid-cols-[1fr_2.75rem] items-start gap-x-2 border-b border-linea py-3 last:border-0 sm:grid-cols-[5.5rem_minmax(0,1fr)_2.75rem]">
              <span className={`pt-2.5 font-semibold ${suyas.length ? '' : 'text-tinta-2'}`}>{mayuscula(DIAS[d])}</span>
              <div className="order-last col-span-2 min-w-0 space-y-2 sm:order-none sm:col-span-1">
                {!suyas.length && <p className="text-tinta-2 sm:pt-2.5">No atiende</p>}
                {suyas.map((f) => (
                  <div key={f.clave} className="flex items-center gap-1.5">
                    <input type="time" step={300} aria-label={`${DIAS[d]}, desde`} className="campo min-w-0 px-2 sm:px-3" value={f.desde} onChange={(x) => poner(fs.map((y) => (y.clave === f.clave ? { ...y, desde: x.target.value } : y)))} />
                    <span>a</span>
                    <input type="time" step={300} aria-label={`${DIAS[d]}, hasta`} className="campo min-w-0 px-2 sm:px-3" value={f.hasta} onChange={(x) => poner(fs.map((y) => (y.clave === f.clave ? { ...y, hasta: x.target.value } : y)))} />
                    <button type="button" className="grid size-10 shrink-0 place-items-center rounded-full text-tinta-2 hover:bg-rojo-claro hover:text-rojo" aria-label={`Quitar ${f.desde} a ${f.hasta} del ${DIAS[d]}`} onClick={() => poner(fs.filter((y) => y.clave !== f.clave))}><X className="size-5" /></button>
                  </div>
                ))}
              </div>
              <button type="button" className="grid size-11 place-items-center rounded-full text-azul hover:bg-azul-claro" aria-label={`Agregar horario el ${DIAS[d]}`} onClick={() => agregar(d)}><Plus /></button>
            </li>
          )
        })}
      </ul>
      <div className="mt-4 space-y-3">
        <Mensaje e={e} />
        <button type="button" className="boton boton-azul" disabled={!cambios || guardando} onClick={() => guardar(async () => {
          const r = await guardarHorarios(consultorioId, fs.map(({ dia_semana, desde, hasta }) => ({ dia_semana, desde, hasta })))
          setE(r); if (r?.ok) setCambios(false)
        })}>Guardar horarios</button>
        <p className="text-sm text-tinta-2">Los turnos ya dados no se mueven aunque cambies el horario.</p>
      </div>
    </section>
  )
}
