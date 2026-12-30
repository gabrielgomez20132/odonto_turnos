'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import type { DiaDisponible, Franja } from '@/lib/disponibilidad'
import { fechaLarga, mayuscula } from '@/lib/fechas'

// La agenda del día dibujada como una boca: arriba la mañana, abajo la tarde.
// Cada diente es un horario; los ocupados son los que faltan.

const CX = 320, RX = 252, RY = 222
const MAX = 14

type Pieza = { x: number; y: number; giro: number; ancho: number; alto: number; tipo: 'molar' | 'premolar' | 'incisivo' }

/** Reparte n piezas a la misma distancia sobre media elipse. */
function arco(n: number, arriba: boolean): Pieza[] {
  const cy = arriba ? 278 : 342
  const [ini, fin] = [0.03 * Math.PI, 0.97 * Math.PI]
  const punto = (a: number) => [CX - RX * Math.cos(a), cy + (arriba ? -1 : 1) * RY * Math.sin(a)] as const
  const N = 400
  const largos = [0]
  for (let i = 1; i <= N; i++) {
    const [p, q] = [punto(ini + ((fin - ini) * (i - 1)) / N), punto(ini + ((fin - ini) * i) / N)]
    largos.push(largos[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]))
  }
  const paso = largos[N] / n
  return Array.from({ length: n }, (_, k) => {
    const i = largos.findIndex((l) => l >= paso * (k + 0.5))
    const a = ini + ((fin - ini) * i) / N
    const [x, y] = punto(a)
    const tangente = Math.atan2((arriba ? -1 : 1) * RY * Math.cos(a), RX * Math.sin(a))
    const lejos = Math.abs(k + 0.5 - n / 2) / (n / 2)
    const tipo = lejos > 0.62 ? 'molar' : lejos > 0.36 ? 'premolar' : 'incisivo'
    const alto = tipo === 'molar' ? 82 : tipo === 'premolar' ? 74 : 64
    return { x: r1(x), y: r1(y), giro: r1((tangente * 180) / Math.PI), ancho: r1(Math.min(paso - 7, 86)), alto, tipo }
  })
}
const r1 = (n: number) => Math.round(n * 10) / 10

/** Contorno visto desde arriba: los molares tienen cuatro cúspides; los de adelante son más lisos y angostos. */
function contorno({ ancho: w, alto: h, tipo }: Pieza, arriba: boolean) {
  const muesca = { molar: 0.075, premolar: 0.055, incisivo: 0 }[tipo]
  const n = { molar: 4.2, premolar: 3.1, incisivo: 2.9 }[tipo]
  const pts: string[] = []
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * 2 * Math.PI
    const [c, s] = [Math.cos(a), Math.sin(a)]
    let r = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n)
    // Muescas en el medio de los lados: en los premolares, solo a los costados.
    r *= 1 - muesca * (Math.exp(-(c * c) / 0.09) * (tipo === 'molar' ? 1 : 0) + Math.exp(-(s * s) / 0.09))
    const afuera = arriba ? -s : s // el lado de afuera es apenas más ancho que el de la lengua
    pts.push(`${r1((w / 2) * r * c * (1 + 0.07 * afuera))} ${r1((h / 2) * r * s)}`)
  }
  return `M ${pts.join(' L ')} Z`
}

function Arcada({ franjas, arriba, elegida, elegir }: { franjas: Franja[]; arriba: boolean; elegida: string | null; elegir: (h: string) => void }) {
  const piezas = useMemo(() => arco(franjas.length, arriba), [franjas.length, arriba])
  // El borde de arriba se lee de izquierda a derecha y el de abajo también.
  return franjas.map((f, i) => {
    const p = piezas[i]
    return (
      <g key={f.hora} transform={`translate(${p.x} ${p.y})`}>
        <g
          className="diente" data-libre={f.libre} data-elegido={elegida === f.hora}
          role="button" tabIndex={f.libre ? 0 : -1} aria-disabled={!f.libre} aria-pressed={elegida === f.hora}
          aria-label={`${f.hora}, ${f.libre ? 'libre' : 'ocupado'}`}
          onClick={() => f.libre && elegir(f.hora)}
          onKeyDown={(e) => { if (f.libre && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); elegir(f.hora) } }}
        >
          <g transform={`rotate(${p.giro})${f.libre ? '' : ' scale(0.8)'}`}>
            <path className="esmalte" d={contorno(p, arriba)} />
          </g>
          <text textAnchor="middle" dominantBaseline="central" fontSize={(p.ancho < 62 ? 16.5 : 20) - (f.libre ? 0 : 2)}>{f.hora.replace(/^0/, '')}</text>
        </g>
      </g>
    )
  })
}

