import { MapPin } from 'lucide-react'
import Link from 'next/link'
import { Boca } from '@/componentes/boca'
import { ConsultaObra } from '@/componentes/consulta-obra'
import { IconoWhatsApp } from '@/componentes/marca'
import { configuracion, horarios, obrasSociales, resumenHorarios, servicios } from '@/lib/catalogo'
import { disponibilidad } from '@/lib/disponibilidad'
import { duracion, hoy, sumarDias } from '@/lib/fechas'
import { enlaceWhatsApp } from '@/lib/telefono'
import { telefonoPublico } from '@/lib/whatsapp-publico'

const pesos = (n: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)

export default async function Inicio() {
  const [c, ss, os, hs, tel] = await Promise.all([configuracion(), servicios(true), obrasSociales(true), horarios(), telefonoPublico()])
  const corta = Math.min(...ss.map((s) => s.duracion_min), 60)
  const dias = (await disponibilidad(corta, hoy(), sumarDias(hoy(), c.anticipacion_max_dias)))
    .filter((d) => d.franjas.some((f) => f.libre)).slice(0, 12)
  const wa = tel && enlaceWhatsApp(tel, 'Hola, quiero sacar un turno')
  const dir = [c.direccion, c.localidad].filter(Boolean).join(', ')

  return (
    <>
      <section className="overflow-hidden bg-encia">
        <div className="mx-auto grid max-w-6xl items-center gap-x-10 gap-y-6 px-5 pb-12 pt-6 lg:grid-cols-[1fr_1.15fr] lg:pb-16 lg:pt-4">
          <div>
            <h1 className="text-[2.6rem] font-semibold leading-[1.08] tracking-[-0.028em] sm:text-6xl lg:text-[4.1rem]">
              {dias.length ? <>Cada diente es un horario. Elegí el tuyo.</> : <>Tu dentista, a un mensaje de distancia.</>}
            </h1>
            <p className="mt-5 max-w-[46ch] text-lg">
              {dias.length
                ? <>Los blancos están libres. Tocá uno y reservás tu turno{c.nombre_profesional && ` con ${c.nombre_profesional}`} en un minuto, sin llamar ni crear una cuenta.</>
                : <>En este momento no quedan horarios libres en la web. Escribinos y te avisamos cuando se libere uno.</>}
            </p>
            {wa && (
              <a href={wa} className="mt-6 inline-flex min-h-11 items-center gap-2.5 font-medium underline decoration-2 underline-offset-[6px] hover:text-azul-hondo">
                <IconoWhatsApp className="size-6" /> Prefiero sacarlo por WhatsApp
              </a>
            )}
          </div>
          {dias.length > 0 && <Boca dias={dias} />}
        </div>
      </section>

      <section id="obras-sociales" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 lg:py-28">
        <ConsultaObra obras={os} />
      </section>

      <section id="tratamientos" className="scroll-mt-6 bg-fondo">
        <div className="mx-auto max-w-6xl px-5 py-20 lg:py-28">
          <h2 className="text-4xl font-semibold sm:text-5xl">¿Qué necesitás hacerte?</h2>
          <p className="mt-4 max-w-[60ch] text-lg text-tinta-2">Si no estás seguro, sacá turno para una consulta y lo vemos en el sillón.</p>
          <ul className="mt-10 border-t-2 border-tinta">
            {ss.map((s) => (
              <li key={s.id} className="border-b border-linea">
                <Link href={`/turnos?servicio=${s.id}`} className="group grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[1.1fr_1.5fr_11.5rem] sm:items-baseline">
                  <span className="font-titulo text-2xl font-semibold group-hover:text-azul">{s.nombre}</span>
                  <span className="text-tinta-2">{s.descripcion}</span>
                  <span className="whitespace-nowrap sm:text-right">{s.precio ? <><span className="precio">{pesos(s.precio)}</span> </> : null}<span className="ml-1.5 text-sm tabular-nums">{duracion(s.duracion_min)}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {wa && (
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <h2 className="text-4xl font-semibold sm:text-5xl">También podés pedirlo por WhatsApp, a cualquier hora</h2>
            <p className="mt-5 max-w-[52ch] text-lg text-tinta-2">
              Escribí la palabra <strong className="text-tinta">turno</strong> y un asistente te muestra los horarios libres.
              Desde el mismo chat lo cambiás o lo cancelás. Si necesitás hablar con una persona, se lo pedís y listo.
            </p>
            <a href={wa} className="boton boton-azul mt-7 text-lg"><IconoWhatsApp /> Escribir por WhatsApp</a>
          </div>
          <Charla obra={os[0]?.nombre ?? 'Particular'} />
        </section>
      )}

      <section id="donde" className="scroll-mt-6 bg-encia-clara">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <h2 className="text-4xl font-semibold sm:text-5xl">Dónde y cuándo</h2>
            {dir && <p className="mt-6 flex items-start gap-2.5 text-xl"><MapPin className="mt-1 shrink-0 text-azul" aria-hidden /> {dir}</p>}
            {(c.mapa_url || c.direccion) && (
              <a className="boton boton-borde mt-6" target="_blank" rel="noreferrer"
                href={c.mapa_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dir)}`}>Cómo llegar</a>
            )}
            {c.presentacion && (
              <div className="mt-10 max-w-[60ch] border-t border-encia pt-8">
                {c.nombre_profesional && <h3 className="text-2xl font-semibold">{c.nombre_profesional}</h3>}
                {c.matricula && <p className="text-tinta-2">{c.matricula}</p>}
                <p className="mt-3 whitespace-pre-line text-lg">{c.presentacion}</p>
              </div>
            )}
          </div>
          <dl className="self-start">
            {resumenHorarios(hs).map((h) => (
              <div key={h.dias} className="border-b border-encia py-4 first:border-t">
                <dt className="text-tinta-2">{h.dias}</dt>
                <dd className="font-titulo text-2xl font-semibold tabular-nums">{h.franjas}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  )
}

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
