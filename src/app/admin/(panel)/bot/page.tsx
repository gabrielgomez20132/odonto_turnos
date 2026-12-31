import type { Metadata } from 'next'
import Link from 'next/link'
import { activarFlujo, crearFlujo, descargarFlujo, eliminarFlujo, importarFlujo, usarOriginal } from '@/app/admin/acciones-bot'
import { Encabezado } from '@/componentes/admin/piezas'
import { ListaFlujos } from '@/componentes/flujos/lista'
import { Respuestas } from '@/componentes/flujos/respuestas'
import { configuracion } from '@/lib/catalogo'
import { flujos, respuestas } from '@/lib/flujos'
import { exigirSesion } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Bot' }

export default async function Pagina() {
  const { odontologo_id: od } = await exigirSesion()
  const [fs, rs, c] = await Promise.all([flujos(od), respuestas(od), configuracion(od)])
  return (
    <>
      <Encabezado titulo="Flujos del bot" bajada="Cada flujo es una conversación que sigue el bot. Armalo con pasos unidos por flechas, probalo sin mandar nada y activá el que quieras usar." />
      {!c.bot_activo && <p className="mb-5 rounded-xl bg-encia-clara px-4 py-3">El bot está apagado: no contesta con ningún flujo. <Link href="/admin/whatsapp" className="font-medium text-azul underline underline-offset-4">Prenderlo en WhatsApp</Link></p>}
      <div className="space-y-8">
        <ListaFlujos flujos={fs} base="/admin/bot" acciones={{ crear: crearFlujo, importar: importarFlujo, activar: activarFlujo, original: usarOriginal, eliminar: eliminarFlujo, descargar: descargarFlujo }} />
        <Respuestas lista={rs} />
      </div>
    </>
  )
}
