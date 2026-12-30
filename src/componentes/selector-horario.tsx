'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { DiaDisponible } from '@/lib/disponibilidad'
import { fechaLarga, lunesDe, mayuscula, MESES, sumarDias } from '@/lib/fechas'

type Valor = { fecha?: string; hora?: string }

const SEMANAS = 5

/** Cinco semanas corridas desde hoy (a fin de mes un calendario mensual queda casi vacío) + horarios del día. Lo usan la reserva, el cambio de turno y el backoffice. */
export function SelectorHorario({ dias, valor, alElegir }: { dias: DiaDisponible[]; valor: Valor; alElegir: (v: Valor) => void }) {
  const libres = new Map(dias.map((d) => [d.fecha, d.franjas.filter((f) => f.libre).map((f) => f.hora)]))
  const conLugar = dias.filter((d) => libres.get(d.fecha)!.length).map((d) => d.fecha)
  const inicio = dias[0] ? lunesDe(dias[0].fecha) : ''
  const paginas = dias.length ? Math.ceil((dias.length + 6) / (SEMANAS * 7)) : 0
  const paginaDe = (f?: string) => (f && inicio ? Math.max(0, Array.from({ length: paginas }, (_, i) => sumarDias(inicio, i * SEMANAS * 7)).findLastIndex((x) => x <= f)) : 0)
  const [pag, setPag] = useState(() => paginaDe(valor.fecha ?? conLugar[0]))

  if (!conLugar.length) return <p className="rounded-xl bg-fondo p-5">No quedan horarios libres para este tratamiento en las próximas semanas. Escribinos y te avisamos si se libera uno.</p>

  const desde = sumarDias(inicio, pag * SEMANAS * 7)
  const celdas = Array.from({ length: SEMANAS * 7 }, (_, i) => sumarDias(desde, i))
  const mesDe = (f: string) => MESES[Number(f.slice(5, 7)) - 1]
  const [m1, m2] = [mesDe(celdas[0]), mesDe(celdas.at(-1)!)]
  const fecha = valor.fecha && libres.get(valor.fecha)?.length ? valor.fecha : undefined
  const horas = fecha ? libres.get(fecha)! : []
  const grupos = [['Mañana', horas.filter((h) => h < '13:00')], ['Tarde', horas.filter((h) => h >= '13:00')]] as const

  return (
    <div className="grid gap-x-10 gap-y-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <button type="button" className="grid size-11 place-items-center rounded-full hover:bg-azul-claro disabled:opacity-25" disabled={pag <= 0} onClick={() => setPag(pag - 1)} aria-label="Semanas anteriores"><ChevronLeft /></button>
          <p className="font-titulo text-lg font-semibold" aria-live="polite">{m1 === m2 ? mayuscula(m1) : `${mayuscula(m1)} y ${m2}`}</p>
          <button type="button" className="grid size-11 place-items-center rounded-full hover:bg-azul-claro disabled:opacity-25" disabled={pag >= paginas - 1} onClick={() => setPag(pag + 1)} aria-label="Semanas siguientes"><ChevronRight /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'].map((d) => <span key={d} className="pb-1 text-sm text-tinta-2" aria-hidden>{d}</span>)}
          {celdas.map((f) => {
            const dia = Number(f.slice(8))
            const hay = !!libres.get(f)?.length
            return (
              <button key={f} type="button" disabled={!hay} aria-pressed={f === fecha} aria-label={`${fechaLarga(f)}${hay ? '' : ', sin lugar'}`}
                onClick={() => alElegir({ fecha: f })}
                className="aspect-square max-h-12 min-h-10 w-full rounded-diente font-semibold tabular-nums transition-colors enabled:bg-azul-claro enabled:hover:bg-azul enabled:hover:text-white disabled:font-normal disabled:text-tinta-2/45 aria-pressed:!bg-azul aria-pressed:!text-white">
                {dia}{dia === 1 && <span className="block text-xs font-normal leading-none">{mesDe(f).slice(0, 3)}</span>}
              </button>
            )
          })}
        </div>
      </div>
      <div>
        {!fecha && <p className="text-tinta-2 md:pt-14">Elegí un día de los marcados para ver los horarios.</p>}
        {fecha && (
          <>
            <p className="flex min-h-11 items-center font-titulo text-lg font-semibold">{mayuscula(fechaLarga(fecha))}</p>
            {grupos.filter(([, hs]) => hs.length).map(([nombre, hs]) => (
              <div key={nombre} className="mt-3">
                <p className="mb-2 text-sm text-tinta-2">{nombre}</p>
                <div className="grid grid-cols-4 gap-2">
                  {hs.map((h) => (
                    <button key={h} type="button" aria-pressed={h === valor.hora} onClick={() => alElegir({ fecha, hora: h })}
                      className="min-h-12 rounded-diente border-2 border-linea bg-white font-semibold tabular-nums transition-colors hover:border-azul aria-pressed:border-azul aria-pressed:bg-azul aria-pressed:text-white">
                      {h.replace(/^0/, '')}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  )
}
