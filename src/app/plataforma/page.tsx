import Link from 'next/link'
import { IconoWhatsApp, Marca } from '@/componentes/marca'
import { plataforma } from '@/lib/plataforma'
import { enlaceWhatsApp } from '@/lib/telefono'

export default async function Portada() {
  const p = await plataforma()
  const datos: [string, string][] = [
    ['Una página propia', 'Cada odontólogo tiene su dirección, sus colores, sus fotos y sus precios. La cambia cuando quiere, sin pedirle nada a nadie.'],
    ['Turnos por WhatsApp', 'Un asistente responde desde el número del consultorio, muestra los horarios libres y manda el recordatorio.'],
    ['Una sola agenda', 'Lo que entra por la web, por WhatsApp o por teléfono queda junto, aunque atienda en más de un consultorio.'],
  ]
  return (
    <div className="flex min-h-dvh flex-col bg-encia">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-3 px-5 py-4">
        <span className="mr-auto flex items-center gap-2.5 font-titulo text-lg font-semibold"><Marca className="size-9" /> {p.nombre}</span>
        <Link href="/admin" className="boton hover:bg-white/50">Ingresar</Link>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-12 lg:pt-20">
        <h1 className="max-w-[15ch] text-[2.8rem] font-semibold leading-[1.06] tracking-[-0.028em] sm:text-7xl">Que sacar turno sea lo más fácil del consultorio.</h1>
        <p className="mt-6 max-w-[52ch] text-xl">Turnos por la web y por WhatsApp para odontólogos.</p>
        {p.telefono && <a href={enlaceWhatsApp(p.telefono, 'Hola, soy odontólogo y quiero información sobre el sistema de turnos')} className="boton boton-azul mt-8 px-7 text-lg"><IconoWhatsApp /> Pedir información</a>}
        <dl className="mt-20 grid gap-x-10 gap-y-8 border-t-2 border-tinta pt-8 md:grid-cols-3">
          {datos.map(([t, d]) => <div key={t}><dt className="font-titulo text-2xl font-semibold">{t}</dt><dd className="mt-2 text-lg">{d}</dd></div>)}
        </dl>
      </main>
    </div>
  )
}
