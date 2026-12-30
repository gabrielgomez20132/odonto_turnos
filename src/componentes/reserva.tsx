'use client'

import { Check } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { reservar } from '@/app/(publica)/acciones'
import type { DiaDisponible } from '@/lib/disponibilidad'
import { duracion, fechaLarga, mayuscula } from '@/lib/fechas'
import type { Consultorio, ObraSocial, Servicio } from '@/lib/tipos'
import { IconoWhatsApp } from './marca'
import { SelectorHorario } from './selector-horario'

type Paso = number
type Props = {
  servicios: Servicio[]; obras: ObraSocial[]; consultorios: Consultorio[]; whatsapp: string | null; avisaPorWhatsApp: boolean
  inicial: { servicioId?: number; obraId?: number; consultorioId?: number; fecha?: string; hora?: string }
}

export function Reserva({ servicios, obras, consultorios, whatsapp, avisaPorWhatsApp, inicial }: Props) {
  const router = useRouter()
  const [servicioId, setServicio] = useState(inicial.servicioId)
  const [obraId, setObra] = useState(inicial.obraId)
  const [consultorioId, setConsultorio] = useState(inicial.consultorioId)
  const [cuando, setCuando] = useState<{ fecha?: string; hora?: string }>({ fecha: inicial.fecha, hora: inicial.hora })
  const [editando, setEditando] = useState<Paso | null>(null)
  const [dias, setDias] = useState<DiaDisponible[] | null>(null)
  const [falla, setFalla] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [campos, setCampos] = useState<Record<string, string>>({})
  const [enviando, enviar] = useTransition()
  const refs = useRef<Record<number, HTMLElement | null>>({})

  const servicio = servicios.find((s) => s.id === servicioId)
  const obra = obras.find((o) => o.id === obraId)
  const consultorio = consultorios.find((c) => c.id === consultorioId)
  // Con un solo consultorio no se pregunta en cuál y los pasos se corren uno.
  const varios = consultorios.length > 1
  const [P_LUGAR, P_CUANDO, P_DATOS] = varios ? [3, 4, 5] : [-1, 3, 4]
  const faltante: Paso = !servicio ? 1 : !obra ? 2 : !consultorio ? P_LUGAR : !cuando.hora ? P_CUANDO : P_DATOS
  const paso = editando ?? faltante

  const cargarDias = async (id: number, lugar: number, elegido: { fecha?: string; hora?: string }) => {
    setDias(null); setFalla(false)
    try {
      const r = await fetch(`/api/disponibilidad?servicio=${id}&consultorio=${lugar}`)
      if (!r.ok) throw new Error()
      const d: DiaDisponible[] = (await r.json()).dias
      setDias(d)
      // El horario que venía elegido puede no alcanzar para un tratamiento más largo, o haberse ocupado.
      if (elegido.hora && !d.find((x) => x.fecha === elegido.fecha)?.franjas.some((f) => f.libre && f.hora === elegido.hora)) {
        setCuando({ fecha: elegido.fecha })
        setAviso(`Las ${elegido.hora} no están disponibles${varios ? ' en este consultorio' : ''} para este tratamiento. Elegí otro horario.`)
      }
    } catch { setFalla(true) }
  }
  useEffect(() => {
    if (servicioId && consultorioId) cargarDias(servicioId, consultorioId, cuando)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servicioId, consultorioId])

  // Al avanzar, el paso siguiente queda a la vista.
  const primera = useRef(true)
  useEffect(() => {
    if (primera.current) { primera.current = false; return }
    const el = refs.current[paso]
    if (!el) return
    const { top, bottom } = el.getBoundingClientRect()
    if (top < 0 || bottom > innerHeight) el.scrollIntoView({ block: 'start' })
  }, [paso])

  const confirmar = (f: FormData) => enviar(async () => {
    setError(null); setCampos({})
    const r = await reservar({ ...Object.fromEntries(f), servicioId, obraSocialId: obraId, consultorioId, ...cuando })
    if (r.ok) return router.push(`/turno/${r.token}?nuevo=1`)
    if (r.campos) {
      setCampos(r.campos)
      const primero = Object.keys(r.campos)[0]
      document.querySelector<HTMLElement>(`[name="${primero}"]`)?.focus()
    }
    if (r.ocupado) {
      setAviso(r.error!); setCuando({ fecha: cuando.fecha })
      if (servicioId && consultorioId) await cargarDias(servicioId, consultorioId, {})
    } else setError(r.error ?? null)
  })

  // Los datos ya escritos se conservan aunque se vuelva atrás a cambiar el horario.
  const [datos, setDatos] = useState<Record<string, string>>({})
  const campo = (name: string) => ({
    name, id: name, value: datos[name] ?? '', 'aria-invalid': !!campos[name], 'aria-describedby': campos[name] ? `e-${name}` : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setDatos({ ...datos, [name]: e.target.value })
      if (campos[name]) setCampos(({ [name]: _, ...resto }) => resto)
    },
  })
  const seccion = (n: Paso, titulo: string, resumen: string | undefined, contenido: React.ReactNode) => (
    <Seccion key={n} n={n} titulo={titulo} resumen={resumen} abierta={paso === n} alcanzable={n <= faltante}
      abrir={() => setEditando(n)} refEl={(el) => { refs.current[n] = el }}>{contenido}</Seccion>
  )

  return (
    <div className="mt-8 space-y-3">
      {inicial.hora && faltante < P_CUANDO && cuando.hora && (
        <p className="rounded-xl bg-azul-claro px-5 py-3.5">Elegiste el <strong>{fechaLarga(cuando.fecha!)} a las {cuando.hora}</strong>. Faltan unos datos para reservarlo.</p>
      )}

      {seccion(1, '¿Qué necesitás?', servicio?.nombre, (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {servicios.map((s) => (
            <li key={s.id}>
              <button type="button" aria-pressed={s.id === servicioId} onClick={() => { setServicio(s.id); setAviso(null); setEditando(null) }}
                className="h-full w-full rounded-diente border-2 border-linea px-4 py-3.5 text-left transition-colors hover:border-azul aria-pressed:border-azul aria-pressed:bg-azul-claro">
                <span className="flex items-baseline justify-between gap-3"><strong className="text-lg">{s.nombre}</strong><span className="shrink-0 text-sm text-tinta-2">{duracion(s.duracion_min)}</span></span>
                <span className="block text-sm text-tinta-2">{s.descripcion}</span>
              </button>
            </li>
          ))}
        </ul>
      ))}

      {seccion(2, '¿Con qué obra social venís?', obra?.nombre, (
        <ul className="flex flex-wrap gap-2.5">
          {obras.map((o) => (
            <li key={o.id}>
              <button type="button" aria-pressed={o.id === obraId} onClick={() => { setObra(o.id); setEditando(null) }}
                className="min-h-13 rounded-diente border-2 border-linea px-5 text-lg font-semibold transition-colors hover:border-azul aria-pressed:border-azul aria-pressed:bg-azul aria-pressed:text-white">{o.nombre}</button>
            </li>
          ))}
        </ul>
      ))}

      {varios && seccion(P_LUGAR, '¿En qué consultorio?', consultorio?.nombre, (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {consultorios.map((c) => (
            <li key={c.id}>
              <button type="button" aria-pressed={c.id === consultorioId} onClick={() => { setConsultorio(c.id); setAviso(null); setEditando(null) }}
                className="h-full w-full rounded-diente border-2 border-linea px-4 py-3.5 text-left transition-colors hover:border-azul aria-pressed:border-azul aria-pressed:bg-azul-claro">
                <strong className="text-lg">{c.nombre}</strong>
                <span className="block text-sm text-tinta-2">{[c.direccion, c.localidad].filter(Boolean).join(', ')}</span>
              </button>
            </li>
          ))}
        </ul>
      ))}

      {seccion(P_CUANDO, '¿Cuándo te queda bien?', cuando.hora && `${mayuscula(fechaLarga(cuando.fecha!))}, ${cuando.hora}`, (
        <>
          {aviso && <p role="alert" className="mb-5 rounded-xl bg-ambar-claro px-4 py-3 text-ambar">{aviso}</p>}
          {falla ? (
            <p>No pudimos cargar los horarios. <button type="button" className="boton-texto font-medium" onClick={() => cargarDias(servicioId!, consultorioId!, cuando)}>Probar de nuevo</button></p>
          ) : dias ? (
            <SelectorHorario dias={dias} valor={cuando} alElegir={(v) => { setCuando(v); setAviso(null); if (v.hora) setEditando(null) }} />
          ) : (
            <p className="py-16 text-center text-tinta-2" role="status">Buscando horarios libres…</p>
          )}
        </>
      ))}

      {seccion(P_DATOS, 'Tus datos', undefined, (
        <form action={confirmar} noValidate className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          <Campo id="nombre" etiqueta="Nombre y apellido" error={campos.nombre} ancho><input className="campo" autoComplete="name" {...campo('nombre')} /></Campo>
          <Campo id="dni" etiqueta="DNI" error={campos.dni}><input className="campo" inputMode="numeric" {...campo('dni')} /></Campo>
          <Campo id="telefono" etiqueta="Celular con WhatsApp" ayuda={avisaPorWhatsApp ? 'Ahí te mandamos la confirmación y el recordatorio.' : 'Para ubicarte si hay algún cambio.'} error={campos.telefono}>
            <input className="campo" type="tel" autoComplete="tel-national" placeholder="383 412 3456" {...campo('telefono')} />
          </Campo>
          {obra?.pide_credencial && (
            <Campo id="nroCredencial" etiqueta={`Número de credencial de ${obra.nombre.replace(/ \(.*/, '')}`} opcional error={campos.nroCredencial}><input className="campo" {...campo('nroCredencial')} /></Campo>
          )}
          <Campo id="email" etiqueta="Correo" opcional error={campos.email}><input className="campo" type="email" autoComplete="email" {...campo('email')} /></Campo>
          <Campo id="nota" etiqueta="¿Algo que debamos saber?" ayuda="Por ejemplo: dónde te duele, si tomás alguna medicación o si tenés alergias." opcional ancho>
            <textarea className="campo min-h-24" maxLength={500} {...campo('nota')} />
          </Campo>
          <input name="sitio" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px]" />
          <div className="sm:col-span-2">
            {error && <p role="alert" className="mb-4 rounded-xl bg-rojo-claro px-4 py-3 text-rojo">{error}</p>}
            <button className="boton boton-azul w-full text-lg sm:w-auto sm:px-8" disabled={enviando}>{enviando ? 'Reservando…' : 'Reservar turno'}</button>
            <p className="mt-3 text-sm text-tinta-2">Usamos tus datos solo para gestionar tus turnos en este consultorio.</p>
          </div>
        </form>
      ))}

      {whatsapp && <p className="pt-4 text-tinta-2"><a className="inline-flex min-h-11 items-center gap-2 font-medium text-tinta underline-offset-4 hover:underline" href={whatsapp}><IconoWhatsApp /> ¿Preferís que te atendamos por WhatsApp?</a></p>}
    </div>
  )
}

