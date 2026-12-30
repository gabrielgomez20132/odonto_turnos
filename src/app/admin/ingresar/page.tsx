import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { ingresar } from '@/app/admin/acciones-cuenta'
import { FormIngreso } from '@/componentes/admin/form-ingreso'
import { Marca } from '@/componentes/marca'
import { configuracion } from '@/lib/catalogo'
import { inquilinoActual } from '@/lib/inquilino'
import { usuarioActual } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Ingresar', robots: { index: false } }

export default async function Ingresar() {
  const i = await inquilinoActual()
  if (!i) notFound()
  if (await usuarioActual()) redirect('/admin')
  const c = await configuracion(i.id)
  return (
    <main className="grid min-h-dvh place-items-center bg-encia p-4">
      <div className="w-full max-w-md rounded-[32px_32px_20px_20px] bg-white p-7 sm:p-9">
        <Marca className="size-12" />
        <h1 className="mt-5 text-3xl font-semibold">Ingresá a tu agenda</h1>
        <p className="mt-2 text-tinta-2">{c.nombre_consultorio}</p>
        <FormIngreso accion={ingresar} />
        <p className="mt-5 text-sm text-tinta-2">¿Olvidaste tu contraseña? Pedile al administrador un enlace para elegir otra.</p>
      </div>
    </main>
  )
}
