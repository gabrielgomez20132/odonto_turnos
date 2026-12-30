'use client'

import { guardarConsultorio, guardarReglas } from '@/app/admin/acciones'
import { cambiarClave } from '@/app/admin/acciones-cuenta'
import { Campo } from '@/componentes/reserva'
import { mostrarTelefono } from '@/lib/telefono'
import type { Configuracion } from '@/lib/tipos'
import { Casilla } from './form-bot'
import { Mensaje } from './piezas'
import { useForm } from './use-form'

const caja = 'grid gap-x-4 gap-y-5 rounded-2xl bg-white p-5 sm:p-7'

export function FormConsultorio({ c }: { c: Configuracion }) {
  const { form, campo, error, estado, guardando } = useForm(guardarConsultorio)
  return (
    <form {...form} className={`${caja} sm:grid-cols-2`}>
      <h2 className="text-xl font-semibold sm:col-span-2">El consultorio</h2>
      <Campo id="nombre_consultorio" etiqueta="Nombre del consultorio" error={error('nombre_consultorio')} ancho><input {...campo('nombre_consultorio', c.nombre_consultorio)} /></Campo>
      <Campo id="nombre_profesional" etiqueta="Profesional" error={error('nombre_profesional')}><input {...campo('nombre_profesional', c.nombre_profesional)} placeholder="Dra. Ana Pérez" /></Campo>
      <Campo id="matricula" etiqueta="Matrícula" error={error('matricula')}><input {...campo('matricula', c.matricula)} placeholder="M.P. 1234" /></Campo>
      <Campo id="presentacion" etiqueta="Presentación" ayuda="Dos o tres líneas: formación, experiencia, cómo trabajás." opcional ancho><textarea {...campo('presentacion', c.presentacion)} className="campo min-h-28" /></Campo>
      <Campo id="direccion" etiqueta="Dirección" error={error('direccion')}><input {...campo('direccion', c.direccion)} placeholder="Calle y número, piso" /></Campo>
      <Campo id="localidad" etiqueta="Localidad" error={error('localidad')}><input {...campo('localidad', c.localidad)} /></Campo>
      <Campo id="mapa_url" etiqueta="Enlace de Google Maps" ayuda="En Google Maps: Compartir, Copiar enlace. Si no lo ponés, buscamos por la dirección." opcional error={error('mapa_url')} ancho><input type="url" {...campo('mapa_url', c.mapa_url)} /></Campo>
      <Campo id="telefono" etiqueta="WhatsApp que se muestra" ayuda="Mientras el bot esté conectado, usamos el número vinculado." error={error('telefono')}><input type="tel" {...campo('telefono', mostrarTelefono(c.telefono))} /></Campo>
      <Campo id="instagram" etiqueta="Instagram" opcional error={error('instagram')}><input {...campo('instagram', c.instagram)} placeholder="@consultorio" /></Campo>
      <Campo id="email" etiqueta="Correo" opcional error={error('email')} ancho><input type="email" {...campo('email', c.email)} /></Campo>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2"><button className="boton boton-azul" disabled={guardando}>Guardar datos</button><Mensaje e={estado} /></div>
    </form>
  )
}

export function FormReglas({ c }: { c: Configuracion }) {
  const { form, campo, error, estado, guardando } = useForm(guardarReglas)
  const n = (k: keyof Configuracion, etiqueta: string, ayuda?: string) => <Campo id={k} etiqueta={etiqueta} ayuda={ayuda} error={error(k)}><input type="number" min={0} {...campo(k, c[k] as number)} /></Campo>
  return (
    <form {...form} className={caja}>
      <h2 className="text-xl font-semibold">Reglas de los turnos</h2>
      <Casilla n="confirmacion_automatica" v={c.confirmacion_automatica} t="Confirmar los turnos automáticamente" d="Si lo apagás, cada pedido queda esperando que lo confirmes en la agenda. El horario se reserva igual." />
      {n('intervalo_min', 'Ofrecer un horario cada (minutos)')}
      {n('anticipacion_min_horas', 'Anticipación mínima para sacar turno (horas)')}
      {n('anticipacion_max_dias', 'Hasta cuántos días adelante se puede sacar')}
      {n('cancelacion_min_horas', 'Hasta cuántas horas antes pueden cambiar o cancelar')}
      {n('max_turnos_paciente', 'Turnos pendientes por paciente, como máximo')}
      <Mensaje e={estado} />
      <button className="boton boton-azul justify-self-start" disabled={guardando}>Guardar reglas</button>
    </form>
  )
}

export function FormClave() {
  const { form, campo, estado, guardando } = useForm(cambiarClave)
  return (
    <form key={estado?.ok} {...form} className={caja}>
      <h2 className="text-xl font-semibold">Contraseña</h2>
      <Campo id="actual" etiqueta="Contraseña actual"><input type="password" autoComplete="current-password" {...campo('actual', '')} /></Campo>
      <Campo id="nueva" etiqueta="Contraseña nueva" ayuda="Al menos 8 caracteres."><input type="password" autoComplete="new-password" {...campo('nueva', '')} /></Campo>
      <Mensaje e={estado} />
      <button className="boton boton-borde justify-self-start" disabled={guardando}>Cambiar contraseña</button>
    </form>
  )
}
