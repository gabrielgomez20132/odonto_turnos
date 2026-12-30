'use client'

import { guardarPaciente } from '@/app/admin/acciones'
import { Campo } from '@/componentes/reserva'
import { mostrarTelefono } from '@/lib/telefono'
import type { ObraSocial, Paciente } from '@/lib/tipos'
import { Mensaje } from './piezas'
import { useForm } from './use-form'

export function FormPaciente({ p, obras }: { p: Paciente; obras: ObraSocial[] }) {
  const { form, campo, error, estado, guardando } = useForm(guardarPaciente.bind(null, p.id))
  return (
    <form {...form} className="grid gap-4 rounded-2xl bg-white p-5 sm:grid-cols-2 sm:p-7">
      <Campo id="nombre" etiqueta="Nombre y apellido" error={error('nombre')} ancho><input {...campo('nombre', p.nombre)} /></Campo>
      <Campo id="dni" etiqueta="DNI" error={error('dni')}><input inputMode="numeric" {...campo('dni', p.dni)} /></Campo>
      <Campo id="telefono" etiqueta="Celular" error={error('telefono')}><input type="tel" {...campo('telefono', mostrarTelefono(p.telefono))} /></Campo>
      <Campo id="email" etiqueta="Correo" error={error('email')}><input type="email" {...campo('email', p.email)} /></Campo>
      <Campo id="fecha_nacimiento" etiqueta="Fecha de nacimiento" error={error('fecha_nacimiento')}><input type="date" {...campo('fecha_nacimiento', p.fecha_nacimiento)} /></Campo>
      <Campo id="obra_social_id" etiqueta="Obra social"><select {...campo('obra_social_id', p.obra_social_id)}><option value="">Sin cargar</option>{obras.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}</select></Campo>
      <Campo id="nro_credencial" etiqueta="Número de credencial"><input {...campo('nro_credencial', p.nro_credencial)} /></Campo>
      <Campo id="notas" etiqueta="Notas privadas" ayuda="Alergias, medicación, antecedentes. El paciente no las ve." ancho><textarea {...campo('notas', p.notas)} className="campo min-h-36" /></Campo>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2"><button className="boton boton-azul" disabled={guardando}>Guardar ficha</button><Mensaje e={estado} /></div>
    </form>
  )
}
