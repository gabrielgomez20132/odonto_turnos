import type { Metadata } from 'next'
import { FormTurno } from '@/componentes/admin/form-turno'
import { Encabezado } from '@/componentes/admin/piezas'
import { consultorios, obrasSociales, servicios } from '@/lib/catalogo'
import { consultarUno } from '@/lib/db'
import { esFecha, esHora, hoy } from '@/lib/fechas'
import { exigirSesion } from '@/lib/sesion'
import type { Paciente } from '@/lib/tipos'

export const metadata: Metadata = { title: 'Nuevo turno' }

export default async function NuevoTurno({ searchParams }: PageProps<'/admin/turnos/nuevo'>) {
  const { odontologo_id: od } = await exigirSesion()
  const p = await searchParams
  const [ss, os, cs, paciente] = await Promise.all([
    servicios(od, true), obrasSociales(od, true), consultorios(od, true),
    p.paciente ? consultarUno<Paciente>('SELECT id, nombre, dni, telefono, obra_social_id FROM pacientes WHERE odontologo_id = ? AND id = ?', [od, Number(p.paciente)]) : null,
  ])
  return (
    <>
      <Encabezado titulo="Nuevo turno" />
      <FormTurno consultorios={cs} consultorio={Number(p.consultorio) || undefined} servicios={ss} obras={os} paciente={paciente} fecha={esFecha(p.fecha) ? p.fecha : hoy()} hora={esHora(p.hora) ? p.hora : ''} />
    </>
  )
}
