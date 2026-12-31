'use client'

import { Handle, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/react'
import { TriangleAlert } from 'lucide-react'
import { createContext, memo, useContext, useEffect } from 'react'
import { PASOS, salidas, type DatosPaso, type Nodo, type Problema, type TipoPaso } from '@/lib/flujo-modelo'
import { Formato } from './formato'

/** Lo que cambia sin ser parte del paso: los avisos y dónde va la prueba. */
export const Contexto = createContext<{ problemas: Problema[]; actual: string | null }>({ problemas: [], actual: null })

const OPERADOR: Record<DatosPaso['condition']['operator'], string> = { equals: 'es igual a', not_equals: 'es distinto de', contains: 'contiene', exists: 'tiene algún valor', gt: 'es mayor que', lt: 'es menor que' }

function resumen(n: Pick<Nodo, 'type' | 'data'>): string {
  switch (n.type) {
    case 'condition': { const d = n.data as DatosPaso['condition']; return d.variable ? `Si {{${d.variable}}} ${OPERADOR[d.operator]}${d.operator === 'exists' ? '' : ` "${d.value}"`}` : '' }
    case 'set_variable': { const d = n.data as DatosPaso['set_variable']; return d.variable ? `{{${d.variable}}} = ${d.value}` : '' }
    case 'turno': { const d = n.data as DatosPaso['turno']; return d.servicio ? `Para: ${d.servicio}` : PASOS.turno.ayuda }
    case 'message': case 'question': case 'options': case 'preguntas': case 'handoff': case 'end': return (n.data as { text: string }).text
    default: return n.type === 'start' ? 'Cuando alguien escribe' : PASOS[n.type].ayuda
  }
}

export const Paso = memo(function Paso({ id, type, data, selected }: NodeProps) {
  const { problemas, actual } = useContext(Contexto)
  const actualizar = useUpdateNodeInternals()
  const n = { type: type as TipoPaso, data: data as Nodo['data'] }
  const sale = salidas(n)
  const claves = sale.map((s) => s.id).join('|')
  useEffect(() => { actualizar(id) }, [id, claves, actualizar])
  const p = problemas.filter((x) => x.nodo === id)
  const grave = p.some((x) => x.grave)
  const texto = resumen(n)
  const { nombre, color } = n.type === 'start' ? { nombre: 'Inicio', color: '#1b2250' } : PASOS[n.type]
  const punto = '!size-3 !border-2 !border-white !bg-tinta-2'
  return (
    <div className={`w-60 rounded-xl bg-white text-[13px] leading-snug outline-2 ${actual === id ? 'outline outline-offset-4 outline-verde' : selected ? 'outline outline-offset-2 outline-azul' : grave ? 'outline outline-rojo' : 'outline-1 outline-linea'}`}>
      {n.type !== 'start' && <Handle type="target" position={Position.Left} className={punto} style={{ top: 16 }} />}
      <div className="flex items-center justify-between gap-2 rounded-t-xl px-3 py-1.5 font-medium text-white" style={{ background: color }}>
        <span className="truncate">{nombre}</span>
        {p.length > 0 && <span title={p.map((x) => x.texto).join('\n')}><TriangleAlert className="size-4" aria-label={p.map((x) => x.texto).join(' ')} /></span>}
      </div>
      <div className="relative px-3 py-2">
        <p className={`line-clamp-4 whitespace-pre-line [overflow-wrap:anywhere] ${texto.trim() ? 'text-tinta' : 'text-tinta-2'}`}>{texto.trim() ? <Formato texto={texto} /> : 'Sin completar'}</p>
        {sale.length === 1 && sale[0].id === null && <Handle type="source" position={Position.Right} className={punto} />}
      </div>
      {(sale.length > 1 || sale[0]?.id) && (
        <ul className="border-t border-linea py-1">
          {sale.map((s) => (
            <li key={s.id} className="relative px-3 py-1 text-right text-tinta-2">
              <span className="line-clamp-2 [overflow-wrap:anywhere]"><Formato texto={s.nombre} /></span>
              <Handle id={s.id!} type="source" position={Position.Right} className={punto} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
})
