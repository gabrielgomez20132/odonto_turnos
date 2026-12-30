// Lo más importante del multi-odontólogo: nadie ve ni toca lo de otro.
import { cerrar, migrar, nuevoOdontologo, vaciar } from './preparar'
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { pausar, procesar } from '../src/bot/conversacion'
import { borrarSesion, haySesion, sesionMySQL } from '../src/bot/sesion-mysql'
import { despacharCola } from '../src/bot/tareas'
import { bloqueos, configuracion, consultorios, horarios, obrasSociales, servicios } from '../src/lib/catalogo'
import { consultar, consultarUno, ejecutar } from '../src/lib/db'
import { disponibilidad } from '../src/lib/disponibilidad'
import { slugDeHost, slugValido, sugerirSlug, urlDe } from '../src/lib/dominios'
import { hoy, sumarDias } from '../src/lib/fechas'
import { altaOdontologo, ErrorAlta, odontologos } from '../src/lib/plataforma'
import { cancelarTurno, crearTurno, ErrorTurno, proximosPorTelefono, reprogramarTurno, turnoPorId, turnoPorToken, turnosDePaciente, turnosEntre } from '../src/lib/turnos'
import { guardarBorrador, publicarBorrador, webBorrador, webPublicada } from '../src/lib/web'
import { leerWeb, PALETAS, webBase } from '../src/lib/web-modelo'

after(cerrar)
await vaciar()
await migrar(() => {})
const a = await nuevoOdontologo('dra-a', 2)
const b = await nuevoOdontologo('dr-b')
const dia = sumarDias(hoy(), 3)
const TEL = '5493834123456'
const base = async (o: { id: number; sede: number }) => ({
  consultorioId: o.sede, servicioId: (await servicios(o.id, true))[0].id, obraSocialId: (await obrasSociales(o.id, true))[0].id,
  fecha: dia, hora: '10:00', telefono: TEL, origen: 'web' as const, paciente: { nombre: 'Laura Gómez', dni: '30123456' },
})
const codigo = (c: string) => (e: unknown) => e instanceof ErrorTurno && e.codigo === c

const ta = await crearTurno(a.id, await base(a))

test('el mismo paciente y el mismo horario existen por separado en cada odontólogo', async () => {
  const tb = await crearTurno(b.id, await base(b))
  assert.notEqual(tb.paciente_id, ta.paciente_id)
  assert.equal((await turnosEntre(a.id, dia, dia)).length, 1)
  assert.equal((await proximosPorTelefono(a.id, TEL)).length, 1)
})

test('con el id o el enlace de otro no se lee ni se cambia nada', async () => {
  assert.equal(await turnoPorId(b.id, ta.id), null)
  assert.equal(await turnoPorToken(b.id, ta.token), null)
  assert.deepEqual(await turnosDePaciente(b.id, ta.paciente_id), [])
  await assert.rejects(cancelarTurno(b.id, ta.id, 'consultorio'), codigo('estado'))
  await assert.rejects(reprogramarTurno(b.id, ta.id, dia, '12:00', 'consultorio'), codigo('estado'))
  assert.equal((await turnoPorId(a.id, ta.id))!.estado, 'confirmado')
})

test('no se puede reservar mezclando datos de dos odontólogos', async () => {
  const [da, db] = [await base(a), await base(b)]
  for (const mezcla of [{ consultorioId: db.consultorioId }, { servicioId: db.servicioId }, { obraSocialId: db.obraSocialId }])
    await assert.rejects(crearTurno(a.id, { ...da, hora: '11:00', ...mezcla }), codigo('datos'))
  await assert.rejects(crearTurno(b.id, { ...db, hora: '11:00', paciente: { id: ta.paciente_id } }), codigo('datos'))
  assert.deepEqual((await disponibilidad(a.id, b.sede, 30, dia, dia))[0].franjas, [])
})

test('toda tabla con datos de un odontólogo tiene la columna que los separa', async () => {
  const t = (await consultar<{ t: string }>(
    `SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name NOT IN
     (SELECT table_name FROM information_schema.columns WHERE table_schema = DATABASE() AND column_name = 'odontologo_id')`)).map((x) => x.t).sort()
  // Estas no la llevan: son de la plataforma, o dependen de una fila que sí la tiene (usuario o consultorio).
  assert.deepEqual(t, ['administradores', 'enlaces_acceso', 'horarios', 'migraciones', 'odontologos', 'plataforma', 'sesiones', 'sesiones_admin'])
})

