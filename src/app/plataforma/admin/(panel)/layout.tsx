import type { Metadata } from 'next'
import { salirAdmin } from '@/app/plataforma/acciones'
import { NavPlataforma } from '@/componentes/plataforma/nav-plataforma'
import { plataforma } from '@/lib/plataforma'
import { exigirAdministrador } from '@/lib/sesion'

export const metadata: Metadata = { title: { default: 'Odontólogos', template: '%s | Administración' }, robots: { index: false } }

export default async function Layout({ children }: { children: React.ReactNode }) {
  await exigirAdministrador()
  return (
    <div className="min-h-dvh bg-fondo">
      <NavPlataforma nombre={(await plataforma()).nombre} salir={salirAdmin} />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6">{children}</main>
    </div>
  )
}
