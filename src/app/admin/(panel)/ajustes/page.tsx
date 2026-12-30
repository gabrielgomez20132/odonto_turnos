import type { Metadata } from 'next'
import { FormClave, FormConsultorio, FormReglas } from '@/componentes/admin/form-ajustes'
import { Encabezado } from '@/componentes/admin/piezas'
import { configuracion } from '@/lib/catalogo'
import { exigirSesion } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Ajustes' }

export default async function Pagina() {
  const c = await configuracion((await exigirSesion()).odontologo_id)
  return (
    <>
      <Encabezado titulo="Ajustes" bajada="Estos datos se muestran en la web y los usa el bot para responder." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"><FormConsultorio c={c} /><div className="space-y-6"><FormReglas c={c} /><FormClave /></div></div>
    </>
  )
}
