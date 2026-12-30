import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormClaveNueva } from '@/componentes/admin/form-clave-nueva'
import { Marca } from '@/componentes/marca'
import { consultarUno } from '@/lib/db'
import { inquilinoActual } from '@/lib/inquilino'
import { hashToken } from '@/lib/sesion-token'

export const metadata: Metadata = { title: 'Elegí tu contraseña', robots: { index: false }, referrer: 'no-referrer' }

export default async function Clave({ params }: PageProps<'/admin/clave/[token]'>) {
  const i = await inquilinoActual()
  if (!i) notFound()
  const { token } = await params
  const u = await consultarUno<{ nombre: string; email: string }>(
    `SELECT u.nombre, u.email FROM enlaces_acceso e JOIN usuarios u ON u.id = e.usuario_id
     WHERE e.token_hash = ? AND e.expira_en > UTC_TIMESTAMP() AND u.odontologo_id = ?`, [hashToken(token), i.id])
  return (
    <main className="grid min-h-dvh place-items-center bg-encia p-4">
      <div className="w-full max-w-md rounded-[32px_32px_20px_20px] bg-white p-7 sm:p-9">
        <Marca className="size-12" />
        {u ? (
          <>
            <h1 className="mt-5 text-3xl font-semibold">Hola, {u.nombre}</h1>
            <p className="mt-2 text-tinta-2">Elegí una contraseña para entrar a tu agenda. La próxima vez ingresás con <strong className="text-tinta">{u.email}</strong> y esta contraseña.</p>
            <FormClaveNueva token={token} email={u.email} />
          </>
        ) : (
          <>
            <h1 className="mt-5 text-3xl font-semibold">Este enlace ya no sirve</h1>
            <p className="mt-2 text-tinta-2">Se usó una vez o pasaron más de 7 días. Pedile uno nuevo al administrador.</p>
            <a href="/admin/ingresar" className="boton boton-azul mt-6">Ir a ingresar</a>
          </>
        )}
      </div>
    </main>
  )
}
