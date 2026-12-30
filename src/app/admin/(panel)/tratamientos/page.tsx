import type { Metadata } from 'next'
import { ListaEditable } from '@/componentes/admin/lista-editable'
import { Encabezado } from '@/componentes/admin/piezas'
import { servicios } from '@/lib/catalogo'
import { exigirSesion } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Tratamientos' }

export default async function Pagina() {
  const { odontologo_id: od } = await exigirSesion()
  return (
    <>
      <Encabezado titulo="Tratamientos" bajada="La duración define cuánto lugar ocupa cada turno: un conducto de 1 h 30 min nunca se ofrece donde solo entra media hora." />
      <ListaEditable tipo="servicios" items={await servicios(od)} />
    </>
  )
}
