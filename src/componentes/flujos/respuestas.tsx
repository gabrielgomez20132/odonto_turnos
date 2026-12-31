'use client'

import { Plus } from 'lucide-react'
import { useEffect, useState, useTransition } from 'react'
import { borrarRespuesta, guardarRespuesta } from '@/app/admin/acciones-bot'
import { Mensaje } from '@/componentes/admin/piezas'
import { useForm } from '@/componentes/admin/use-form'
import { Campo } from '@/componentes/reserva'
import type { Respuesta } from '@/lib/flujos'

/** Respuestas por palabras clave. Valen para cualquier flujo y también para la conversación original. */
export function Respuestas({ lista }: { lista: Respuesta[] }) {
  const [abierta, setAbierta] = useState<number | 'nueva' | null>(null)
  const cerrar = () => setAbierta(null)
  return (
    <section className="rounded-2xl bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h2 className="text-xl font-semibold">Respuestas automáticas</h2><p className="mt-1 max-w-[65ch] text-tinta-2">Si el mensaje tiene alguna de las palabras, el bot contesta eso, con cualquier flujo. También lo despiertan cuando está en “Solo si nombran un turno”.</p></div>
        {abierta !== 'nueva' && <button type="button" className="boton boton-borde" onClick={() => setAbierta('nueva')}><Plus className="size-5" aria-hidden /> Agregar respuesta</button>}
      </div>
      {abierta === 'nueva' && <div className="mt-4 rounded-xl border border-linea p-4"><Editar cerrar={cerrar} /></div>}
      {!lista.length && abierta !== 'nueva' && <p className="mt-4 rounded-xl bg-fondo px-4 py-3 text-tinta-2">Por ejemplo, con las palabras “estacionamiento, estacionar”: “Hay estacionamiento medido en la cuadra”.</p>}
      <ul className="mt-2">
        {lista.map((r) => (
          <li key={r.id} className="border-b border-linea py-3.5 last:border-0">
            {abierta === r.id ? <Editar r={r} cerrar={cerrar} /> : (
              <div className="flex items-start gap-4">
                <div className={`mr-auto min-w-0 [overflow-wrap:anywhere] ${r.activa ? '' : 'text-tinta-2'}`}>
                  <p className="font-semibold">{r.palabras}</p>
                  <p className="line-clamp-2 whitespace-pre-line text-tinta-2">{r.respuesta}</p>
                  <p className="text-sm text-tinta-2">{!r.activa ? 'Apagada' : r.usos ? `La usó ${r.usos} ${r.usos === 1 ? 'vez' : 'veces'}` : 'Todavía no la usó'}</p>
                </div>
                <button type="button" className="boton-texto shrink-0 font-medium" onClick={() => setAbierta(r.id)}>Editar</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Editar({ r, cerrar }: { r?: Respuesta; cerrar: () => void }) {
  const { form, campo, error, estado, guardando } = useForm(guardarRespuesta.bind(null, r?.id ?? null))
  const [borrando, borrar] = useTransition()
  useEffect(() => { if (estado?.ok) cerrar() }, [estado]) // eslint-disable-line
  return (
    <form {...form} className="space-y-4">
      <Campo id="palabras" etiqueta="Si el mensaje dice" ayuda="Palabras o frases separadas por comas. No hace falta poner acentos." error={error('palabras')}><input {...campo('palabras', r?.palabras)} placeholder="precio, cuánto sale" /></Campo>
      <Campo id="respuesta" etiqueta="El bot contesta" ayuda="Podés usar {{precios}}, {{horarios}}, {{direccion}} y {{obras_sociales}}: se completan solos." error={error('respuesta')}><textarea {...campo('respuesta', r?.respuesta)} className="campo min-h-24" maxLength={3000} /></Campo>
      <label className="flex items-center gap-3"><input type="checkbox" name="activa" defaultChecked={r?.activa ?? true} className="size-5 accent-azul" /> Usar esta respuesta</label>
      <Mensaje e={estado} />
      <div className="flex flex-wrap gap-3">
        <button className="boton boton-azul" disabled={guardando}>Guardar</button>
        <button type="button" className="boton boton-borde" onClick={cerrar}>Cancelar</button>
        {r && <button type="button" className="boton ml-auto text-rojo hover:bg-rojo-claro" disabled={borrando} onClick={() => { if (confirm('¿Eliminar esta respuesta?')) borrar(async () => { await borrarRespuesta(r.id) }) }}>Eliminar</button>}
      </div>
    </form>
  )
}
