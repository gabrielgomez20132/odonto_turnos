'use client'

import { Download, Upload } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import type { Estado } from '@/app/admin/tipos-estado'
import { Mensaje } from '@/componentes/admin/piezas'
import { PLANTILLAS } from '@/lib/flujo-modelo'
import type { FlujoResumen } from '@/lib/flujos'
import type { ConId } from '@/lib/flujos-gestion'

export type AccionesLista = {
  crear: (nombre: string, plantilla: string) => Promise<ConId>
  importar: (contenido: string, archivo: string, activar: boolean) => Promise<ConId>
  activar: (id: number) => Promise<Estado>
  original: () => Promise<Estado>
  eliminar: (id: number) => Promise<Estado>
  descargar: (id: number) => Promise<{ name: string } | null>
}

const Marca = ({ activo }: { activo: boolean }) => (
  <span className={`shrink-0 rounded-md px-2 py-0.5 text-sm font-medium ${activo ? 'bg-verde-claro text-verde' : 'bg-linea text-tinta-2'}`}>{activo ? 'Activo' : 'Pausado'}</span>
)

export function ListaFlujos({ flujos, acciones, base }: { flujos: FlujoResumen[]; acciones: AccionesLista; base: string }) {
  const router = useRouter()
  const [estado, setEstado] = useState<ConId>(null)
  const [haciendo, hacer] = useTransition()
  const [creando, setCreando] = useState(false)
  const [pendiente, setPendiente] = useState<{ nombre: string; contenido: string } | null>(null)
  const archivo = useRef<HTMLInputElement>(null)
  const correr = (fn: () => Promise<ConId>) => hacer(async () => {
    setEstado(null)
    setEstado(await fn().catch(() => ({ error: 'No se pudo completar. Revisá tu conexión y probá de nuevo.' })))
  })
  const hayActivo = flujos.some((f) => f.activo)

  const elegir = async (f?: File) => {
    if (archivo.current) archivo.current.value = ''
    if (!f) return
    if (f.size > 900_000) return setEstado({ error: 'El archivo es demasiado grande para ser un flujo.' })
    setPendiente({ nombre: f.name, contenido: await f.text() })
    setCreando(false)
  }
  const importar = (activar: boolean) => { const p = pendiente!; setPendiente(null); correr(() => acciones.importar(p.contenido, p.nombre, activar)) }
  const descargar = (id: number) => hacer(async () => {
    const d = await acciones.descargar(id)
    if (!d) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `${d.name.replace(/[^\p{L}\p{N}\- ]+/gu, '').trim() || 'flujo'}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <button type="button" className="boton boton-azul" aria-expanded={creando} onClick={() => { setCreando(!creando); setPendiente(null) }}>Crear flujo</button>
        <button type="button" className="boton boton-borde" disabled={haciendo} onClick={() => archivo.current?.click()}><Upload className="size-4" aria-hidden /> Importar JSON</button>
        <input ref={archivo} type="file" accept=".json,application/json" className="hidden" aria-label="Archivo del flujo" onChange={(e) => elegir(e.target.files?.[0])} />
      </div>

      {creando && (
        <form className="space-y-4 rounded-2xl bg-white p-5" onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          hacer(async () => {
            const r = await acciones.crear(String(f.get('nombre')), String(f.get('plantilla')))
            if (r?.id) router.push(`${base}/${r.id}`)
            else setEstado(r)
          })
        }}>
          <div><label className="etiqueta" htmlFor="nombre-flujo">Nombre</label><input id="nombre-flujo" name="nombre" required maxLength={120} className="campo max-w-md" placeholder="Atención de verano" autoFocus /></div>
          <fieldset>
            <legend className="etiqueta">Empezar con</legend>
            <div className="grid gap-2 md:grid-cols-2">
              {PLANTILLAS.map((p, i) => (
                <label key={p.id} className="flex items-start gap-3 rounded-xl border-2 border-linea p-3.5 has-checked:border-azul has-checked:bg-azul-claro">
                  <input type="radio" name="plantilla" value={p.id} defaultChecked={i === 0} className="mt-1 size-4 shrink-0 accent-azul" />
                  <span><span className="font-semibold">{p.nombre}</span><span className="block text-sm text-tinta-2">{p.ayuda}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <button className="boton boton-azul" disabled={haciendo}>{haciendo ? 'Creando…' : 'Crear y editar'}</button>
        </form>
      )}

      {pendiente && (
        <div className="rounded-2xl bg-white p-5" role="dialog" aria-label="Importar flujo">
          <p className="font-semibold">Importar “{pendiente.nombre}”</p>
          <p className="mt-1 text-tinta-2">Podés revisarlo antes, o ponerlo a contestar ya mismo en lugar del que está activo.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className="boton boton-azul" onClick={() => importar(false)}>Importar pausado</button>
            <button type="button" className="boton boton-borde" onClick={() => importar(true)}>Importar y activar</button>
            <button type="button" className="boton boton-texto" onClick={() => setPendiente(null)}>No importar</button>
          </div>
        </div>
      )}

      <Mensaje e={estado} />
      {!!estado?.avisos?.length && <ul className="list-disc space-y-1 rounded-xl bg-ambar-claro py-3 pl-8 pr-4 text-ambar">{estado.avisos.map((a) => <li key={a}>{a}</li>)}</ul>}

      <ul className="grid gap-4 lg:grid-cols-2">
        {flujos.map((f) => (
          <li key={f.id} className={`flex flex-col rounded-2xl border-2 bg-white p-5 ${f.activo ? 'border-verde' : 'border-transparent'}`}>
            <div className="flex items-start justify-between gap-3"><h3 className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">{f.nombre}</h3><Marca activo={f.activo} /></div>
            <p className="mb-4 mt-1 text-sm text-tinta-2">{f.pasos} {f.pasos === 1 ? 'paso' : 'pasos'}. {f.activo ? (f.sin_publicar ? 'El bot usa la versión publicada: tenés cambios sin publicar.' : 'Es el que usa el bot.') : 'El bot no lo usa.'}</p>
            <div className="mt-auto flex flex-wrap items-center gap-2">
              <Link href={`${base}/${f.id}`} className="boton boton-azul boton-chico">Editar</Link>
              {!f.activo && <button type="button" className="boton boton-borde boton-chico" disabled={haciendo} onClick={() => correr(() => acciones.activar(f.id))}>Activar</button>}
              <button type="button" className="boton boton-borde boton-chico" disabled={haciendo} onClick={() => descargar(f.id)}><Download className="size-4" aria-hidden /> Descargar</button>
              {!f.activo && <button type="button" className="boton boton-chico ml-auto text-rojo hover:bg-rojo-claro" disabled={haciendo} onClick={() => { if (confirm(`¿Eliminar "${f.nombre}"? No se puede deshacer.`)) correr(() => acciones.eliminar(f.id)) }}>Eliminar</button>}
            </div>
          </li>
        ))}
        <li className={`flex flex-col rounded-2xl border-2 bg-white p-5 ${hayActivo ? 'border-transparent' : 'border-verde'}`}>
          <div className="flex items-start justify-between gap-3"><h3 className="text-lg font-semibold">Conversación original</h3><Marca activo={!hayActivo} /></div>
          <p className="mb-4 mt-1 text-sm text-tinta-2">El menú que viene con el sistema: turnos, obras sociales, dirección y hablar con el consultorio.</p>
          {hayActivo && <div className="mt-auto"><button type="button" className="boton boton-borde boton-chico" disabled={haciendo} onClick={() => correr(acciones.original)}>Volver a esta</button></div>}
        </li>
      </ul>
    </div>
  )
}
