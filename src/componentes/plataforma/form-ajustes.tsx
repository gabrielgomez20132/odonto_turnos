'use client'

import { cambiarClaveAdmin, guardarPlataforma } from '@/app/plataforma/acciones'
import { Mensaje } from '@/componentes/admin/piezas'
import { useForm } from '@/componentes/admin/use-form'
import { Campo } from '@/componentes/reserva'
import type { Plataforma } from '@/lib/plataforma'
import { mostrarTelefono } from '@/lib/telefono'

const caja = 'grid gap-5 rounded-2xl bg-white p-5 sm:p-7'

export function FormPlataforma({ p }: { p: Plataforma }) {
  const { form, campo, error, estado, guardando } = useForm(guardarPlataforma)
  return (
    <form {...form} className={caja}>
      <h2 className="text-xl font-semibold">Precios y contacto</h2>
      <Campo id="precio_base" etiqueta="Precio por mes con 1 consultorio" error={error('precio_base')}><input inputMode="numeric" {...campo('precio_base', p.precio_base)} /></Campo>
      <Campo id="precio_adicional" etiqueta="Por cada consultorio adicional" ayuda={`Con 3 consultorios hoy sería $ ${(p.precio_base + 2 * p.precio_adicional).toLocaleString('es-AR')}. En cada alta lo podés cambiar.`} error={error('precio_adicional')}><input inputMode="numeric" {...campo('precio_adicional', p.precio_adicional)} /></Campo>
      <Campo id="nombre" etiqueta="Nombre del sistema" ayuda="Se ve en la página principal." error={error('nombre')}><input {...campo('nombre', p.nombre)} /></Campo>
      <Campo id="telefono" etiqueta="Tu WhatsApp" ayuda="Si lo cargás, aparece un botón para que otros odontólogos te escriban." opcional error={error('telefono')}><input type="tel" {...campo('telefono', mostrarTelefono(p.telefono))} /></Campo>
      <Mensaje e={estado} />
      <button className="boton boton-azul justify-self-start" disabled={guardando}>Guardar</button>
    </form>
  )
}

export function FormClaveAdmin() {
  const { form, campo, estado, guardando } = useForm(cambiarClaveAdmin)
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
