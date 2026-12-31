'use client'

import { CalendarDays, Clock, ExternalLink, IdCard, LogOut, MapPin, Menu, PanelsTopLeft, Settings, Smile, Users, Workflow, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { IconoWhatsApp, Marca } from '@/componentes/marca'

const ITEMS = [
  { href: '/admin', texto: 'Agenda', Icono: CalendarDays },
  { href: '/admin/pacientes', texto: 'Pacientes', Icono: Users },
  { href: '/admin/consultorios', texto: 'Consultorios', Icono: MapPin },
  { href: '/admin/horarios', texto: 'Horarios', Icono: Clock },
  { href: '/admin/obras-sociales', texto: 'Obras sociales', Icono: IdCard },
  { href: '/admin/tratamientos', texto: 'Tratamientos', Icono: Smile },
  { href: '/admin/pagina', texto: 'Mi página', Icono: PanelsTopLeft },
  { href: '/admin/whatsapp', texto: 'WhatsApp', Icono: IconoWhatsApp },
  { href: '/admin/bot', texto: 'Flujos del bot', Icono: Workflow },
  { href: '/admin/ajustes', texto: 'Ajustes', Icono: Settings },
]

export function Navegacion({ consultorio, usuario, whatsapp, salir }: { consultorio: string; usuario: string; whatsapp: boolean; salir: () => Promise<void> }) {
  const ruta = usePathname()
  const [abierto, setAbierto] = useState(false)
  useEffect(() => setAbierto(false), [ruta])
  const activa = (h: string) => (h === '/admin' ? ruta === h || ruta.startsWith('/admin/turnos') : ruta.startsWith(h))

  const enlace = ({ href, texto, Icono }: (typeof ITEMS)[number]) => (
    <li key={href}>
      <Link href={href} aria-current={activa(href) ? 'page' : undefined}
        className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium text-white/85 transition-colors hover:bg-white/10 aria-[current=page]:bg-white aria-[current=page]:text-tinta">
        <Icono className="size-5 shrink-0" aria-hidden /> {texto}
        {href === '/admin/whatsapp' && <span className={`ml-auto rounded-md px-1.5 text-xs font-medium ${whatsapp ? 'bg-verde-claro text-verde' : 'bg-encia text-tinta'}`}>{whatsapp ? 'Activo' : 'Apagado'}</span>}
      </Link>
    </li>
  )
  return (
    <>
      <header className="sticky top-0 z-30 flex items-center gap-2.5 bg-tinta px-4 py-2.5 text-white lg:hidden">
        <Marca className="size-8" />
        <span className="mr-auto truncate font-titulo font-semibold">{consultorio}</span>
        <button type="button" className="grid size-11 place-items-center" aria-expanded={abierto} aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setAbierto(!abierto)}>{abierto ? <X /> : <Menu />}</button>
      </header>
      <aside className={`${abierto ? 'fixed inset-x-0 bottom-0 top-16 z-30 flex' : 'hidden'} flex-col overflow-y-auto bg-tinta p-4 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh`}>
        <Link href="/admin" className="mb-7 mt-2 hidden items-center gap-2.5 px-1 font-titulo font-semibold leading-tight lg:flex"><Marca className="size-9 shrink-0" /> {consultorio}</Link>
        <nav aria-label="Secciones"><ul className="space-y-1">{ITEMS.map(enlace)}</ul></nav>
        <div className="mt-auto space-y-1 border-t border-white/15 pt-4 text-sm">
          <p className="truncate px-3 pb-1 text-white/65">{usuario}</p>
          <a href="/" target="_blank" className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-white/85 hover:bg-white/10"><ExternalLink className="size-4" aria-hidden /> Ver la web</a>
          <form action={salir}><button className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-white/85 hover:bg-white/10"><LogOut className="size-4" aria-hidden /> Salir</button></form>
        </div>
      </aside>
    </>
  )
}
