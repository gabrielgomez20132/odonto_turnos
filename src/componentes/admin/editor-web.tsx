'use client'

import { ArrowDown, ArrowUp, ChevronDown, ExternalLink, Eye, EyeOff, Monitor, Plus, Smartphone, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { descartarWeb, guardarWeb, publicarWeb } from '@/app/admin/acciones'
import type { Estado } from '@/app/admin/tipos-estado'
import { Campo } from '@/componentes/reserva'
import { PALETAS, PORTADA, SECCIONES, seccionNueva, type Paleta, type Seccion, type TipoSeccion, type Web } from '@/lib/web-modelo'
import { ListaFotos, SubirFoto } from './subir-foto'
import { Mensaje } from './piezas'

const nuevoId = () => Math.random().toString(36).slice(2, 12)

/** Editor con vista previa. Cada cambio se guarda solo como borrador; los pacientes ven los cambios recién al publicar. */
export function EditorWeb({ inicial, pendiente, url, profesional }: { inicial: Web; pendiente: boolean; url: string; profesional: string }) {
  const [web, setWeb] = useState(inicial)
  const [abierta, setAbierta] = useState<string | null>('portada')
  const [cambios, setCambios] = useState(pendiente)
  const [guardado, setGuardado] = useState<'si' | 'no' | 'error'>('si')
  const [aviso, setAviso] = useState<Estado>(null)
  const [celular, setCelular] = useState(false)
  const [verPrevia, setVerPrevia] = useState(false)
  const [haciendo, hacer] = useTransition()
  const marco = useRef<HTMLIFrameElement>(null)
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined)
  const ultimo = useRef(web)
  const enviando = useRef<Promise<unknown>>(Promise.resolve())

  const mandar = useCallback(() => {
    clearTimeout(espera.current)
    espera.current = undefined
    enviando.current = enviando.current.then(async () => {
      const r = await guardarWeb(ultimo.current).catch(() => ({ error: 'No se pudo guardar. Revisá tu conexión.' }) as Estado)
      setGuardado(r?.error ? 'error' : 'si')
      if (r?.error) setAviso(r)
      else marco.current?.contentWindow?.location.reload()
    })
    return enviando.current
  }, [])

  const cambiar = (w: Web) => {
    setWeb(w); ultimo.current = w
    setCambios(true); setGuardado('no'); setAviso(null)
    clearTimeout(espera.current)
    espera.current = setTimeout(mandar, 700)
  }
  useEffect(() => {
    const alSalir = (e: BeforeUnloadEvent) => { if (espera.current) e.preventDefault() }
    addEventListener('beforeunload', alSalir)
    return () => { removeEventListener('beforeunload', alSalir); if (espera.current) mandar() }
  }, [mandar])

  const publicar = () => hacer(async () => {
    if (espera.current) await mandar()
    const r = await publicarWeb()
    setAviso(r); if (r?.ok) setCambios(false)
  })
  const descartar = () => hacer(async () => {
    if (!confirm('¿Volver a como está publicada? Se pierden los cambios que no publicaste.')) return
    clearTimeout(espera.current); espera.current = undefined
    await enviando.current
    await descartarWeb()
    location.reload()
  })

  const secciones = web.secciones
  const poner = (i: number, s: Partial<Seccion>) => cambiar({ ...web, secciones: secciones.map((x, k) => (k === i ? ({ ...x, ...s } as Seccion) : x)) })
  const mover = (i: number, d: number) => {
    const s = [...secciones]
    ;[s[i], s[i + d]] = [s[i + d], s[i]]
    cambiar({ ...web, secciones: s })
  }
  const agregables = (Object.keys(SECCIONES) as TipoSeccion[]).filter((t) => SECCIONES[t].repetible || !secciones.some((s) => s.tipo === t))
  const agregar = (t: TipoSeccion) => {
    const s = seccionNueva(t, nuevoId())
    cambiar({ ...web, secciones: [...secciones, s] })
    setAbierta(s.id)
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-3xl font-semibold sm:text-4xl">Mi página</h1>
          <p className="mt-1 text-tinta-2" role="status">
            {guardado === 'no' ? 'Guardando…' : guardado === 'error' ? 'No se guardó el último cambio.' : cambios ? 'Tenés cambios guardados sin publicar.' : 'Todo publicado.'}
          </p>
        </div>
        <a href={url} target="_blank" className="boton boton-borde px-4"><ExternalLink className="size-4" aria-hidden /> Ver publicada</a>
        {cambios && <button type="button" className="boton px-4 hover:bg-linea" disabled={haciendo} onClick={descartar}>Descartar</button>}
        <button type="button" className="boton boton-azul" disabled={!cambios || haciendo} onClick={publicar}>{haciendo ? 'Publicando…' : 'Publicar'}</button>
      </div>
      <div className="mb-4"><Mensaje e={aviso} /></div>

      <button type="button" className="boton boton-borde mb-4 w-full lg:hidden" onClick={() => setVerPrevia(!verPrevia)}>{verPrevia ? 'Volver a editar' : 'Ver cómo queda'}</button>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[23rem_minmax(0,1fr)]">
        <div className={`space-y-3 ${verPrevia ? 'hidden lg:block' : ''}`}>
          <Bloque titulo="Colores y logo" abierto={abierta === 'estilo'} alternar={() => setAbierta(abierta === 'estilo' ? null : 'estilo')}>
            <fieldset>
              <legend className="etiqueta">Colores</legend>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(PALETAS) as Paleta[]).map((p) => (
                  <button key={p} type="button" aria-pressed={web.paleta === p} onClick={() => cambiar({ ...web, paleta: p })}
                    className="rounded-xl border-2 border-linea p-1.5 text-sm hover:border-tinta-2 aria-pressed:border-tinta">
                    <span className="flex h-10 overflow-hidden rounded-lg" aria-hidden>
                      <span className="flex-[2]" style={{ background: PALETAS[p].fondo }} /><span className="flex-1" style={{ background: PALETAS[p].accion }} /><span className="w-2.5" style={{ background: PALETAS[p].tinta }} />
                    </span>
                    <span className="mt-1 block">{PALETAS[p].nombre}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <SubirFoto etiqueta="Logo" ayuda="Aparece arriba, junto a tu nombre. Si no tenés, usamos un símbolo." valor={web.logo} max={500} alCambiar={(logo) => cambiar({ ...web, logo })} />
          </Bloque>

          <Bloque titulo="Portada" abierto={abierta === 'portada'} alternar={() => setAbierta(abierta === 'portada' ? null : 'portada')}>
            <fieldset>
              <legend className="etiqueta">Qué se ve al entrar</legend>
              <div className="grid grid-cols-2 gap-2">
                {([['boca', 'Horarios en la boca'], ['foto', 'Una foto tuya']] as const).map(([v, t]) => (
                  <button key={v} type="button" aria-pressed={web.portada.estilo === v} onClick={() => cambiar({ ...web, portada: { ...web.portada, estilo: v } })}
                    className="min-h-12 rounded-xl border-2 border-linea px-3 font-medium hover:border-azul aria-pressed:border-azul aria-pressed:bg-azul-claro">{t}</button>
                ))}
              </div>
            </fieldset>
            <Texto id="p-titulo" etiqueta="Título" defecto={PORTADA.titulo[web.portada.estilo]} max={120} valor={web.portada.titulo} alCambiar={(titulo) => cambiar({ ...web, portada: { ...web.portada, titulo } })} />
            <Texto id="p-texto" etiqueta="Texto" filas={3} defecto={PORTADA.texto[web.portada.estilo]} max={3000} valor={web.portada.texto} alCambiar={(texto) => cambiar({ ...web, portada: { ...web.portada, texto } })} />
            {web.portada.estilo === 'foto' && <SubirFoto etiqueta="Foto de portada" ayuda="Horizontal: vos, tu equipo o el consultorio." valor={web.portada.imagen} max={1800} alCambiar={(imagen) => cambiar({ ...web, portada: { ...web.portada, imagen } })} />}
          </Bloque>

          {secciones.map((s, i) => (
            <Bloque key={s.id} titulo={s.tipo === 'texto' && s.titulo ? s.titulo : SECCIONES[s.tipo].nombre} oculta={!s.visible} abierto={abierta === s.id} alternar={() => setAbierta(abierta === s.id ? null : s.id)}
              botones={(
                <>
                  <Icono etiqueta="Subir" desactivado={i === 0} accion={() => mover(i, -1)}><ArrowUp /></Icono>
                  <Icono etiqueta="Bajar" desactivado={i === secciones.length - 1} accion={() => mover(i, 1)}><ArrowDown /></Icono>
                  <Icono etiqueta={s.visible ? 'Ocultar' : 'Mostrar'} accion={() => poner(i, { visible: !s.visible })}>{s.visible ? <Eye /> : <EyeOff />}</Icono>
                </>
              )}>
              <p className="text-sm text-tinta-2">{SECCIONES[s.tipo].ayuda}</p>
              <Texto id={`${s.id}-t`} etiqueta="Título" defecto={s.tipo === 'sobre' ? profesional : SECCIONES[s.tipo].titulo} max={120} valor={s.titulo} alCambiar={(titulo) => poner(i, { titulo })} />
              {'texto' in s && <Texto id={`${s.id}-x`} etiqueta="Texto" filas={s.tipo === 'sobre' ? 7 : 4} defecto={SECCIONES[s.tipo].texto ?? ''} max={3000} valor={s.texto} alCambiar={(texto) => poner(i, { texto } as Partial<Seccion>)} />}
              {'imagen' in s && <SubirFoto etiqueta="Foto" valor={s.imagen} max={1600} alCambiar={(imagen) => poner(i, { imagen } as Partial<Seccion>)} />}
              {s.tipo === 'galeria' && <ListaFotos valor={s.imagenes} max={12} alCambiar={(imagenes) => poner(i, { imagenes } as Partial<Seccion>)} />}
              {s.tipo === 'preguntas' && <Preguntas items={s.items} alCambiar={(items) => poner(i, { items } as Partial<Seccion>)} />}
              {SECCIONES[s.tipo].repetible && <button type="button" className="inline-flex min-h-10 items-center gap-1.5 font-medium text-rojo hover:underline" onClick={() => cambiar({ ...web, secciones: secciones.filter((_, k) => k !== i) })}><Trash2 className="size-4" aria-hidden /> Quitar sección</button>}
            </Bloque>
          ))}

          {secciones.length < 20 && agregables.length > 0 && (
            <div className="rounded-2xl border-2 border-dashed border-linea p-4">
              <p className="etiqueta">Agregar sección</p>
              <div className="flex flex-wrap gap-2">{agregables.map((t) => <button key={t} type="button" className="boton boton-borde boton-chico" onClick={() => agregar(t)}><Plus className="size-4" aria-hidden /> {SECCIONES[t].nombre}</button>)}</div>
            </div>
          )}
        </div>

        <div className={`lg:sticky lg:top-6 ${verPrevia ? '' : 'hidden lg:block'}`}>
          <div className="mb-2 hidden items-center justify-end gap-1 lg:flex">
            <Icono etiqueta="Ver como en una compu" marcado={!celular} accion={() => setCelular(false)}><Monitor /></Icono>
            <Icono etiqueta="Ver como en un celular" marcado={celular} accion={() => setCelular(true)}><Smartphone /></Icono>
          </div>
          <div className="overflow-hidden rounded-2xl border border-linea bg-white">
            <iframe ref={marco} src="/?borrador=1" title="Vista previa de tu página" className={`block h-[calc(100dvh-9rem)] min-h-[30rem] ${celular ? 'mx-auto w-[390px] max-w-full' : 'w-full'}`} />
          </div>
        </div>
      </div>
    </>
  )
}

function Bloque({ titulo, oculta, abierto, alternar, botones, children }: { titulo: string; oculta?: boolean; abierto: boolean; alternar: () => void; botones?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white">
      <div className="flex items-center gap-0.5 pr-2">
        <button type="button" aria-expanded={abierto} onClick={alternar} className={`flex min-h-13 min-w-0 flex-1 items-center gap-2 pl-4 text-left font-semibold ${oculta ? 'text-tinta-2' : ''}`}>
          <ChevronDown className={`size-5 shrink-0 text-tinta-2 transition-transform ${abierto ? '' : '-rotate-90'}`} aria-hidden /><span className="truncate">{titulo}</span>{oculta && <span className="shrink-0 text-sm font-normal">(oculta)</span>}
        </button>
        {botones}
      </div>
      {abierto && <div className="space-y-4 border-t border-linea p-4">{children}</div>}
    </section>
  )
}

const Icono = ({ etiqueta, accion, desactivado, marcado, children }: { etiqueta: string; accion: () => void; desactivado?: boolean; marcado?: boolean; children: React.ReactNode }) => (
  <button type="button" aria-label={etiqueta} title={etiqueta} aria-pressed={marcado} disabled={desactivado} onClick={accion} className="grid size-9 shrink-0 place-items-center rounded-lg text-tinta-2 hover:bg-fondo hover:text-tinta disabled:opacity-25 aria-pressed:bg-tinta aria-pressed:text-white [&>svg]:size-4.5">{children}</button>
)

function Texto({ id, etiqueta, defecto, max, filas = 1, valor, alCambiar }: { id: string; etiqueta: string; defecto: string; max: number; filas?: number; valor: string; alCambiar: (v: string) => void }) {
  const props = { id, className: 'campo', value: valor, maxLength: max, placeholder: defecto, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => alCambiar(e.target.value) }
  return <Campo id={id} etiqueta={etiqueta} ayuda={defecto && !valor ? 'Vacío, se usa el texto sugerido.' : undefined}>{filas > 1 ? <textarea rows={filas} {...props} /> : <input {...props} />}</Campo>
}

function Preguntas({ items, alCambiar }: { items: { p: string; r: string }[]; alCambiar: (x: { p: string; r: string }[]) => void }) {
  return (
    <div className="space-y-3">
      {items.map((x, i) => (
        <div key={i} className="space-y-2 rounded-xl bg-fondo p-3">
          <input className="campo" aria-label={`Pregunta ${i + 1}`} placeholder="¿Duele el tratamiento de conducto?" maxLength={120} value={x.p} onChange={(e) => alCambiar(items.map((y, k) => (k === i ? { ...y, p: e.target.value } : y)))} />
          <textarea className="campo" rows={3} aria-label={`Respuesta ${i + 1}`} placeholder="Respuesta" maxLength={1000} value={x.r} onChange={(e) => alCambiar(items.map((y, k) => (k === i ? { ...y, r: e.target.value } : y)))} />
          <button type="button" className="min-h-9 text-sm font-medium text-rojo hover:underline" onClick={() => alCambiar(items.filter((_, k) => k !== i))}>Quitar</button>
        </div>
      ))}
      {items.length < 20 && <button type="button" className="boton boton-borde boton-chico" onClick={() => alCambiar([...items, { p: '', r: '' }])}><Plus className="size-4" aria-hidden /> Agregar pregunta</button>}
    </div>
  )
}
