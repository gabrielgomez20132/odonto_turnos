import { Plus } from 'lucide-react'
import Link from 'next/link'
import { Encabezado } from '@/componentes/admin/piezas'
import { dominioOdontologos } from '@/lib/dominios'
import { hoy, MESES } from '@/lib/fechas'
import { odontologos } from '@/lib/plataforma'
import { exigirAdministrador } from '@/lib/sesion'

const pesos = (n: number) => `$ ${n.toLocaleString('es-AR')}`

export default async function Odontologos() {
  await exigirAdministrador()
  const os = await odontologos()
  const activos = os.filter((o) => o.estado === 'activo')
  const mes = MESES[Number(hoy().slice(5, 7)) - 1]
  const esperado = activos.reduce((n, o) => n + o.precio_mensual, 0)
  const cobrado = os.reduce((n, o) => n + (o.pagado ?? 0), 0)
  const deben = activos.filter((o) => o.pagado === null && o.precio_mensual > 0).length
  return (
    <>
      <Encabezado titulo="Odontólogos" bajada={os.length ? `${activos.length} ${activos.length === 1 ? 'activo' : 'activos'}. En ${mes} cobraste ${pesos(cobrado)} de ${pesos(esperado)}${deben ? `; ${deben === 1 ? 'falta 1 pago' : `faltan ${deben} pagos`}` : ''}.` : undefined}>
        <Link href="/admin/nuevo" className="boton boton-azul"><Plus className="size-5" aria-hidden /> Dar de alta</Link>
      </Encabezado>
      {!os.length ? (
        <div className="rounded-2xl bg-white px-6 py-14 text-center">
          <p className="text-xl font-semibold">Todavía no hay odontólogos</p>
          <p className="mx-auto mt-2 max-w-[48ch] text-tinta-2">Al dar de alta al primero, el sistema le arma la página, la agenda y te da un enlace para que elija su contraseña.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-white">
          <table className="w-full min-w-[52rem] text-left">
            <thead className="border-b border-linea text-sm text-tinta-2"><tr>{['Odontólogo', 'Consultorios', 'WhatsApp', `Turnos en ${mes}`, 'Por mes', `Pago de ${mes}`].map((x) => <th key={x} className="px-5 py-3 font-medium">{x}</th>)}</tr></thead>
            <tbody>
              {os.map((o) => (
                <tr key={o.id} className={`relative border-b border-linea last:border-0 hover:bg-azul-claro/60 ${o.estado === 'suspendido' ? 'text-tinta-2' : ''}`}>
                  <td className="px-5 py-3.5">
                    <Link href={`/admin/odontologos/${o.id}`} className="text-lg font-semibold after:absolute after:inset-0">{o.nombre}</Link>
                    <span className="block text-sm text-tinta-2">{o.slug}.{dominioOdontologos()}</span>
                  </td>
                  <td className="px-5 tabular-nums">{o.consultorios} de {o.max_consultorios}</td>
                  <td className="px-5">{o.whatsapp ? <Chip c="bg-verde-claro text-verde">Conectado</Chip> : <Chip c="bg-linea text-tinta-2">Sin conectar</Chip>}</td>
                  <td className="px-5 tabular-nums">{o.turnos_mes}</td>
                  <td className="px-5 font-semibold tabular-nums">{pesos(o.precio_mensual)}</td>
                  <td className="px-5">{o.estado === 'suspendido' ? <Chip c="bg-rojo-claro text-rojo">Suspendido</Chip> : o.pagado !== null ? <Chip c="bg-verde-claro text-verde">Pagado</Chip> : o.precio_mensual ? <Chip c="bg-ambar-claro text-ambar">Pendiente</Chip> : 'Sin cargo'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
const Chip = ({ c, children }: { c: string; children: React.ReactNode }) => <span className={`inline-block rounded-md px-2 py-0.5 text-sm font-medium ${c}`}>{children}</span>
