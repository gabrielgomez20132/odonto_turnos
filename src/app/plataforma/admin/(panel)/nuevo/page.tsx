import type { Metadata } from 'next'
import { Encabezado } from '@/componentes/admin/piezas'
import { FormAlta } from '@/componentes/plataforma/form-alta'
import { dominioOdontologos } from '@/lib/dominios'
import { plataforma } from '@/lib/plataforma'
import { exigirAdministrador } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Dar de alta' }

export default async function Nuevo() {
  await exigirAdministrador()
  const p = await plataforma()
  return (
    <>
      <Encabezado titulo="Dar de alta un odontólogo" bajada="Arranca con una página lista, obras sociales, tratamientos y horarios de ejemplo. Después él cambia lo que quiera." />
      <FormAlta base={p.precio_base} adicional={p.precio_adicional} dominio={dominioOdontologos()} />
    </>
  )
}
