import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { activarFlujo, guardarFlujo, probarFlujo } from '@/app/admin/acciones-bot'
import { EditorFlujo } from '@/componentes/flujos/editor'
import { servicios } from '@/lib/catalogo'
import { flujo } from '@/lib/flujos'
import { exigirSesion } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Editar flujo', robots: { index: false } }

export default async function Pagina({ params }: { params: Promise<{ flujo: string }> }) {
  const { odontologo_id: od } = await exigirSesion()
  const id = Number((await params).flujo)
  const f = Number.isInteger(id) && id > 0 ? await flujo(od, id) : null
  if (!f) notFound()
  return <EditorFlujo flujo={f} servicios={(await servicios(od, true)).map((s) => s.nombre)} volver="/admin/bot" guardar={guardarFlujo} publicar={activarFlujo} probar={probarFlujo} />
}
