import { configuracion } from '@/lib/catalogo'
import { turnoPorToken } from '@/lib/turnos'

// Archivo .ics para agregar el turno al calendario del celular, con aviso dos horas antes.
export async function GET(_: Request, { params }: RouteContext<'/turno/[token]/calendario'>) {
  const t = await turnoPorToken((await params).token)
  if (!t || t.estado === 'cancelado') return new Response('No encontramos ese turno.', { status: 404 })
  const c = await configuracion()
  // Argentina es UTC-3 todo el año.
  const utc = (h: string) => new Date(`${t.fecha}T${h}:00-03:00`).toISOString().replace(/[-:]|\.\d{3}/g, '')
  const esc = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Odonto Turnos//ES', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${t.id}@odonto-turnos`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${utc(t.hora_inicio)}`, `DTEND:${utc(t.hora_fin)}`,
    `SUMMARY:${esc(`Dentista: ${t.servicio}`)}`,
    `LOCATION:${esc([c.direccion, c.localidad].filter(Boolean).join(', '))}`,
    `DESCRIPTION:${esc([c.nombre_consultorio, t.indicaciones].filter(Boolean).join('\n'))}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Turno con el dentista', 'TRIGGER:-PT2H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n')
  return new Response(ics, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="turno-dentista.ics"' } })
}
