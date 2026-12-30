import type { Metadata } from 'next'
import { Marco } from '@/componentes/marco'
import { Reserva } from '@/componentes/reserva'
import { consultorios, obrasSociales, servicios } from '@/lib/catalogo'
import { esFecha, esHora } from '@/lib/fechas'
import { exigirInquilino } from '@/lib/inquilino'
import { enlaceWhatsApp } from '@/lib/telefono'
import { webPublicada } from '@/lib/web'
import { telefonoPublico, whatsappConectado } from '@/lib/whatsapp-publico'

export const metadata: Metadata = { title: 'Sacar turno' }

export default async function PaginaTurnos({ searchParams }: PageProps<'/turnos'>) {
  const { id: od } = await exigirInquilino()
  const p = await searchParams
  const [ss, os, cs, tel, avisa, web] = await Promise.all([
    servicios(od, true), obrasSociales(od, true), consultorios(od, true), telefonoPublico(od), whatsappConectado(od), webPublicada(od),
  ])
  const elegido = <T extends { id: number }>(xs: T[], v: unknown) => xs.find((x) => x.id === Number(v))?.id
  const hayHora = esFecha(p.fecha) && esHora(p.hora)
  return (
    <Marco od={od} web={web}>
    <div className="min-h-full bg-fondo">
      <div className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-5 sm:pt-14">
        <h1 className="text-4xl font-semibold sm:text-5xl">Sacá tu turno</h1>
        <Reserva
          servicios={ss} obras={os} consultorios={cs} avisaPorWhatsApp={avisa} whatsapp={tel && enlaceWhatsApp(tel, 'Hola, quiero sacar un turno')}
          inicial={{
            servicioId: elegido(ss, p.servicio), obraId: elegido(os, p.obra), consultorioId: cs.length === 1 ? cs[0].id : elegido(cs, p.consultorio),
            fecha: hayHora ? String(p.fecha) : undefined, hora: hayHora ? String(p.hora) : undefined,
          }}
        />
      </div>
    </div>
    </Marco>
  )
}
