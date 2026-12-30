import type { Metadata } from 'next'
import { ListaConsultorios } from '@/componentes/admin/lista-consultorios'
import { Encabezado } from '@/componentes/admin/piezas'
import { consultorios } from '@/lib/catalogo'
import { consultarUno } from '@/lib/db'
import { exigirSesion } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Consultorios' }

export default async function Pagina() {
  const { odontologo_id: od } = await exigirSesion()
  const [cs, o] = await Promise.all([consultorios(od), consultarUno<{ max: number }>('SELECT max_consultorios AS max FROM odontologos WHERE id = ?', [od])])
  const activos = cs.filter((c) => c.activo).length
  return (
    <>
      <Encabezado titulo="Consultorios" bajada={`Los lugares donde atendés. Usás ${activos} de ${o!.max} ${o!.max === 1 ? 'incluido' : 'incluidos'} en tu plan.`} />
      <ListaConsultorios items={cs} max={o!.max} />
    </>
  )
}
