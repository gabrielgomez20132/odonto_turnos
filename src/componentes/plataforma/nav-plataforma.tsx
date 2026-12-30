'use client'

import Link from 'next/link'
import { useSelectedLayoutSegment } from 'next/navigation'
import { Marca } from '@/componentes/marca'

export function NavPlataforma({ nombre, salir }: { nombre: string; salir: () => Promise<void> }) {
  const s = useSelectedLayoutSegment()
  const enlace = (href: string, texto: string, activo: boolean) => (
    <Link href={href} aria-current={activo ? 'page' : undefined} className="grid min-h-10 place-items-center rounded-lg px-3 font-medium text-white/85 hover:bg-white/10 aria-[current=page]:bg-white aria-[current=page]:text-tinta">{texto}</Link>
  )
  return (
    <header className="bg-tinta text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-3 sm:px-6">
        <span className="mr-auto flex items-center gap-2.5 py-1 font-titulo font-semibold"><Marca className="size-8" /> {nombre}</span>
        <nav aria-label="Secciones" className="flex gap-1">{enlace('/admin', 'Odontólogos', s !== 'ajustes')}{enlace('/admin/ajustes', 'Ajustes', s === 'ajustes')}</nav>
        <form action={salir}><button className="min-h-10 rounded-lg px-3 text-white/75 hover:bg-white/10">Salir</button></form>
      </div>
    </header>
  )
}