function Seccion({ n, titulo, resumen, abierta, alcanzable, abrir, refEl, children }: {
  n: number; titulo: string; resumen?: string; abierta: boolean; alcanzable: boolean
  abrir: () => void; refEl: (el: HTMLElement | null) => void; children: React.ReactNode
}) {
  const hecho = !abierta && !!resumen
  return (
    <section ref={refEl} className={`scroll-mt-4 rounded-2xl ${abierta ? 'bg-white p-5 shadow-[0_2px_0_var(--color-linea)] sm:p-8' : 'px-5 py-3 sm:px-8'} ${hecho ? 'bg-white' : ''}`}>
      <div className="flex min-h-10 items-center gap-3.5">
        <span className={`grid size-8 shrink-0 place-items-center rounded-diente font-semibold ${hecho ? 'bg-verde text-white' : abierta ? 'bg-azul text-white' : 'bg-linea text-tinta-2'}`}>
          {hecho ? <Check className="size-5" strokeWidth={3} aria-label="Listo" /> : n}
        </span>
        <h2 className={abierta ? 'text-2xl font-semibold' : `text-lg font-semibold ${hecho ? '' : 'text-tinta-2'}`}>{hecho ? resumen : titulo}</h2>
        {hecho && alcanzable && <button type="button" onClick={abrir} className="boton-texto ml-auto shrink-0 font-medium" aria-label={`Cambiar: ${titulo}`}>Cambiar</button>}
      </div>
      {abierta && <div className="mt-6">{children}</div>}
    </section>
  )
}

export function Campo({ id, etiqueta, ayuda, error, opcional, ancho, children }: {
  id: string; etiqueta: string; ayuda?: string; error?: string; opcional?: boolean; ancho?: boolean; children: React.ReactNode
}) {
  return (
    <div className={ancho ? 'sm:col-span-2' : ''}>
      <label className="etiqueta" htmlFor={id}>{etiqueta}{opcional && <span className="font-normal text-tinta-2"> (opcional)</span>}</label>
      {children}
      {error ? <p id={`e-${id}`} className="mt-1.5 text-sm font-medium text-rojo">{error}</p> : ayuda && <p className="mt-1.5 text-sm text-tinta-2">{ayuda}</p>}
    </div>
  )
}
