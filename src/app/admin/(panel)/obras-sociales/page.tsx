import type { Metadata } from 'next'
import { ListaEditable } from '@/componentes/admin/lista-editable'
import { Encabezado } from '@/componentes/admin/piezas'
import { obrasSociales } from '@/lib/catalogo'

export const metadata: Metadata = { title: 'Obras sociales' }

export default async function Pagina() {
  return (
    <>
      <Encabezado titulo="Obras sociales" bajada="Las encendidas aparecen en la web y en el bot. Los cambios se ven al instante." />
      <ListaEditable tipo="obras" items={await obrasSociales()} />
    </>
  )
}
