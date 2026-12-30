import type { Metadata } from 'next'
import { salir } from '@/app/admin/acciones-cuenta'
import { Navegacion } from '@/componentes/admin/navegacion'
import { configuracion } from '@/lib/catalogo'
import { exigirSesion } from '@/lib/sesion'
import { whatsappConectado } from '@/lib/whatsapp-publico'

export const metadata: Metadata = { title: { default: 'Agenda', template: '%s | Backoffice' }, robots: { index: false } }

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const u = await exigirSesion()
  const [c, wa] = await Promise.all([configuracion(u.odontologo_id), whatsappConectado(u.odontologo_id)])
  return (
    <div className="min-h-dvh bg-fondo lg:grid lg:grid-cols-[15.5rem_1fr]">
      <Navegacion consultorio={c.nombre_consultorio} usuario={u.nombre} whatsapp={wa} salir={salir} />
      <main className="min-w-0 px-4 pb-28 pt-6 sm:px-8 lg:pb-12 lg:pt-9"><div className="mx-auto max-w-6xl">{children}</div></main>
    </div>
  )
}
