import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { activarFlujoDe, guardarFlujoDe, probarFlujoDe } from '@/app/plataforma/acciones-bot'
import { EditorFlujo } from '@/componentes/flujos/editor'
import { servicios } from '@/lib/catalogo'
import { flujo } from '@/lib/flujos'
import { odontologos } from '@/lib/plataforma'
import { exigirAdministrador } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Editar flujo', robots: { index: false } }

export default async function Pagina({ params }: { params: Promise<{ id: string; flujo: string }> }) {
  await exigirAdministrador()
  const p = await params
  const [od, id] = [Number(p.id), Number(p.flujo)]
  if (![od, id].every((x) => Number.isInteger(x) && x > 0)) notFound()
  const [f, [o]] = await Promise.all([flujo(od, id), odontologos(od)])
  if (!f || !o) notFound()
  return (
    <EditorFlujo flujo={f} de={o.nombre} servicios={(await servicios(od, true)).map((s) => s.nombre)} volver={`/admin/odontologos/${od}#bot`}
      guardar={guardarFlujoDe.bind(null, od)} publicar={activarFlujoDe.bind(null, od)} probar={probarFlujoDe.bind(null, od)} />
  )
}
