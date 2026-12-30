import Link from 'next/link'
import { configuracion, consultorios } from '@/lib/catalogo'
import { enlaceWhatsApp, mostrarTelefono } from '@/lib/telefono'
import { variables, type TipoSeccion, type Web } from '@/lib/web-modelo'
import { telefonoPublico } from '@/lib/whatsapp-publico'
import { IconoWhatsApp, Marca } from './marca'

const MENU: [TipoSeccion, string][] = [['obras', 'Obras sociales'], ['tratamientos', 'Tratamientos'], ['donde', 'Dónde estamos']]

/** Encabezado, pie y colores de las páginas públicas de un odontólogo. */
export async function Marco({ od, web, children }: { od: number; web: Web; children: React.ReactNode }) {
  const [c, tel, cs] = await Promise.all([configuracion(od), telefonoPublico(od), consultorios(od, true)])
  const enlaces = MENU.filter(([t]) => web.secciones.some((s) => s.tipo === t && s.visible))
  return (
    <div className="flex min-h-dvh flex-col bg-white text-tinta" style={variables(web.paleta) as React.CSSProperties}>
      <a href="#contenido" className="sr-only z-50 rounded-lg bg-white p-3 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Ir al contenido</a>
      <header className="bg-encia">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-4">
          <Link href="/" className="mr-auto flex min-w-0 items-center gap-2.5 font-titulo text-lg font-semibold leading-tight">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {web.logo ? <img src={`/api/imagen/${web.logo}`} alt="" className="h-10 w-auto max-w-32 shrink-0 object-contain" /> : <Marca className="size-9 shrink-0" />}
            <span className="min-w-0">{c.nombre_consultorio}</span>
          </Link>
          <nav className="hidden items-center gap-6 font-medium md:flex">
            {enlaces.map(([t, n]) => <Link key={t} href={`/#${t}`} className="underline-offset-4 hover:underline">{n}</Link>)}
          </nav>
          <Link href="/turnos" className="boton boton-azul shrink-0 px-4 md:ml-4">Sacar turno</Link>
        </div>
      </header>
      <main id="contenido" className="flex-1">{children}</main>
      <footer className="bg-tinta text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-titulo text-xl font-semibold">{c.nombre_consultorio}</p>
            {(c.nombre_profesional !== c.nombre_consultorio || c.matricula) && (
              <p className="mt-1 text-white/80">{[c.nombre_profesional !== c.nombre_consultorio && c.nombre_profesional, c.matricula].filter(Boolean).join(', ')}</p>
            )}
            {cs.map((x) => <p key={x.id} className="mt-1 text-white/80">{[x.direccion, x.localidad].filter(Boolean).join(', ')}</p>)}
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
