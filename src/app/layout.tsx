import type { Metadata, Viewport } from 'next'
import { configuracion } from '@/lib/catalogo'
import { urlDe, urlPlataforma } from '@/lib/dominios'
import { inquilinoActual } from '@/lib/inquilino'
import { plataforma } from '@/lib/plataforma'
import './globals.css'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const i = await inquilinoActual()
  if (!i) {
    const { nombre } = await plataforma()
    return { metadataBase: new URL(urlPlataforma()), title: { default: nombre, template: `%s | ${nombre}` }, description: 'Turnos por la web y por WhatsApp para consultorios odontológicos.' }
  }
  const c = await configuracion(i.id)
  return {
    metadataBase: new URL(urlDe(i.slug)),
    title: { default: `${c.nombre_consultorio}: turnos online`, template: `%s | ${c.nombre_consultorio}` },
    description: `Sacá tu turno con ${c.nombre_profesional || c.nombre_consultorio} desde la web o por WhatsApp. Mirá los horarios libres y las obras sociales.`,
    openGraph: { locale: 'es_AR', type: 'website' },
  }
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  )
}
