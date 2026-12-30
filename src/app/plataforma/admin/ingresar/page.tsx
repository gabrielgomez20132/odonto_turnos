import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { crearAdministrador, ingresarAdmin } from '@/app/plataforma/acciones'
import { FormIngreso } from '@/componentes/admin/form-ingreso'
import { Marca } from '@/componentes/marca'
import { consultarUno } from '@/lib/db'
import { administradorActual } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Ingresar', robots: { index: false } }

export default async function Ingresar() {
  if (await administradorActual()) redirect('/admin')
  const hay = await consultarUno('SELECT id FROM administradores LIMIT 1')
  return (
    <main className="grid min-h-dvh place-items-center bg-tinta p-4">
      <div className="w-full max-w-md rounded-[32px_32px_20px_20px] bg-white p-7 sm:p-9">
        <Marca className="size-12" />
        <h1 className="mt-5 text-3xl font-semibold">{hay ? 'Administración' : 'Creá tu cuenta de administrador'}</h1>
        <p className="mt-2 text-tinta-2">{hay ? 'Altas, planes y pagos de los odontólogos. Si sos odontólogo, ingresá desde la dirección de tu página.' : 'Con ella das de alta a los odontólogos y manejás sus planes. Es la única.'}</p>
        <FormIngreso accion={hay ? ingresarAdmin : crearAdministrador} primera={!hay} />
      </div>
    </main>
  )
}
