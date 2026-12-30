import type { Metadata } from 'next'
import { EditorWeb } from '@/componentes/admin/editor-web'
import { configuracion } from '@/lib/catalogo'
import { urlDe } from '@/lib/dominios'
import { exigirSesion } from '@/lib/sesion'
import { webBorrador } from '@/lib/web'

export const metadata: Metadata = { title: 'Mi página' }

export default async function Pagina() {
  const { odontologo_id: od } = await exigirSesion()
  const [{ web, pendiente }, c] = await Promise.all([webBorrador(od), configuracion(od)])
  return <EditorWeb inicial={web} pendiente={pendiente} url={urlDe(c.slug)} profesional={c.nombre_profesional} />
}
