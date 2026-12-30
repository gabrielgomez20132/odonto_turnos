import { Plus } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormPaciente } from '@/componentes/admin/form-paciente'
import { Encabezado, Insignia } from '@/componentes/admin/piezas'
import { IconoWhatsApp } from '@/componentes/marca'
import { obrasSociales } from '@/lib/catalogo'
import { consultarUno } from '@/lib/db'
import { fechaNumerica } from '@/lib/fechas'
import { exigirSesion } from '@/lib/sesion'
import { enlaceWhatsApp } from '@/lib/telefono'
import type { Paciente } from '@/lib/tipos'
import { turnosDePaciente } from '@/lib/turnos'

export const metadata: Metadata = { title: 'Ficha del paciente' }

export default async function Ficha({ params }: PageProps<'/admin/pacientes/[id]'>) {
  const { odontologo_id: od } = await exigirSesion()
  const id = Number((await params).id)
  const p = Number.isInteger(id) ? await consultarUno<Paciente>('SELECT * FROM pacientes WHERE odontologo_id = ? AND id = ?', [od, id]) : null
  if (!p) notFound()
  const [ts, os] = await Promise.all([turnosDePaciente(od, id), obrasSociales(od)])
  return (
    <>
      <Encabezado titulo={p.nombre}>
        {p.telefono && <a className="boton boton-borde" target="_blank" rel="noreferrer" href={enlaceWhatsApp(p.telefono)}><IconoWhatsApp /> Escribirle</a>}
        <Link className="boton boton-azul" href={`/admin/turnos/nuevo?paciente=${p.id}`}><Plus className="size-5" aria-hidden /> Dar turno</Link>
      </Encabezado>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <FormPaciente p={p} obras={os} />
        <section className="rounded-2xl bg-white p-5 sm:p-7">
          <h2 className="mb-3 text-xl font-semibold">Turnos</h2>
          {!ts.length && <p className="text-tinta-2">Todavía no tuvo turnos.</p>}
          <ul>
            {ts.map((t) => (
              <li key={t.id} className="border-b border-linea last:border-0">
                <Link href={`/admin?fecha=${t.fecha}&turno=${t.id}`} className="flex items-start justify-between gap-3 py-3 hover:text-azul">
                  <span><span className="font-semibold tabular-nums">{fechaNumerica(t.fecha)}, {t.hora_inicio}</span><span className="block text-sm text-tinta-2">{t.servicio}, {t.obra_social}</span>
                    {t.nota_interna && <span className="mt-1 block whitespace-pre-line text-sm">{t.nota_interna}</span>}</span>
                  <Insignia t={t} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
