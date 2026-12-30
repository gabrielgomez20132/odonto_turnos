import type { Metadata } from 'next'
import { ListaEditable } from '@/componentes/admin/lista-editable'
import { Encabezado } from '@/componentes/admin/piezas'
import { obrasSociales } from '@/lib/catalogo'
import { exigirSesion } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Obras sociales' }

export default async function Pagina() {
  const { odontologo_id: od } = await exigirSesion()
  return (
    <>
      <Encabezado titulo="Obras sociales" bajada="Las encendidas aparecen en la web y en el bot. Los cambios se ven al instante." />
      <ListaEditable tipo="obras" items={await obrasSociales(od)} />
    </>
  )
}
