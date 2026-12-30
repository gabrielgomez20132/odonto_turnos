import { CalendarPlus, MapPin } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AccionesTurno } from '@/componentes/acciones-turno'
import { IconoWhatsApp } from '@/componentes/marca'
import { Marco } from '@/componentes/marco'
import { configuracion } from '@/lib/catalogo'
import { DIAS, diaSemana, faltanMinutos, MESES } from '@/lib/fechas'
import { exigirInquilino } from '@/lib/inquilino'
import { enlaceWhatsApp } from '@/lib/telefono'
import { turnoPorToken } from '@/lib/turnos'
import { webPublicada } from '@/lib/web'
import { telefonoPublico, whatsappConectado } from '@/lib/whatsapp-publico'

export const metadata: Metadata = { title: 'Tu turno', robots: { index: false } }

export default async function PaginaTurno({ params, searchParams }: PageProps<'/turno/[token]'>) {
  const { id: od } = await exigirInquilino()
  const t = await turnoPorToken(od, (await params).token)
  if (!t) notFound()
  const nuevo = (await searchParams).nuevo === '1'
  const [c, tel, avisa, web] = await Promise.all([configuracion(od), telefonoPublico(od), whatsappConectado(od), webPublicada(od)])
  const falta = faltanMinutos(t.fecha, t.hora_inicio)
  const activo = (t.estado === 'pendiente' || t.estado === 'confirmado') && falta > 0
  const aTiempo = falta >= c.cancelacion_min_horas * 60
  const nombre = t.paciente.split(' ')[0]
  const [, m, d] = t.fecha.split('-').map(Number)
  const dir = [t.direccion, t.localidad].filter(Boolean).join(', ')

  const titulo = t.estado === 'cancelado' ? 'Este turno está cancelado'
    : !activo ? 'Este turno ya pasó'
    : t.estado === 'pendiente' ? `Recibimos tu pedido, ${nombre}`
    : nuevo ? `Listo, ${nombre}. Te esperamos.` : `Tu turno, ${nombre}`
  const bajada = t.estado === 'cancelado' ? 'El horario quedó libre para otra persona.'
    : !activo ? 'Si necesitás volver, sacá uno nuevo.'
    : t.estado === 'pendiente' ? `Falta que el consultorio lo confirme. ${avisa ? 'Te avisamos por WhatsApp.' : 'Volvé a esta página para ver si ya está.'}`
    : nuevo ? `${avisa ? 'Te mandamos la confirmación por WhatsApp. ' : ''}Guardá esta página: desde acá podés cambiarlo o cancelarlo.` : 'Está confirmado.'

  return (
    <Marco od={od} web={web}>
    <div className="min-h-full bg-encia">
      <div className="mx-auto max-w-2xl px-4 pb-20 pt-8 sm:px-5 sm:pt-12">
        <h1 className="text-4xl font-semibold sm:text-5xl">{titulo}</h1>
        <p className="mt-3 text-lg">{bajada}</p>

        <article className={`mt-8 rounded-[32px_32px_20px_20px] bg-white p-6 sm:p-9 ${activo ? '' : 'opacity-75'}`}>
          <div className={`flex items-end gap-5 ${t.estado === 'cancelado' ? 'line-through decoration-rojo decoration-4' : ''}`}>
            <p className="font-titulo text-[5.5rem] font-semibold leading-[0.8] tracking-[-0.055em] text-azul sm:text-[7rem]">{d}</p>
            <p className="font-titulo text-xl font-semibold leading-tight sm:text-3xl">
              de {MESES[m - 1]}<br />{DIAS[diaSemana(t.fecha)]}, {t.hora_inicio.replace(/^0/, '')} hs
            </p>
          </div>
          <dl className="mt-8 grid gap-x-8 gap-y-4 border-t border-linea pt-6 sm:grid-cols-2">
            <Dato t="Paciente">{t.paciente}</Dato>
            <Dato t="Tratamiento">{t.servicio}</Dato>
            <Dato t="Obra social">{t.obra_social}</Dato>
            {c.nombre_profesional && <Dato t="Profesional">{c.nombre_profesional}</Dato>}
            {(dir || c.consultorios > 1) && <Dato t={c.consultorios > 1 ? t.consultorio : 'Dirección'} ancho>{dir || 'Consultá la dirección por WhatsApp'}</Dato>}
          </dl>
          {activo && t.indicaciones && <p className="mt-6 rounded-xl bg-encia-clara px-4 py-3">{t.indicaciones}</p>}
          {activo && (
            <div className="mt-6 flex flex-wrap gap-2.5">
              <a className="boton boton-azul" href={`/turno/${t.token}/calendario`}><CalendarPlus className="size-5" aria-hidden /> Agregar al calendario</a>
              {dir && <a className="boton boton-borde" target="_blank" rel="noreferrer" href={t.mapa_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dir)}`}><MapPin className="size-5" aria-hidden /> Cómo llegar</a>}
            </div>
          )}
        </article>

        {activo && aTiempo && <AccionesTurno token={t.token} />}
        {activo && !aTiempo && (
          <p className="mt-6">Falta menos de {c.cancelacion_min_horas} h, así que ya no se puede cambiar desde acá.
            {tel && <> <a className="inline-flex items-center gap-1.5 font-medium underline underline-offset-4" href={enlaceWhatsApp(tel, `Hola, tengo turno hoy a las ${t.hora_inicio} a nombre de ${t.paciente}`)}><IconoWhatsApp /> Avisanos por WhatsApp</a>.</>}
          </p>
        )}
        {!activo && <Link href="/turnos" className="boton boton-azul mt-6 text-lg">Sacar otro turno</Link>}
      </div>
    </div>
    </Marco>
  )
}

const Dato = ({ t, ancho, children }: { t: string; ancho?: boolean; children: React.ReactNode }) => (
  <div className={ancho ? 'sm:col-span-2' : ''}><dt className="text-sm text-tinta-2">{t}</dt><dd className="text-lg font-semibold leading-snug">{children}</dd></div>
)
