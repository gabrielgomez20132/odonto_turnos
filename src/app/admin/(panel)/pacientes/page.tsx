import type { Metadata } from 'next'
import Link from 'next/link'
import { Encabezado } from '@/componentes/admin/piezas'
import { consultar } from '@/lib/db'
import { fechaNumerica, hoy } from '@/lib/fechas'
import { exigirSesion } from '@/lib/sesion'
import { mostrarTelefono } from '@/lib/telefono'

export const metadata: Metadata = { title: 'Pacientes' }

type Fila = { id: number; nombre: string; dni: string | null; telefono: string | null; obra: string | null; ultimo: string | null; proximo: string | null; total: number }

export default async function Pacientes({ searchParams }: PageProps<'/admin/pacientes'>) {
  const { odontologo_id: od } = await exigirSesion()
  const q = String((await searchParams).q ?? '').trim()
  const t = `%${q.replace(/[%_\\]/g, '\\$&')}%`
  const digitos = q.replace(/\D/g, '')
  const filas = await consultar<Fila>(
    `SELECT p.id, p.nombre, p.dni, p.telefono, o.nombre AS obra, COUNT(*) OVER () AS total,
       (SELECT MAX(fecha) FROM turnos x WHERE x.paciente_id = p.id AND x.estado = 'atendido') AS ultimo,
       (SELECT MIN(fecha) FROM turnos x WHERE x.paciente_id = p.id AND x.estado IN ('pendiente','confirmado') AND x.fecha >= ?) AS proximo
     FROM pacientes p LEFT JOIN obras_sociales o ON o.id = p.obra_social_id
     WHERE p.odontologo_id = ? ${q ? 'AND (p.nombre LIKE ? OR p.dni LIKE ? OR p.telefono LIKE ?)' : ''} ORDER BY p.nombre LIMIT 100`,
    q ? [hoy(), od, t, digitos ? `%${digitos}%` : t, digitos ? `%${digitos}%` : t] : [hoy(), od])
  const total = filas[0]?.total ?? 0
  return (
    <>
      <Encabezado titulo="Pacientes" bajada="Se cargan solos cuando alguien saca un turno por la web o por WhatsApp." />
      <form className="mb-5 flex max-w-lg gap-2">
        <input name="q" type="search" defaultValue={q} placeholder="Nombre, DNI o teléfono" aria-label="Buscar paciente" className="campo" />
        <button className="boton boton-azul">Buscar</button>
      </form>
      {!filas.length ? (
        <p className="rounded-2xl bg-white p-8 text-center text-tinta-2">{q ? <>No hay pacientes que coincidan con “{q}”.</> : 'Todavía no hay pacientes. El primero aparece con el primer turno.'}</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl bg-white">
            <table className="w-full text-left">
              <thead className="hidden border-b border-linea text-sm text-tinta-2 md:table-header-group">
                <tr>{['Paciente', 'Teléfono', 'Obra social', 'Última visita', 'Próximo turno'].map((x) => <th key={x} className="px-5 py-3 font-medium">{x}</th>)}</tr>
              </thead>
              <tbody>
                {filas.map((p) => (
                  <tr key={p.id} className="relative block border-b border-linea px-1 py-2 last:border-0 hover:bg-azul-claro/60 md:table-row md:p-0">
                    <td className="block px-4 py-1 md:table-cell md:px-5 md:py-3.5"><Link href={`/admin/pacientes/${p.id}`} className="text-lg font-semibold after:absolute after:inset-0">{p.nombre}</Link>{p.dni && <span className="block text-sm text-tinta-2">DNI {p.dni}</span>}</td>
                    <td className="inline-block px-4 py-0.5 tabular-nums md:table-cell md:px-5">{mostrarTelefono(p.telefono)}</td>
                    <td className="inline-block px-4 py-0.5 md:table-cell md:px-5">{p.obra}</td>
                    <td className="hidden px-5 tabular-nums md:table-cell">{p.ultimo ? fechaNumerica(p.ultimo) : ''}</td>
                    <td className="hidden px-5 font-semibold tabular-nums md:table-cell">{p.proximo ? fechaNumerica(p.proximo) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-tinta-2">{total > 100 ? `Mostramos 100 de ${total}. Usá el buscador para encontrar el resto.` : total === 1 ? '1 paciente' : `${total} pacientes`}</p>
        </>
      )}
    </>
  )
}