test('cada bot conoce solo a sus pacientes, y las sesiones de WhatsApp no se mezclan', async () => {
  const c = await nuevoOdontologo('dr-c')
  const di = async (od: number, texto: string) => (await procesar({ od, jid: `${TEL}@s.whatsapp.net`, telefono: TEL, nombre: 'Laura', texto })).join('\n')
  assert.match(await di(a.id, 'turno'), /Para quién[\s\S]*Laura Gómez/)
  assert.doesNotMatch(await di(c.id, 'turno'), /Laura/)
  assert.match(await di(c.id, 'menu'), /Dr\. dr-c/)
  await pausar(a.id, `${TEL}@s.whatsapp.net`, TEL)
  assert.equal(await di(a.id, 'turno'), '')
  assert.notEqual(await di(c.id, 'turno'), '')

  const s = await sesionMySQL(a.id)
  s.state.creds.me = { id: '1:1@s.whatsapp.net' }
  await s.saveCreds()
  await s.state.keys.set({ session: { x: Buffer.from([1]) } })
  assert.equal(await haySesion(a.id), true)
  assert.equal(await haySesion(c.id), false)
  assert.deepEqual(await (await sesionMySQL(c.id)).state.keys.get('session', ['x']), {})
  await borrarSesion(c.id)
  assert.equal(await haySesion(a.id), true)

  await ejecutar('DELETE FROM wa_salientes')
  for (const od of [a.id, c.id]) await ejecutar("INSERT INTO wa_salientes (odontologo_id, telefono, texto, tipo, creado_en) VALUES (?, ?, 'x', 'reservado', UTC_TIMESTAMP())", [od, String(od)])
  const enviados: string[] = []
  await despacharCola(a.id, async (t) => { enviados.push(t); return null })
  assert.deepEqual(enviados, [String(a.id)])
})

test('dos consultorios: horarios propios, pero una sola persona que no puede estar en los dos', async () => {
  const s2 = (await ejecutar("INSERT INTO consultorios (odontologo_id, nombre, direccion) VALUES (?, 'Valle Viejo', 'Ruta 1')", [a.id])).insertId
  for (let d = 0; d < 7; d++) await ejecutar("INSERT INTO horarios (consultorio_id, dia_semana, desde, hasta) VALUES (?, ?, '09:00', '18:00')", [s2, d])
  const libres = async (s: number) => (await disponibilidad(a.id, s, 30, dia, dia))[0].franjas.filter((f) => f.libre).map((f) => f.hora)
  assert.ok(!(await libres(s2)).includes('10:00'), 'a las 10 ya tiene un turno en el otro consultorio')
  assert.ok((await libres(s2)).includes('16:00'))
  assert.ok(!(await libres(a.sede)).includes('16:00'))
  await ejecutar('INSERT INTO bloqueos (odontologo_id, consultorio_id, fecha_desde, fecha_hasta) VALUES (?, ?, ?, ?)', [a.id, s2, dia, dia])
  assert.deepEqual(await libres(s2), [])
  assert.ok((await libres(a.sede)).includes('12:00'), 'bloquear uno no bloquea el otro')
  await ejecutar('DELETE FROM bloqueos WHERE odontologo_id = ?', [a.id])

  const di = async (texto: string) => (await procesar({ od: a.id, jid: 'n@s.whatsapp.net', telefono: '5493834777777', nombre: '', texto })).join('\n')
  await di('turno'); await di('1')
  assert.match(await di('osde'), /En qué consultorio[\s\S]*Valle Viejo _\(Ruta 1\)_/)
  assert.match(await di('valle viejo'), /Qué día/)
  await di('2'); await di('4 de la tarde'); await di('Pedro Sosa'); await di('27888999')
  assert.match(await di('no tengo'), /a las 16:00[\s\S]*📍 Valle Viejo: Ruta 1/)
  assert.match(await di('1'), /quedó confirmado[\s\S]*📍 Valle Viejo: Ruta 1/)
  assert.equal((await configuracion(b.id)).consultorios, 1)
})

