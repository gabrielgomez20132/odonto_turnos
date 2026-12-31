import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import Link from 'next/link'
import { consultarUno } from '@/lib/db'
import { Refresco } from '@/componentes/admin/refresco'
import { PanelTurno } from '@/componentes/admin/panel-turno'
import { Insignia } from '@/componentes/admin/piezas'
import { bloqueos, configuracion, consultorios, horarios } from '@/lib/catalogo'
import { ocupadosDelDia } from '@/lib/disponibilidad'
import { aHora, aMinutos, ahora, DIAS, diaSemana, duracion, esFecha, fechaCorta, fechaLarga, hoy, lunesDe, mayuscula, sumarDias } from '@/lib/fechas'
import { exigirSesion } from '@/lib/sesion'
import type { Bloqueo, Consultorio, Horario, Turno } from '@/lib/tipos'
import { turnoPorId, turnosEntre } from '@/lib/turnos'
import { whatsappConectado } from '@/lib/whatsapp-publico'

export default async function Agenda({ searchParams }: PageProps<'/admin'>) {
  const { odontologo_id: od } = await exigirSesion()
  const p = await searchParams
  const fecha = esFecha(p.fecha) ? p.fecha : hoy()
  const semana = p.vista === 'semana'
  const [desde, hasta] = semana ? [lunesDe(fecha), sumarDias(lunesDe(fecha), 6)] : [fecha, fecha]
  const [turnos, hs, bs, pendientes, elegido, wa, cfg, todos, esperan] = await Promise.all([
    turnosEntre(od, desde, hasta), horarios(od), bloqueos(od, desde, hasta),
    turnosEntre(od, hoy(), sumarDias(hoy(), 400)).then((x) => x.filter((t) => t.estado === 'pendiente')),
    p.turno ? turnoPorId(od, Number(p.turno)) : null, whatsappConectado(od), configuracion(od), consultorios(od),
    consultarUno<{ n: number }>('SELECT COUNT(*) AS n FROM wa_conversaciones WHERE odontologo_id = ? AND pide_atencion IS NOT NULL', [od]).then((x) => x!.n),
  ])
  // El nombre del consultorio solo se muestra si hay más de uno.
  const cs = todos.filter((c) => c.activo).length > 1 ? todos : []
  const ir = (f: string, v = semana) => `/admin?fecha=${f}${v ? '&vista=semana' : ''}`
  const salto = semana ? 7 : 1
  const actual = semana ? lunesDe(hoy()) === desde : fecha === hoy()

  return (
    <>
      <Refresco />
      <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-3">
        <h1 className="w-full text-3xl font-semibold sm:mr-auto sm:w-auto sm:text-4xl">
          {semana ? `Semana del ${Number(desde.slice(8))} al ${fechaLarga(hasta).replace(/^\S+ /, '')}` : mayuscula(fechaLarga(fecha))}
        </h1>
        <div className="flex items-center rounded-xl border border-linea bg-white">
          <Link href={ir(sumarDias(fecha, -salto))} className="grid size-11 place-items-center hover:text-azul" aria-label={semana ? 'Semana anterior' : 'Día anterior'}><ChevronLeft /></Link>
          <Link href={ir(hoy())} aria-current={actual ? 'date' : undefined} className="px-1 font-medium hover:text-azul aria-[current]:text-tinta-2">Hoy</Link>
          <Link href={ir(sumarDias(fecha, salto))} className="grid size-11 place-items-center hover:text-azul" aria-label={semana ? 'Semana siguiente' : 'Día siguiente'}><ChevronRight /></Link>
        </div>
        <div className="flex rounded-xl border border-linea bg-white p-1 font-medium">
          {([['Día', false], ['Semana', true]] as const).map(([t, v]) => (
            <Link key={t} href={ir(fecha, v)} aria-current={semana === v ? 'true' : undefined} className="grid min-h-9 place-items-center rounded-lg px-3.5 hover:text-azul aria-[current]:bg-tinta aria-[current]:text-white">{t}</Link>
          ))}
        </div>
        <Link href={`/admin/turnos/nuevo?fecha=${fecha < hoy() ? hoy() : fecha}`} className="boton boton-azul px-4"><Plus className="size-5" aria-hidden /> Nuevo turno</Link>
      </div>

      {esperan > 0 && (
        <p className="mb-5 rounded-xl bg-ambar-claro px-4 py-3">
          {esperan === 1 ? 'Una persona espera' : `${esperan} personas esperan`} que le{esperan === 1 ? '' : 's'} respondas por WhatsApp. <Link href="/admin/whatsapp" className="font-medium text-azul underline underline-offset-4">Ver quién</Link>
        </p>
      )}
      {!wa && (
        <p className="mb-5 rounded-xl bg-encia-clara px-4 py-3">
          WhatsApp no está conectado: el bot no responde y no salen avisos ni recordatorios. <Link href="/admin/whatsapp" className="font-medium text-azul underline underline-offset-4">Vincular WhatsApp</Link>
        </p>
      )}

      {semana
        ? <Semana desde={desde} turnos={turnos} hs={hs} bs={bs} cs={cs} />
        : (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <Dia fecha={fecha} turnos={turnos} hs={hs} bs={bs} cs={cs} minimo={cfg.intervalo_min} />
            <aside className="space-y-6 xl:sticky xl:top-8">
              <Resumen turnos={turnos} />
              {pendientes.length > 0 && (
                <section>
                  <h2 className="mb-2 text-lg font-semibold">Esperan tu confirmación</h2>
                  <ul className="space-y-2">
                    {pendientes.slice(0, 8).map((t) => (
                      <li key={t.id}><Link scroll={false} href={`/admin?fecha=${t.fecha}&turno=${t.id}`} className="block rounded-xl bg-ambar-claro px-4 py-3 hover:brightness-95">
                        <span className="font-semibold">{t.paciente}</span><span className="block text-sm">{mayuscula(fechaCorta(t.fecha))} a las {t.hora_inicio}, {t.servicio}</span>
                      </Link></li>
                    ))}
                  </ul>
                </section>
              )}
            </aside>
          </div>
        )}
      {elegido && <PanelTurno key={`${elegido.id}-${elegido.fecha}-${elegido.hora_inicio}`} t={elegido} cerrar={ir(fecha)} whatsapp={wa} varios={cs.length > 0} />}
    </>
  )
}

