import Link from 'next/link'
import { IconoWhatsApp, Marca } from '@/componentes/marca'
import { configuracion } from '@/lib/catalogo'
import { enlaceWhatsApp, mostrarTelefono } from '@/lib/telefono'
import { telefonoPublico } from '@/lib/whatsapp-publico'

export default async function Layout({ children }: { children: React.ReactNode }) {
  const c = await configuracion()
  const tel = await telefonoPublico()
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#contenido" className="sr-only z-50 rounded-lg bg-white p-3 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Ir al contenido</a>
      <header className="bg-encia">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-4">
          <Link href="/" className="mr-auto flex items-center gap-2.5 font-titulo text-lg font-semibold leading-tight">
            <Marca className="size-9 shrink-0" />
            {c.nombre_consultorio}
          </Link>
          <nav className="hidden items-center gap-6 font-medium md:flex">
            <Link href="/#obras-sociales" className="underline-offset-4 hover:underline">Obras sociales</Link>
            <Link href="/#tratamientos" className="underline-offset-4 hover:underline">Tratamientos</Link>
            <Link href="/#donde" className="underline-offset-4 hover:underline">Dónde estamos</Link>
          </nav>
          <Link href="/turnos" className="boton boton-azul shrink-0 px-4 md:ml-4">Sacar turno</Link>
        </div>
      </header>
      <main id="contenido" className="flex-1">{children}</main>
      <footer className="bg-tinta text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-titulo text-xl font-semibold">{c.nombre_consultorio}</p>
            {c.nombre_profesional && <p className="mt-1 text-white/80">{c.nombre_profesional}{c.matricula && `, ${c.matricula}`}</p>}
            <p className="mt-1 text-white/80">{[c.direccion, c.localidad].filter(Boolean).join(', ')}</p>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {tel && <li><a className="flex items-center gap-2 underline-offset-4 hover:underline" href={enlaceWhatsApp(tel, 'Hola, quiero sacar un turno')}><IconoWhatsApp /> {mostrarTelefono(tel)}</a></li>}
            {c.email && <li><a className="underline-offset-4 hover:underline" href={`mailto:${c.email}`}>{c.email}</a></li>}
            {c.instagram && <li><a className="underline-offset-4 hover:underline" href={`https://instagram.com/${c.instagram.replace('@', '')}`}>@{c.instagram.replace('@', '')}</a></li>}
            <li><Link className="text-white/70 underline-offset-4 hover:underline" href="/admin">Soy el odontólogo</Link></li>
          </ul>
        </div>
      </footer>
    </div>
  )
}