/** Con más de un consultorio, primero se elige cuál y la boca muestra su agenda. */
export function Boca({ lugares, varios }: { lugares: { id: number; nombre: string; dias: DiaDisponible[] }[]; varios: boolean }) {
  const [k, setK] = useState(0)
  const l = lugares[k]
  return (
    <div>
      {varios && (
        <div className="relative z-10 mx-auto flex w-fit max-w-full flex-wrap justify-center gap-1 rounded-2xl bg-white/50 p-1" role="group" aria-label="Consultorio">
          {lugares.map((x, i) => (
            <button key={x.id} type="button" aria-pressed={i === k} onClick={() => setK(i)} className="min-h-10 rounded-xl px-4 font-medium transition-colors hover:bg-white/70 aria-pressed:bg-white">{x.nombre}</button>
          ))}
        </div>
      )}
      <Agenda key={l.id} dias={l.dias} consultorio={varios ? l.id : undefined} />
    </div>
  )
}

function Agenda({ dias, consultorio }: { dias: DiaDisponible[]; consultorio?: number }) {
  // Se abre en el primer día con un tercio de los horarios libres o más; los anteriores quedan a un toque.
  const [i, setI] = useState(() => Math.max(0, dias.slice(0, 5).findIndex((d) => d.franjas.filter((f) => f.libre).length * 3 >= d.franjas.length)))
  const [hora, setHora] = useState<string | null>(null)
  const dia = dias[i]
  const manana = dia.franjas.filter((f) => f.hora < '13:00').slice(0, MAX)
  const tarde = dia.franjas.filter((f) => f.hora >= '13:00').slice(0, MAX)
  const libres = dia.franjas.filter((f) => f.libre).length
  const mover = (d: number) => { setI(i + d); setHora(null) }

  return (
    <div className="relative mx-auto w-full max-w-[600px]">
      <svg viewBox="0 0 640 620" className="block w-full" role="group" aria-label={`Horarios del ${fechaLarga(dia.fecha)}`}>
        <Arcada franjas={manana} arriba elegida={hora} elegir={setHora} />
        <Arcada franjas={tarde} arriba={false} elegida={hora} elegir={setHora} />
        {!manana.length && <text x={CX} y={110} textAnchor="middle" fontSize={24} fill="var(--color-tinta)">A la mañana no atiende</text>}
        {!tarde.length && <text x={CX} y={520} textAnchor="middle" fontSize={24} fill="var(--color-tinta)">A la tarde no atiende</text>}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="pointer-events-auto w-[52%] text-center" aria-live="polite">
          <div className="flex items-center justify-between gap-1">
            <button type="button" onClick={() => mover(-1)} disabled={i === 0} aria-label="Día anterior" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/60 disabled:opacity-25"><ChevronLeft /></button>
            <p className="font-titulo text-lg font-semibold leading-tight text-balance sm:text-2xl">{mayuscula(fechaLarga(dia.fecha))}</p>
            <button type="button" onClick={() => mover(1)} disabled={i === dias.length - 1} aria-label="Día siguiente" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/60 disabled:opacity-25"><ChevronRight /></button>
          </div>
          <div className="mt-2 grid min-h-12 place-items-center sm:mt-3">
            {hora
              ? <Link href={`/turnos?fecha=${dia.fecha}&hora=${hora}${consultorio ? `&consultorio=${consultorio}` : ''}`} className="boton boton-azul px-4 sm:px-6 sm:text-lg">Reservar {hora.replace(/^0/, '')}</Link>
              : <p className="text-sm leading-snug sm:text-base">{libres === 1 ? 'Queda 1 horario libre' : `${libres} horarios libres`}</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
