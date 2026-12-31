'use client'

import Link from 'next/link'
import { guardarBot } from '@/app/admin/acciones'
import { Campo } from '@/componentes/reserva'
import type { Configuracion } from '@/lib/tipos'
import { Mensaje } from './piezas'
import { useForm } from './use-form'

export function FormBot({ c, conFlujo }: { c: Configuracion; conFlujo: boolean }) {
  const { form, campo, error, estado, guardando } = useForm(guardarBot)
  return (
    <form {...form} className="space-y-6 rounded-2xl bg-white p-5 sm:p-7">
      <h2 className="text-xl font-semibold">Cómo responde</h2>
      <Casilla n="bot_activo" v={c.bot_activo} t="Responder mensajes" d="Si lo apagás, los avisos y recordatorios siguen saliendo." />
      <fieldset>
        <legend className="etiqueta">¿Cuándo contesta?</legend>
        <div className="space-y-2">
          {([['palabras', 'Solo si nombran un turno', 'Ignora los mensajes que no hablen de turnos, obras sociales o el consultorio. Es lo mejor si usás el mismo número con familia y amigos.'],
            ['siempre', 'A cualquiera que escriba', 'Manda el menú ante cualquier mensaje. Es lo mejor si el número es solo del consultorio.']] as const).map(([v, t, d]) => (
            <label key={v} className="flex items-start gap-3 rounded-xl border-2 border-linea p-3.5 has-checked:border-azul has-checked:bg-azul-claro">
              <input type="radio" name="bot_modo" value={v} defaultChecked={c.bot_modo === v} className="mt-1 size-4 shrink-0 accent-azul" />
              <span><span className="font-semibold">{t}</span><span className="block text-sm text-tinta-2">{d}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <Campo id="bot_saludo" etiqueta="Saludo" ayuda={conFlujo ? 'Ahora no se usa: tenés un flujo propio activo y el saludo sale de ahí.' : 'Después del saludo va el menú con las opciones.'} opcional error={error('bot_saludo')}>
        <textarea {...campo('bot_saludo', c.bot_saludo)} className="campo min-h-20" placeholder={`Hola, soy el asistente de turnos de ${c.nombre_consultorio}.`} />
      </Campo>
      <p className="rounded-xl bg-azul-claro px-4 py-3">¿Querés cambiar el menú, sumar preguntas o respuestas? <Link href="/admin/bot" className="font-medium text-azul underline underline-offset-4">Armá tu propio flujo</Link></p>
      <Campo id="bot_pausa_horas" etiqueta="Si contestás vos, el bot se calla en ese chat por (horas)" ayuda="Así no interrumpe cuando estás hablando con un paciente." error={error('bot_pausa_horas')}><input type="number" min={0} max={72} {...campo('bot_pausa_horas', c.bot_pausa_horas)} /></Campo>
      <div className="border-t border-linea pt-6">
        <Casilla n="recordatorio_activo" v={c.recordatorio_activo} t="Mandar recordatorio antes del turno" d="El paciente responde “confirmo” o “cancelo” y lo ves en la agenda. Sale entre las 8 y las 21." />
      </div>
      <Campo id="recordatorio_horas" etiqueta="Cuántas horas antes" error={error('recordatorio_horas')}><input type="number" min={2} max={72} {...campo('recordatorio_horas', c.recordatorio_horas)} /></Campo>
      <Mensaje e={estado} />
      <button className="boton boton-azul" disabled={guardando}>Guardar cambios</button>
    </form>
  )
}

export const Casilla = ({ n, v, t, d }: { n: string; v: boolean; t: string; d?: string }) => (
  <label className="flex items-start gap-3"><input type="checkbox" name={n} defaultChecked={v} className="mt-0.5 size-5 shrink-0 accent-azul" /><span><span className="font-semibold">{t}</span>{d && <span className="block text-sm text-tinta-2">{d}</span>}</span></label>
)
