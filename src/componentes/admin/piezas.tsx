import type { Estado } from '@/app/admin/tipos-estado'
import type { EstadoTurno, Turno } from '@/lib/tipos'

export const Encabezado = ({ titulo, bajada, children }: { titulo: string; bajada?: string; children?: React.ReactNode }) => (
  <div className="mb-7 flex flex-wrap items-end gap-x-6 gap-y-4">
    <div className="mr-auto"><h1 className="text-3xl font-semibold sm:text-4xl">{titulo}</h1>{bajada && <p className="mt-1.5 max-w-[65ch] text-tinta-2">{bajada}</p>}</div>
    {children}
  </div>
)

export const Mensaje = ({ e }: { e: Estado }) =>
  e?.error ? <p role="alert" className="rounded-xl bg-rojo-claro px-4 py-3 text-rojo">{e.error}</p>
    : e?.campos ? <p role="alert" className="rounded-xl bg-rojo-claro px-4 py-3 text-rojo">Revisá los campos marcados.</p>
    : e?.ok ? <p role="status" className="rounded-xl bg-verde-claro px-4 py-3 text-verde">{e.ok}</p> : null

const ESTADOS: Record<EstadoTurno, [string, string]> = {
  pendiente: ['Por confirmar', 'bg-ambar-claro text-ambar'],
  confirmado: ['Confirmado', 'bg-azul-claro text-azul-hondo'],
  atendido: ['Atendido', 'bg-verde-claro text-verde'],
  ausente: ['No vino', 'bg-rojo-claro text-rojo'],
  cancelado: ['Cancelado', 'bg-linea text-tinta-2'],
}
export const Insignia = ({ t }: { t: Pick<Turno, 'estado' | 'asistencia_confirmada'> }) => {
  const viene = t.estado === 'confirmado' && t.asistencia_confirmada
  const [texto, clase] = viene ? ['Avisó que viene', 'bg-verde-claro text-verde'] : ESTADOS[t.estado]
  return <span className={`inline-block shrink-0 rounded-md px-2 py-0.5 text-sm font-medium ${clase}`}>{texto}</span>
}
export const ORIGEN = { web: 'por la web', whatsapp: 'por WhatsApp', consultorio: 'cargado acá' } as const
