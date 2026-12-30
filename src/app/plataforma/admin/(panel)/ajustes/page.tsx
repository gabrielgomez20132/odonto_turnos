import type { Metadata } from 'next'
import { Encabezado } from '@/componentes/admin/piezas'
import { FormClaveAdmin, FormPlataforma } from '@/componentes/plataforma/form-ajustes'
import { plataforma } from '@/lib/plataforma'
import { exigirAdministrador } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Ajustes' }

export default async function Ajustes() {
  await exigirAdministrador()
  return (
    <>
      <Encabezado titulo="Ajustes" />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2"><FormPlataforma p={await plataforma()} /><FormClaveAdmin /></div>
    </>
  )
}