function Resumen({ turnos }: { turnos: Turno[] }) {
  const n = (f: (t: Turno) => boolean) => turnos.filter(f).length
  const filas = [
    ['Turnos del día', turnos.length], ['Avisaron que vienen', n((t) => t.asistencia_confirmada)],
    ['Atendidos', n((t) => t.estado === 'atendido')], ['No vinieron', n((t) => t.estado === 'ausente')],
  ] as const
  return (
    <dl className="rounded-2xl bg-white px-5 py-2">
      {filas.filter(([, x], i) => i === 0 || x > 0).map(([t, x]) => (
        <div key={t} className="flex items-baseline justify-between border-b border-linea py-2.5 last:border-0"><dt className="text-tinta-2">{t}</dt><dd className="font-titulo text-xl font-semibold tabular-nums">{x}</dd></div>
      ))}
    </dl>
  )
}

/** El día como una lista: turnos en su hora y los huecos libres entre medio, para darlos con un toque. */
function Dia({ fecha, turnos, hs, bs, cs, minimo }: { fecha: string; turnos: Turno[]; hs: Horario[]; bs: Bloqueo[]; cs: Consultorio[]; minimo: number }) {
  const franjas = hs.filter((h) => h.dia_semana === diaSemana(fecha)).map((h) => ({ sede: h.consultorio_id, desde: aMinutos(h.desde), hasta: aMinutos(h.hasta) }))
  const sede = (id: number | null) => cs.find((c) => c.id === id)?.nombre
  const completos = bs.filter((b) => !b.hora_desde)
  const a = ahora()
  const pasado = (min: number) => fecha < a.fecha || (fecha === a.fecha && min < aMinutos(a.hora))
  const ocupadosEn = (id: number) => ocupadosDelDia(fecha, turnos.map((t) => ({ fecha: t.fecha, desde: aMinutos(t.hora_inicio), hasta: aMinutos(t.hora_fin) })),
    bs.filter((b) => !b.consultorio_id || b.consultorio_id === id)).sort((x, y) => x.desde - y.desde)

  type Item = { en: number; hasta: number; sede?: number; turno?: Turno; bloqueo?: Bloqueo }
  const items: Item[] = [
    ...turnos.map((t) => ({ en: aMinutos(t.hora_inicio), hasta: aMinutos(t.hora_fin), turno: t })),
    ...bs.filter((b) => b.hora_desde).map((b) => ({ en: aMinutos(b.hora_desde!), hasta: aMinutos(b.hora_hasta!), bloqueo: b })),
  ]
  for (const f of franjas) {
    let cur = f.desde
    for (const o of [...ocupadosEn(f.sede), { desde: f.hasta, hasta: f.hasta }]) {
      const fin = Math.min(o.desde, f.hasta)
      // Un hueco que ya empezó se ofrece desde el próximo horario en punto.
      let ini = cur
      while (pasado(ini) && ini < fin) ini += minimo
      if (fin - ini >= minimo) items.push({ en: ini, hasta: fin, sede: f.sede })
      cur = Math.max(cur, Math.min(o.hasta, f.hasta))
    }
  }
  items.sort((x, y) => x.en - y.en)

  return (
    <div>
      {completos.map((b) => <p key={b.id} className="mb-4 rounded-xl bg-encia px-4 py-3 font-semibold">{b.motivo || 'Día bloqueado'}: no se dan turnos{sede(b.consultorio_id) ? ` en ${sede(b.consultorio_id)}` : ''}.</p>)}
      {!franjas.length && !completos.length && <p className="mb-4 rounded-xl bg-white px-4 py-3">No atendés los {DIAS[diaSemana(fecha)].replace(/([^s])$/, '$1s')}. Podés dar un turno igual desde <Link href={`/admin/turnos/nuevo?fecha=${fecha}`} className="font-medium text-azul underline underline-offset-4">Nuevo turno</Link>.</p>}
      {!items.length && franjas.length > 0 && !completos.length && <p className="rounded-xl bg-white px-4 py-8 text-center text-tinta-2">{fecha < a.fecha ? 'No hubo turnos este día.' : 'No quedan turnos ni horarios para hoy.'}</p>}
      <ol className="space-y-2">
        {items.map((it, i) => {
          const corte = i > 0 && it.en - items[i - 1].hasta >= 60
          return (
            <li key={`${it.en}-${it.turno?.id ?? it.bloqueo?.id ?? 'libre'}`} className={corte ? 'pt-6' : ''}>
              <div className="grid grid-cols-[3.4rem_1fr] items-stretch gap-2 sm:gap-3">
                <time className={`pt-3 text-right font-semibold tabular-nums ${it.turno ? '' : 'text-tinta-2'}`}>{aHora(it.en).replace(/^0/, '')}</time>
                {it.turno ? <FilaTurno t={it.turno} sede={sede(it.turno.consultorio_id)} />
                  : it.bloqueo ? <p className="rounded-xl bg-encia px-4 py-3">{it.bloqueo.motivo || 'Bloqueado'} hasta las {it.bloqueo.hora_hasta}{sede(it.bloqueo.consultorio_id) ? ` en ${sede(it.bloqueo.consultorio_id)}` : ''}</p>
                  : (
                    <Link href={`/admin/turnos/nuevo?fecha=${fecha}&hora=${aHora(it.en)}&consultorio=${it.sede}`} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border-2 border-dashed border-linea px-4 text-tinta-2 hover:border-azul hover:text-azul">
                      <span>Libre hasta las {aHora(it.hasta).replace(/^0/, '')} ({duracion(it.hasta - it.en)}){sede(it.sede!) ? ` en ${sede(it.sede!)}` : ''}</span><span className="flex shrink-0 items-center gap-1 font-medium"><Plus className="size-4" aria-hidden /> Dar turno</span>
                    </Link>
                  )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

const BORDE = { pendiente: 'border-l-[#e0a52c]', confirmado: 'border-l-azul', atendido: 'border-l-verde', ausente: 'border-l-rojo', cancelado: 'border-l-linea' }

const FilaTurno = ({ t, sede }: { t: Turno; sede?: string }) => (
  <Link scroll={false} href={`/admin?fecha=${t.fecha}&turno=${t.id}`}
    className={`grid gap-x-4 gap-y-0.5 rounded-xl border-l-[6px] bg-white px-4 py-3 transition-shadow hover:shadow-[0_0_0_2px_var(--color-azul)] sm:grid-cols-[1fr_1.15fr_8.5rem] sm:items-center ${BORDE[t.estado]}`}>
    <span className={`text-lg font-semibold leading-snug ${t.estado === 'ausente' ? 'text-tinta-2 line-through' : ''}`}>{t.paciente}</span>
    <span className="leading-snug">{t.servicio}<span className="block text-sm text-tinta-2">{t.obra_social}, hasta las {t.hora_fin.replace(/^0/, '')}{sede && <span className="block">{sede}</span>}</span></span>
    <span className="mt-1 sm:mt-0 sm:justify-self-end"><Insignia t={t} /></span>
  </Link>
)

function Semana({ desde, turnos, hs, bs, cs }: { desde: string; turnos: Turno[]; hs: Horario[]; bs: Bloqueo[]; cs: Consultorio[] }) {
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(desde, i))
    .filter((f) => hs.some((h) => h.dia_semana === diaSemana(f)) || turnos.some((t) => t.fecha === f))
  if (!dias.length) return <p className="rounded-xl bg-white p-8 text-center text-tinta-2">Todavía no cargaste tus horarios de atención. <Link href="/admin/horarios" className="font-medium text-azul underline">Cargar horarios</Link></p>
  const ini = Math.floor(Math.min(...hs.map((h) => aMinutos(h.desde)), ...turnos.map((t) => aMinutos(t.hora_inicio))) / 60) * 60
  const fin = Math.ceil(Math.max(...hs.map((h) => aMinutos(h.hasta)), ...turnos.map((t) => aMinutos(t.hora_fin))) / 60) * 60
  const PX = 1.15
  const y = (m: number) => (m - ini) * PX
  const COLOR = { pendiente: 'bg-ambar-claro text-ambar', confirmado: 'bg-azul text-white', atendido: 'bg-verde text-white', ausente: 'bg-rojo-claro text-rojo line-through', cancelado: '' }
  return (
    <div className="overflow-x-auto rounded-2xl bg-white p-3 sm:p-4">
      <div className="grid min-w-[44rem]" style={{ gridTemplateColumns: `3rem repeat(${dias.length}, minmax(0, 1fr))` }}>
        <span />
        {dias.map((f) => (
          <Link key={f} href={`/admin?fecha=${f}`} className={`mx-0.5 mb-2 rounded-lg py-2 text-center font-semibold hover:bg-azul-claro ${f === hoy() ? 'bg-tinta text-white hover:text-tinta' : ''}`}>{mayuscula(fechaCorta(f))}</Link>
        ))}
        <div className="relative" style={{ height: y(fin) }}>
          {Array.from({ length: (fin - ini) / 60 }, (_, i) => <span key={i} className="absolute right-2 -translate-y-1/2 text-sm tabular-nums text-tinta-2" style={{ top: i ? y(ini + i * 60) : 8 }}>{ini / 60 + i}:00</span>)}
        </div>
        {dias.map((f) => {
          const cerrado = bs.find((b) => !b.hora_desde && !b.consultorio_id && f >= b.fecha_desde && f <= b.fecha_hasta)
          return (
            <div key={f} className="relative mx-0.5 overflow-hidden rounded-lg bg-fondo" style={{ height: y(fin) }}>
              {!cerrado && hs.filter((h) => h.dia_semana === diaSemana(f)).map((h) => (
                <div key={h.id} className="absolute inset-x-0 overflow-hidden bg-white p-1.5 text-xs text-tinta-2 shadow-[inset_0_0_0_1px_var(--color-linea)]" style={{ top: y(aMinutos(h.desde)), height: (aMinutos(h.hasta) - aMinutos(h.desde)) * PX }}>{cs.find((c) => c.id === h.consultorio_id)?.nombre}</div>
              ))}
              {cerrado && <p className="p-2 text-center text-sm text-tinta-2">{cerrado.motivo || 'Bloqueado'}</p>}
              {bs.filter((b) => b.hora_desde && f >= b.fecha_desde && f <= b.fecha_hasta).map((b) => (
                <div key={b.id} className="absolute inset-x-0.5 overflow-hidden rounded-md bg-encia px-1.5 text-xs" style={{ top: y(aMinutos(b.hora_desde!)), height: (aMinutos(b.hora_hasta!) - aMinutos(b.hora_desde!)) * PX - 2 }}>{b.motivo || 'Bloqueado'}</div>
              ))}
              {turnos.filter((t) => t.fecha === f).map((t) => (
                <Link key={t.id} scroll={false} href={`/admin?fecha=${f}&vista=semana&turno=${t.id}`} title={`${t.hora_inicio} ${t.paciente}, ${t.servicio}`}
                  className={`absolute inset-x-0.5 overflow-hidden rounded-md px-1.5 py-0.5 text-[0.8rem] leading-tight hover:brightness-90 ${COLOR[t.estado]}`}
                  style={{ top: y(aMinutos(t.hora_inicio)) + 1, height: (aMinutos(t.hora_fin) - aMinutos(t.hora_inicio)) * PX - 2 }}>
                  {aMinutos(t.hora_fin) - aMinutos(t.hora_inicio) < 40
                    ? <span className="block truncate"><b className="font-semibold">{t.paciente}</b> {t.hora_inicio.replace(/^0/, '')}</span>
                    : <><span className="block truncate font-semibold">{t.paciente}</span><span className="block truncate opacity-85">{t.hora_inicio.replace(/^0/, '')} {t.servicio}</span></>}
                </Link>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
