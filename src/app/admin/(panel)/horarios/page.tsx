import type { Metadata } from 'next'
import Link from 'next/link'
import { Bloqueos } from '@/componentes/admin/bloqueos'
import { EditorHorarios } from '@/componentes/admin/editor-horarios'
import { Encabezado } from '@/componentes/admin/piezas'
import { bloqueos, consultorios, horarios } from '@/lib/catalogo'
import { hoy } from '@/lib/fechas'
import { exigirSesion } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Horarios' }

export default async function Pagina({ searchParams }: PageProps<'/admin/horarios'>) {
  const { odontologo_id: od } = await exigirSesion()
  const pedido = Number((await searchParams).consultorio)
  const cs = await consultorios(od, true)
  const actual = cs.find((c) => c.id === pedido) ?? cs[0]
  const [hs, bs] = await Promise.all([horarios(od, actual.id), bloqueos(od, hoy())])
  return (
    <>
      <Encabezado titulo="Horarios" bajada="Cuándo se pueden sacar turnos por la web y por WhatsApp." />
      {cs.length > 1 && (
        <nav aria-label="Consultorio" className="mb-5 flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-linea bg-white p-1 font-medium">
          {cs.map((c) => <Link key={c.id} href={`/admin/horarios?consultorio=${c.id}`} aria-current={c.id === actual.id ? 'true' : undefined} className="grid min-h-9 place-items-center rounded-lg px-3.5 hover:text-azul aria-[current]:bg-tinta aria-[current]:text-white">{c.nombre}</Link>)}
        </nav>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2"><EditorHorarios key={actual.id} consultorioId={actual.id} inicial={hs} /><Bloqueos bloqueos={bs} hoy={hoy()} consultorios={cs} /></div>
    </>
  )
}
