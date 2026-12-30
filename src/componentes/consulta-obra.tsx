'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { ObraSocial } from '@/lib/tipos'

export function ConsultaObra({ obras, titulo }: { obras: ObraSocial[]; titulo: string }) {
  const [id, setId] = useState(obras[0]?.id)
  const o = obras.find((x) => x.id === id)
  return (
    <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[1.35fr_1fr]">
      <div>
        <h2 className="text-4xl font-semibold sm:text-5xl">{titulo}</h2>
        <ul className="mt-8 flex flex-wrap gap-2.5">
          {obras.map((x) => (
            <li key={x.id}>
              <button type="button" aria-pressed={x.id === id} onClick={() => setId(x.id)}
                className="min-h-14 rounded-diente border-2 border-linea px-5 font-titulo text-xl font-semibold transition-colors hover:border-azul aria-pressed:border-azul aria-pressed:bg-azul aria-pressed:text-white sm:text-2xl">
                {x.nombre}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {o && (
        <div className="self-end border-l-4 border-encia pl-6" aria-live="polite">
          <p className="font-titulo text-2xl font-semibold">{o.pide_credencial ? `Sí, atendemos por ${o.nombre}.` : 'Podés venir sin obra social.'}</p>
          {o.indicaciones && <p className="mt-2 text-lg text-tinta-2">{o.indicaciones}</p>}
          <Link href={`/turnos?obra=${o.id}`} className="boton boton-azul mt-5">
            {o.pide_credencial ? `Sacar turno con ${o.nombre.replace(/ \(.*/, '')}` : 'Sacar turno particular'}
          </Link>
        </div>
      )}
    </div>
  )
}
