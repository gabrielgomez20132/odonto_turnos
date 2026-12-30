import type { Metadata, Viewport } from 'next'
import { configuracion } from '@/lib/catalogo'
import './globals.css'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const c = await configuracion()
  const lugar = c.localidad ? ` en ${c.localidad}` : ''
  return {
    metadataBase: new URL(process.env.APP_URL || 'http://localhost:3000'),
    title: { default: `${c.nombre_consultorio}: turnos online`, template: `%s | ${c.nombre_consultorio}` },
    description: `Sacá tu turno con el odontólogo${lugar} desde la web o por WhatsApp. Mirá los horarios libres y las obras sociales.`,
    openGraph: { locale: 'es_AR', type: 'website' },
  }
}
export const viewport: Viewport = { themeColor: '#f5bab4' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  )
}
