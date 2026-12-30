import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Encabezado } from '@/componentes/admin/piezas'
import { DetalleOdontologo } from '@/componentes/plataforma/detalle'
import { consultar } from '@/lib/db'
import { dominioOdontologos, urlDe } from '@/lib/dominios'
import { hoy } from '@/lib/fechas'
import { odontologos } from '@/lib/plataforma'
import { exigirAdministrador } from '@/lib/sesion'

export const metadata: Metadata = { title: 'Cuenta' }

export default async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  await exigirAdministrador()
  const id = Number((await params).id)
  const [o] = Number.isInteger(id) && id > 0 ? await odontologos(id) : []
  if (!o) notFound()
  const pagos = await consultar<{ id: number; periodo: string; importe: number }>('SELECT id, periodo, importe FROM pagos WHERE odontologo_id = ? ORDER BY periodo DESC LIMIT 24', [id])
  return (
    <>
      <Encabezado titulo={o.nombre} bajada={o.estado === 'suspendido' ? 'Suspendido: su página, su backoffice y su bot no funcionan.' : o.ingreso ? undefined : 'Todavía no eligió su contraseña.'}>
        <a href={urlDe(o.slug)} target="_blank" rel="noreferrer" className="boton boton-borde">Ver su página</a>
      </Encabezado>
      <DetalleOdontologo o={o} pagos={pagos} dominio={dominioOdontologos()} mes={hoy().slice(0, 7)} />
    </>
  )
}
