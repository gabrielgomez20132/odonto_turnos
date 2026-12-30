import type { Metadata } from 'next'
import { Bloqueos } from '@/componentes/admin/bloqueos'
import { EditorHorarios } from '@/componentes/admin/editor-horarios'
import { Encabezado } from '@/componentes/admin/piezas'
import { bloqueos, horarios } from '@/lib/catalogo'
import { hoy } from '@/lib/fechas'

export const metadata: Metadata = { title: 'Horarios' }

export default async function Pagina() {
  const [hs, bs] = await Promise.all([horarios(), bloqueos(hoy())])
  return (
    <>
      <Encabezado titulo="Horarios" bajada="Cuándo se pueden sacar turnos por la web y por WhatsApp." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2"><EditorHorarios inicial={hs} /><Bloqueos bloqueos={bs} hoy={hoy()} /></div>
    </>
  )
}