test('altas: dirección única y válida, y arranca con todo cargado', async () => {
  const alta = (slug: string) => altaOdontologo({ nombre: 'X Y', email: 'x@example.com', slug, maxConsultorios: 3, precioMensual: 5 })
  const esAlta = (e: unknown) => e instanceof ErrorAlta && e.campo === 'slug'
  await assert.rejects(alta('dra-a'), esAlta)
  for (const malo of ['dra_perez', 'Dra', '-a', 'a-', 'admin', 'www', 'a.b', 'xn--a', 'ñandú', 'x']) await assert.rejects(alta(malo), esAlta, malo)
  const n = (await consultarUno<{ n: number }>('SELECT COUNT(*) n FROM odontologos'))!.n
  const x = await alta('nueva')
  assert.equal((await consultarUno<{ n: number }>('SELECT COUNT(*) n FROM odontologos'))!.n, n + 1, 'los intentos fallidos no dejan restos')
  assert.match(x.enlace, new RegExp(`^${urlDe('nueva')}/admin/clave/[0-9a-f]{48}$`))
  assert.equal((await consultorios(x.id)).length, 1)
  assert.equal((await horarios(x.id)).length, 10)
  assert.ok((await bloqueos(x.id, hoy())).length > 10)
  const [r] = await odontologos(x.id)
  assert.deepEqual([r.max_consultorios, r.precio_mensual, r.pagado, !!r.ingreso, r.turnos_mes], [3, 5, null, false, 0])
})

test('direcciones', () => {
  process.env.APP_URL = 'https://turnos-odontologicos.syncodeit.com.ar'
  assert.equal(urlDe('dra-perez'), 'https://dra-perez.turnos-odontologicos.syncodeit.com.ar')
  assert.equal(slugDeHost('turnos-odontologicos.syncodeit.com.ar'), null)
  assert.equal(slugDeHost('Dra-Perez.turnos-odontologicos.syncodeit.com.ar'), 'dra-perez')
  for (const h of ['otra.com', 'a.b.turnos-odontologicos.syncodeit.com.ar', 'x-turnos-odontologicos.syncodeit.com.ar', '172.17.0.1:9024', '', null]) assert.equal(slugDeHost(h), '', String(h))
  process.env.DOMINIO_ODONTOLOGOS = 'syncodeit.com.ar'
  assert.equal(urlDe('dra-perez'), 'https://dra-perez.syncodeit.com.ar')
  assert.equal(slugDeHost('dra-perez.syncodeit.com.ar'), 'dra-perez')
  assert.equal(slugDeHost('turnos-odontologicos.syncodeit.com.ar'), null)
  delete process.env.DOMINIO_ODONTOLOGOS
  assert.equal(sugerirSlug('Dra. Ana María Pérez Ñáñez'), 'dra-ana-maria-perez-nanez')
  assert.ok(slugValido(sugerirSlug('A'.repeat(39) + ' b c')))
})

test('página: el borrador no se ve hasta publicar y es de cada uno', async () => {
  const w = webBase()
  w.portada.titulo = 'Hola'
  await guardarBorrador(a.id, w)
  assert.equal((await webPublicada(a.id)).portada.titulo, '')
  assert.equal((await webBorrador(a.id)).web.portada.titulo, 'Hola')
  await publicarBorrador(a.id)
  assert.equal((await webPublicada(a.id)).portada.titulo, 'Hola')
  assert.equal((await webPublicada(b.id)).portada.titulo, '')
  assert.deepEqual(leerWeb({ cualquier: 'cosa' }), webBase(), 'un dato roto no rompe la página')
})

test('todas las paletas se leen bien (contraste WCAG AA)', () => {
  const lum = (h: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contraste = (x: string, y: string) => { const [m, n] = [lum(x), lum(y)].sort((p, q) => q - p); return (m + 0.05) / (n + 0.05) }
  for (const [n, p] of Object.entries(PALETAS)) {
    for (const [t, f] of [[p.tinta, p.fondo], [p.tinta, p.fondoClaro], ['#ffffff', p.accion], [p.accion, '#ffffff'], [p.accion, p.accionClara], [p.tinta2, '#ffffff'], [p.tinta2, p.gris], [p.tinta2, p.fondoClaro], ['#ffffff', p.tinta]] as const)
      assert.ok(contraste(t, f) >= 4.5, `${n}: ${t} sobre ${f} = ${contraste(t, f).toFixed(2)}`)
  }
})
