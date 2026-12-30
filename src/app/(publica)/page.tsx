import { MapPin } from 'lucide-react'
import Link from 'next/link'
import { Boca } from '@/componentes/boca'
import { ConsultaObra } from '@/componentes/consulta-obra'
import { IconoWhatsApp } from '@/componentes/marca'
import { Marco } from '@/componentes/marco'
import { configuracion, consultorios, horarios, obrasSociales, resumenHorarios, servicios } from '@/lib/catalogo'
import { disponibilidad } from '@/lib/disponibilidad'
import { duracion, hoy, sumarDias } from '@/lib/fechas'
import { exigirInquilino } from '@/lib/inquilino'
import { usuarioActual } from '@/lib/sesion'
import { enlaceWhatsApp } from '@/lib/telefono'
import type { Consultorio } from '@/lib/tipos'
import { webBorrador, webPublicada } from '@/lib/web'
import { PORTADA, SECCIONES, type Seccion } from '@/lib/web-modelo'
import { telefonoPublico } from '@/lib/whatsapp-publico'

const pesos = (n: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)
const mapa = (x: Consultorio) => x.mapa_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([x.direccion, x.localidad].filter(Boolean).join(', '))}`

export default async function Inicio({ searchParams }: PageProps<'/'>) {
  const { id: od } = await exigirInquilino()
  // La vista previa del editor muestra lo que todavía no se publicó. Solo la ve el dueño.
  const previa = (await searchParams).borrador === '1' && !!(await usuarioActual())
  const web = previa ? (await webBorrador(od)).web : await webPublicada(od)
  const [c, ss, os, cs, hs, tel] = await Promise.all([configuracion(od), servicios(od, true), obrasSociales(od, true), consultorios(od, true), horarios(od), telefonoPublico(od)])

  const corta = Math.min(...ss.map((s) => s.duracion_min), 60)
  const boca = web.portada.estilo === 'boca'
  const lugares = !ss.length ? [] : (await Promise.all(cs.map(async (x) => ({
    id: x.id, nombre: x.nombre,
    dias: (await disponibilidad(od, x.id, corta, hoy(), sumarDias(hoy(), c.anticipacion_max_dias))).filter((d) => d.franjas.some((f) => f.libre)).slice(0, 12),
  })))).filter((x) => x.dias.length)
  const wa = tel && enlaceWhatsApp(tel, 'Hola, quiero sacar un turno')
  const { portada } = web
  const estilo = portada.estilo

  // Fondos alternados según el orden que haya elegido el odontólogo, para que las secciones siempre se distingan.
  const visibles = web.secciones.filter((s) => s.visible && tieneContenido(s, { wa: !!wa, obras: os.length, servicios: ss.length }))

  return (
    <Marco od={od} web={web}>
      <section className="overflow-hidden bg-encia">
        <div className="mx-auto grid max-w-6xl items-center gap-x-10 gap-y-6 px-5 pb-12 pt-6 lg:grid-cols-[1fr_1.15fr] lg:pb-16 lg:pt-4">
          <div>
            <h1 className="text-[2.6rem] font-semibold leading-[1.08] tracking-[-0.028em] sm:text-6xl lg:text-[4.1rem]">
              {portada.titulo || (boca && !lugares.length ? 'Tu dentista, a un mensaje de distancia.' : PORTADA.titulo[estilo])}
            </h1>
            <p className="mt-5 max-w-[46ch] whitespace-pre-line text-lg">
              {!lugares.length ? 'En este momento no quedan horarios libres en la web. Escribinos y te avisamos cuando se libere uno.' : portada.texto || PORTADA.texto[estilo]}
            </p>
            {!boca && lugares.length > 0 && <Link href="/turnos" className="boton boton-azul mt-7 px-7 text-lg">Sacar turno</Link>}
            {wa && (
              <a href={wa} className="mt-6 flex min-h-11 w-fit items-center gap-2.5 font-medium underline decoration-2 underline-offset-[6px] hover:text-azul-hondo">
                <IconoWhatsApp className="size-6" /> Prefiero sacarlo por WhatsApp
              </a>
            )}
          </div>
          {boca ? lugares.length > 0 && <Boca lugares={lugares} varios={cs.length > 1} />
            : portada.imagen && <Foto id={portada.imagen} className="aspect-[4/3] w-full rounded-[40px_40px_24px_24px] object-cover" />}
        </div>
      </section>

      {visibles.map((s, i) => {
        const base = SECCIONES[s.tipo]
        const titulo = s.titulo || (s.tipo === 'sobre' ? c.nombre_profesional || 'Quién te atiende' : base.titulo)
        const fondo = s.tipo === 'donde' ? 'bg-encia-clara' : i % 2 ? 'bg-fondo' : 'bg-white'
        const cuerpo = () => {
          switch (s.tipo) {
            case 'obras': return <ConsultaObra obras={os} titulo={titulo} />
            case 'tratamientos': return (
              <>
                <h2 className="text-4xl font-semibold sm:text-5xl">{titulo}</h2>
                <p className="mt-4 max-w-[60ch] whitespace-pre-line text-lg text-tinta-2">{s.texto || base.texto}</p>
                <ul className="mt-10 border-t-2 border-tinta">
                  {ss.map((x) => (
                    <li key={x.id} className="border-b border-linea">
                      <Link href={`/turnos?servicio=${x.id}`} className="group grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[1.1fr_1.5fr_11.5rem] sm:items-baseline">
                        <span className="font-titulo text-2xl font-semibold group-hover:text-azul">{x.nombre}</span>
                        <span className="text-tinta-2">{x.descripcion}</span>
                        <span className="whitespace-nowrap sm:text-right">{x.precio ? <><span className="precio">{pesos(x.precio)}</span> </> : null}<span className="ml-1.5 text-sm tabular-nums">{duracion(x.duracion_min)}</span></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )
            case 'whatsapp': return (
              <div className="grid items-center gap-12 lg:grid-cols-2">
                <div>
                  <h2 className="text-4xl font-semibold sm:text-5xl">{titulo}</h2>
                  <p className="mt-5 max-w-[52ch] whitespace-pre-line text-lg text-tinta-2">{s.texto || base.texto}</p>
                  <a href={wa!} className="boton boton-azul mt-7 text-lg"><IconoWhatsApp /> Escribir por WhatsApp</a>
                </div>
                <Charla obra={os[0]?.nombre ?? 'Particular'} />
              </div>
            )
            case 'sobre': case 'texto': return (
              <div className={`grid items-center gap-x-14 gap-y-8 ${s.imagen ? (s.tipo === 'sobre' ? 'lg:grid-cols-[1fr_1.4fr]' : 'lg:grid-cols-[1.2fr_1fr]') : ''}`}>
                {s.imagen && <Foto id={s.imagen} className={`max-h-[34rem] w-full rounded-[40px_40px_24px_24px] object-cover ${s.tipo === 'texto' ? 'lg:order-last' : ''}`} />}
                <div>
                  {titulo && <h2 className="text-4xl font-semibold sm:text-5xl">{titulo}</h2>}
                  {s.tipo === 'sobre' && c.matricula && <p className="mt-2 text-tinta-2">{c.matricula}</p>}
                  <p className="mt-5 max-w-[62ch] whitespace-pre-line text-lg">{s.texto}</p>
                </div>
              </div>
            )
            case 'galeria': return (
              <>
                <h2 className="text-4xl font-semibold sm:text-5xl">{titulo}</h2>
                <ul className="mt-9 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
                  {s.imagenes.map((f, k) => <li key={f} className={k === 0 && s.imagenes.length % 3 !== 0 ? 'col-span-2 md:row-span-2' : ''}><Foto id={f} className="aspect-[4/3] size-full rounded-2xl object-cover" /></li>)}
                </ul>
              </>
            )
            case 'preguntas': return (
              <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[1fr_1.6fr]">
                <h2 className="text-4xl font-semibold sm:text-5xl">{titulo}</h2>
                <div className="border-t-2 border-tinta">
                  {s.items.filter((x) => x.p && x.r).map((x, k) => (
                    <details key={k} className="group border-b border-linea">
                      <summary className="flex list-none items-center justify-between gap-4 py-5 text-xl font-semibold [&::-webkit-details-marker]:hidden">{x.p}<span aria-hidden className="text-2xl font-normal text-azul transition-transform group-open:rotate-45">+</span></summary>
                      <p className="max-w-[62ch] whitespace-pre-line pb-6 text-lg text-tinta-2">{x.r}</p>
                    </details>
                  ))}
                </div>
              </div>
            )
            case 'donde': return (
              <>
                <h2 className="text-4xl font-semibold sm:text-5xl">{titulo}</h2>
                <div className={`mt-9 grid gap-x-14 gap-y-12 ${cs.length > 1 ? 'lg:grid-cols-2' : ''}`}>
                  {cs.map((x) => {
                    const dir = [x.direccion, x.localidad].filter(Boolean).join(', ')
                    return (
                      <article key={x.id} className={cs.length > 1 ? '' : 'grid gap-x-14 gap-y-10 lg:grid-cols-2'}>
                        <div>
                          {cs.length > 1 && <h3 className="text-2xl font-semibold">{x.nombre}</h3>}
                          {dir && <p className="mt-3 flex items-start gap-2.5 text-xl"><MapPin className="mt-1 shrink-0 text-azul" aria-hidden /> {dir}</p>}
                          {(x.mapa_url || x.direccion) && <a className="boton boton-borde mt-5" target="_blank" rel="noreferrer" href={mapa(x)}>Cómo llegar</a>}
                        </div>
                        <dl className={cs.length > 1 ? 'mt-6' : 'self-start'}>
                          {resumenHorarios(hs.filter((h) => h.consultorio_id === x.id)).map((h) => (
                            <div key={h.dias} className="border-b border-encia py-4 first:border-t">
                              <dt className="text-tinta-2">{h.dias}</dt>
                              <dd className="font-titulo text-2xl font-semibold tabular-nums">{h.franjas}</dd>
                            </div>
                          ))}
                        </dl>
                      </article>
                    )
                  })}
                </div>
              </>
            )
          }
        }
        return <section key={s.id} id={s.tipo === 'texto' ? s.id : s.tipo} className={`scroll-mt-6 ${fondo}`}><div className="mx-auto max-w-6xl px-5 py-20 lg:py-28">{cuerpo()}</div></section>
      })}
    </Marco>
  )
}

function tieneContenido(s: Seccion, h: { wa: boolean; obras: number; servicios: number }) {
  switch (s.tipo) {
    case 'obras': return h.obras > 0
    case 'tratamientos': return h.servicios > 0
    case 'whatsapp': return h.wa
    case 'sobre': return !!(s.texto || s.imagen)
    case 'texto': return !!(s.titulo || s.texto || s.imagen)
    case 'galeria': return s.imagenes.length > 0
    case 'preguntas': return s.items.some((x) => x.p && x.r)
    case 'donde': return true
  }
}

// eslint-disable-next-line @next/next/no-img-element
const Foto = ({ id, className }: { id: number; className: string }) => <img src={`/api/imagen/${id}`} alt="" loading="lazy" className={className} />

function Charla({ obra }: { obra: string }) {
  const lineas: [boolean, string][] = [
    [true, 'Hola, quiero un turno'],
    [false, '¿Con qué obra social te atendés?'],
    [true, obra.replace(/ \(.*/, '')],
    [false, 'Horarios libres del jueves:\nMañana: 9:00, 10:30, 11:00\nTarde: 17:00, 18:30'],
    [true, '10:30'],
    [false, '¡Listo! Tu turno quedó confirmado. Te vamos a mandar un recordatorio antes.'],
  ]
  return (
    <figure className="mx-auto w-full max-w-md rounded-[28px] bg-encia p-5 sm:p-7" aria-label="Ejemplo de una charla con el asistente">
      <ol className="space-y-2.5">
        {lineas.map(([mio, t]) => (
          <li key={t} className={`w-fit max-w-[84%] whitespace-pre-line px-4 py-2.5 ${mio ? 'ml-auto rounded-[18px_18px_4px_18px] bg-azul text-white' : 'rounded-[18px_18px_18px_4px] bg-white'}`}>{t}</li>
        ))}
      </ol>
    </figure>
  )
}
