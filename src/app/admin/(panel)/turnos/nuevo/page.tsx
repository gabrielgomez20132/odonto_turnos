import type { Metadata } from 'next'
import { FormTurno } from '@/componentes/admin/form-turno'
import { Encabezado } from '@/componentes/admin/piezas'
import { obrasSociales, servicios } from '@/lib/catalogo'
import { consultarUno } from '@/lib/db'
import { esFecha, esHora, hoy } from '@/lib/fechas'
import type { Paciente } from '@/lib/tipos'

export const metadata: Metadata = { title: 'Nuevo turno' }

export default async function NuevoTurno({ searchParams }: PageProps<'/admin/turnos/nuevo'>) {
  const p = await searchParams
  const [ss, os, paciente] = await Promise.all([
    servicios(true), obrasSociales(true),
    p.paciente ? consultarUno<Paciente>('SELECT id, nombre, dni, telefono, obra_social_id FROM pacientes WHERE id = ?', [Number(p.paciente)]) : null,
  ])
  return (
    <>
      <Encabezado titulo="Nuevo turno" />
      <FormTurno servicios={ss} obras={os} paciente={paciente} fecha={esFecha(p.fecha) ? p.fecha : hoy()} hora={esHora(p.hora) ? p.hora : ''} />
    </>
  )
}
