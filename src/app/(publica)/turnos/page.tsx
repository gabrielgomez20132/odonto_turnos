import type { Metadata } from 'next'
import { Reserva } from '@/componentes/reserva'
import { obrasSociales, servicios } from '@/lib/catalogo'
import { esFecha, esHora } from '@/lib/fechas'
import { enlaceWhatsApp } from '@/lib/telefono'
import { telefonoPublico, whatsappConectado } from '@/lib/whatsapp-publico'

export const metadata: Metadata = { title: 'Sacar turno' }

export default async function PaginaTurnos({ searchParams }: PageProps<'/turnos'>) {
  const p = await searchParams
  const [ss, os, tel, avisa] = await Promise.all([servicios(true), obrasSociales(true), telefonoPublico(), whatsappConectado()])
  const elegido = <T extends { id: number }>(xs: T[], v: unknown) => xs.find((x) => x.id === Number(v))?.id
  const hayHora = esFecha(p.fecha) && esHora(p.hora)
  return (
    <div className="bg-fondo">
      <div className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-5 sm:pt-14">
        <h1 className="text-4xl font-semibold sm:text-5xl">Sacá tu turno</h1>
        <Reserva
          servicios={ss} obras={os} avisaPorWhatsApp={avisa} whatsapp={tel && enlaceWhatsApp(tel, 'Hola, quiero sacar un turno')}
          inicial={{
            servicioId: elegido(ss, p.servicio), obraId: elegido(os, p.obra),
            fecha: hayHora ? String(p.fecha) : undefined, hora: hayHora ? String(p.hora) : undefined,
          }}
        />
      </div>
    </div>
  )
}
