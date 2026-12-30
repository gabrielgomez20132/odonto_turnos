import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { FormIngreso } from '@/componentes/admin/form-ingreso'
import { Marca } from '@/componentes/marca'
import { configuracion } from '@/lib/catalogo'
import { consultarUno } from '@/lib/db'
import { usuarioActual } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Ingresar' }

export default async function Ingresar() {
  if (await usuarioActual()) redirect('/admin')
  const [c, hay] = await Promise.all([configuracion(), consultarUno('SELECT id FROM usuarios LIMIT 1')])
  return (
    <main className="grid min-h-dvh place-items-center bg-encia p-4">
      <div className="w-full max-w-md rounded-[32px_32px_20px_20px] bg-white p-7 sm:p-9">
        <Marca className="size-12" />
        <h1 className="mt-5 text-3xl font-semibold">{hay ? 'Ingresá a tu agenda' : 'Creá tu cuenta'}</h1>
        <p className="mt-2 text-tinta-2">{hay ? c.nombre_consultorio : 'Es la única cuenta del consultorio. Con ella vas a ver los turnos y vincular WhatsApp.'}</p>
        <FormIngreso primera={!hay} />
      </div>
    </main>
  )
}
