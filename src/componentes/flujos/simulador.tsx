'use client'

import { RotateCcw, SendHorizontal } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ACLARACION, type Grafo } from '@/lib/flujo-modelo'
import { Formato } from './formato'

export type Probar = (grafo: unknown, texto: string | null, estado: unknown, situacion: string) => Promise<{ respuestas: string[]; estado: unknown; nodo: string | null; error?: string }>

/** Charla de prueba con lo que hay en el lienzo, aunque no esté publicado. */
export function Simulador({ grafo, probar, alMover }: { grafo: Grafo; probar: Probar; alMover: (nodo: string | null) => void }) {
  const [chat, setChat] = useState<{ yo?: boolean; texto: string }[]>([])
  const [situacion, setSituacion] = useState('new')
  const [texto, setTexto] = useState('')
  const [esperando, setEsperando] = useState(false)
  const estado = useRef<unknown>(null)
  const vuelta = useRef(0)
  const fin = useRef<HTMLDivElement>(null)
  const ultimo = useRef(grafo)
  ultimo.current = grafo
  const llamar = useRef(probar)
  llamar.current = probar

  const mandar = useCallback(async (t: string | null, quien: string) => {
    const v = ++vuelta.current
    setEsperando(true)
    const r = await llamar.current(ultimo.current, t, t === null ? null : estado.current, quien).catch(() => ({ respuestas: [], estado: null, nodo: null, error: 'No se pudo probar. Revisá tu conexión.' }))
    if (v !== vuelta.current) return // se reinició mientras contestaba
    estado.current = r.estado
    alMover(r.nodo)
    const nuevos = r.error ? [{ texto: ACLARACION + r.error }] : r.respuestas.length ? r.respuestas.map((x) => ({ texto: x })) : [{ texto: `${ACLARACION}El bot no contesta a esto.` }]
    setChat((c) => [...c, ...nuevos])
    setEsperando(false)
  }, [alMover])
  const reiniciar = useCallback((quien: string) => { setChat([]); mandar(null, quien) }, [mandar])

  useEffect(() => { reiniciar('new'); return () => { vuelta.current++; alMover(null) } }, [reiniciar, alMover])
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }) }, [chat, esperando])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-linea p-3">
        <select className="campo min-h-9 py-1.5 text-sm" aria-label="Quién escribe" value={situacion} onChange={(e) => { setSituacion(e.target.value); reiniciar(e.target.value) }}>
          <option value="new">Escribe alguien nuevo</option><option value="known">Escribe un paciente</option><option value="open">Escribe alguien con turno</option>
        </select>
        <button type="button" className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-fondo" aria-label="Empezar de nuevo" title="Empezar de nuevo" onClick={() => reiniciar(situacion)}><RotateCcw className="size-4" /></button>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-fondo p-3 text-[15px] leading-snug" role="log" aria-label="Charla de prueba">
        {chat.map((m, i) => (m.texto.startsWith(ACLARACION)
          ? <p key={i} className="whitespace-pre-line rounded-lg bg-ambar-claro px-3 py-2 text-sm text-ambar">{m.texto.slice(1)}</p>
          : <p key={i} className={`w-fit max-w-[88%] whitespace-pre-line rounded-2xl px-3 py-2 [overflow-wrap:anywhere] ${m.yo ? 'ml-auto rounded-br-md bg-azul text-white' : 'rounded-bl-md bg-white'}`}>{m.yo ? m.texto : <Formato texto={m.texto} />}</p>))}
        {esperando && <p className="text-sm text-tinta-2">Escribiendo…</p>}
        <div ref={fin} />
      </div>
      <form className="flex gap-2 border-t border-linea p-3" onSubmit={(e) => {
        e.preventDefault()
        const t = texto.trim()
        if (!t || esperando) return
        setChat((c) => [...c, { yo: true, texto: t }])
        setTexto('')
        mandar(t, situacion)
      }}>
        <input className="campo min-h-10" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribí como el paciente" aria-label="Mensaje" autoFocus />
        <button className="boton boton-azul px-3.5" aria-label="Enviar" disabled={esperando}><SendHorizontal className="size-5" /></button>
      </form>
    </div>
  )
}
