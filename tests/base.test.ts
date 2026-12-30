import { cerrar, migrar, nuevoOdontologo, vaciar } from './preparar'
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { BufferJSON } from '@whiskeysockets/baileys'
import { pausar, procesar } from '../src/bot/conversacion'
import { sesionMySQL } from '../src/bot/sesion-mysql'
import { despacharCola, prepararRecordatorios } from '../src/bot/tareas'
import { obrasSociales, servicios } from '../src/lib/catalogo'
import { consultar, consultarUno, ejecutar } from '../src/lib/db'
import { ahora, hoy, sumarDias } from '../src/lib/fechas'
import { cambiarEstado, cancelarTurno, crearTurno, ErrorTurno, reprogramarTurno, turnoPorId } from '../src/lib/turnos'

after(cerrar)
await vaciar()
await migrar(() => {})
const { id: OD, sede } = await nuevoOdontologo('principal')
const [consulta] = await servicios(OD, true)
const caries = (await servicios(OD, true)).find((s) => s.duracion_min === 60)!
const osep = (await obrasSociales(OD, true))[0]
let n = 30_000_000
const datos = (fecha: string, hora: string, extra = {}) => ({
  consultorioId: sede, servicioId: consulta.id, obraSocialId: osep.id, fecha, hora, telefono: `549383${4000000 + n % 1e6}`,
  paciente: { nombre: 'Paciente Prueba', dni: String(n++) }, origen: 'web' as const, ...extra,
})
const dia = (d: number) => sumarDias(hoy(), d)
const codigo = (c: string) => (e: unknown) => e instanceof ErrorTurno && e.codigo === c

test('veinte personas confirman el mismo horario a la vez: solo una se lo queda', async () => {
  const r = await Promise.allSettled(Array.from({ length: 20 }, () => crearTurno(OD, datos(dia(3), '10:00'))))
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1)
  for (const x of r) if (x.status === 'rejected') assert.ok(codigo('ocupado')(x.reason), String(x.reason))
  // Los que no consiguieron lugar no dejan una ficha de paciente huérfana.
  assert.equal((await consultarUno<{ n: number }>('SELECT COUNT(*) n FROM pacientes'))!.n, 1)
})

test('no se puede pisar parcialmente un turno, ni reservar fuera de horario o en el pasado', async () => {
  await assert.rejects(crearTurno(OD, datos(dia(3), '09:30', { servicioId: caries.id })), codigo('ocupado'))
  await assert.rejects(crearTurno(OD, datos(dia(3), '14:00')), codigo('ocupado'))
  await assert.rejects(crearTurno(OD, datos(dia(3), '10:10')), codigo('ocupado'))
  await assert.rejects(crearTurno(OD, datos(dia(-1), '10:00')), codigo('ocupado'))
  await assert.rejects(crearTurno(OD, datos(dia(300), '10:00')), codigo('ocupado'))
  await crearTurno(OD, datos(dia(3), '10:30'))
})

test('el consultorio puede dar un sobreturno fuera de horario pero no encima de otro', async () => {
  const t = await crearTurno(OD, datos(dia(3), '20:00', { origen: 'consultorio' }))
  assert.equal(t.estado, 'confirmado')
  await assert.rejects(crearTurno(OD, datos(dia(3), '20:15', { origen: 'consultorio' })), codigo('ocupado'))
})

test('cancelar libera el lugar; reactivar falla si ya lo tomó otro', async () => {
  const t = await crearTurno(OD, datos(dia(4), '09:00'))
  await cancelarTurno(OD, t.id, 'paciente')
  await crearTurno(OD, datos(dia(4), '09:00'))
  await assert.rejects(cambiarEstado(OD, t.id, 'confirmado'), codigo('ocupado'))
  await assert.rejects(cancelarTurno(OD, t.id, 'paciente'), codigo('estado'))
})

test('reprogramar a un horario que se superpone con uno mismo', async () => {
  const t = await crearTurno(OD, datos(dia(5), '09:00', { servicioId: caries.id }))
  const r = await reprogramarTurno(OD, t.id, dia(5), '09:30', 'paciente')
  assert.equal(`${r.hora_inicio}-${r.hora_fin}`, '09:30-10:30')
})

test('un paciente no acumula turnos, y un DNI ajeno no cambia el teléfono de la ficha', async () => {
  const p = { nombre: 'Ana Ruiz', dni: '20111222' }
  await crearTurno(OD, datos(dia(6), '09:00', { paciente: p, telefono: '5493834111111' }))
  await crearTurno(OD, datos(dia(6), '09:30', { paciente: { ...p, nombre: 'Otro Nombre' }, telefono: '5493834999999' }))
  await assert.rejects(crearTurno(OD, datos(dia(6), '10:00', { paciente: p })), codigo('limite'))
  const f = await consultarUno<{ nombre: string; telefono: string }>("SELECT * FROM pacientes WHERE dni = '20111222'")
  assert.deepEqual([f!.nombre, f!.telefono], ['Ana Ruiz', '5493834111111'])
})

const chat = (tel: string) => async (texto: string) =>
  (await procesar({ od: OD, jid: `${tel}@s.whatsapp.net`, telefono: tel, nombre: 'Test', texto })).join('\n---\n')

test('conversación completa: sacar, cambiar y cancelar', async () => {
  const di = chat('5493834222222')
  assert.equal(await di('hola como andas'), '', 'en modo "palabras" ignora charlas personales')
  assert.match(await di('Buen día, quiero un turno'), /necesitás hacerte/)
  assert.match(await di('limpieza'), /obra social/)
  assert.match(await di('swift medical'), /Qué día/)
  assert.match(await di('9999'), /No te entendí el día/)
  assert.match(await di('2'), /Horarios libres/)
  assert.match(await di('11'), /nombre y apellido/)
  assert.match(await di('marta'), /nombre y apellido/)
  assert.match(await di('marta diaz'), /DNI/)
  assert.match(await di('28.999.111'), /credencial/)
  assert.match(await di('no tengo'), /a las 11:00\*\n👤 Marta Diaz[\s\S]*Swiss Medical/)
  assert.match(await di('1'), /quedó confirmado/)
  assert.match(await di('mis turnos'), /Marta Diaz/) // "turnos" lo despierta otra vez
  assert.match(await di('1'), /Qué día/)
  assert.match(await di('3'), /Horarios libres/)
  assert.match(await di('12:00'), /cambiamos tu turno/)
  await di('mis turnos'); await di('2')
  assert.match(await di('1'), /quedó cancelado/)
  // La segunda vez ya la conoce.
  assert.match(await di('turno'), /Para quién[\s\S]*Marta Diaz[\s\S]*Otra persona/)
})

test('si le ganan el horario en el medio, el bot ofrece los que quedan', async () => {
  const di = chat('5493834333333')
  await di('turno'); await di('1'); await di('particular'); await di('4')
  await di('12:30'); await di('Pedro Sosa'); await di('27888999')
  const f = JSON.parse((await consultarUno<{ datos: string }>("SELECT datos FROM wa_conversaciones WHERE telefono = '5493834333333'"))!.datos)
  await crearTurno(OD, datos(f.fecha, '12:30'))
  const r = await di('1')
  assert.match(r, /se acaba de ocupar/)
  assert.doesNotMatch(r, /12:30/)
})

test('si el odontólogo escribe, el bot se calla en ese chat', async () => {
  const di = chat('5493834444444')
  assert.match(await di('turno'), /necesitás hacerte/)
  await pausar(OD, '5493834444444@s.whatsapp.net', '5493834444444')
  assert.equal(await di('turno'), '')
  await pausar(OD, '5493834555555@s.whatsapp.net', '5493834555555')
  assert.equal(await chat('5493834555555')('gracias por el turno'), '', 'también si el bot nunca había hablado con esa persona')
})

test('recordatorio: se encola una sola vez y se puede responder', async () => {
  await ejecutar('DELETE FROM wa_salientes')
  await ejecutar('UPDATE configuracion SET recordatorio_horas = 48')
  const tel = '5493834666666'
  const t = await crearTurno(OD, datos(dia(1), '12:00', { telefono: tel }))
  await ejecutar('UPDATE turnos SET actualizado_en = UTC_TIMESTAMP() - INTERVAL 5 HOUR WHERE id = ?', [t.id])
  const h = Number(ahora().hora.slice(0, 2))
  await prepararRecordatorios(OD); await prepararRecordatorios(OD)
  const cola = await consultar<{ texto: string }>('SELECT texto FROM wa_salientes WHERE turno_id = ?', [t.id])
  assert.equal(cola.length, h >= 8 && h < 21 ? 1 : 0)
  if (!cola.length) await ejecutar('UPDATE turnos SET recordatorio_en = UTC_TIMESTAMP() WHERE id = ?', [t.id])
  assert.match(await chat(tel)('Confirmo'), /Te esperamos mañana/)
  assert.equal((await turnoPorId(OD, t.id))!.asistencia_confirmada, true)
  assert.match(await chat(tel)('no puedo'), /cancelamos tu turno/)
  assert.equal((await turnoPorId(OD, t.id))!.estado, 'cancelado')
})

test('cola de avisos: envía, registra el error y descarta lo viejo', async () => {
  await ejecutar('DELETE FROM wa_salientes')
  for (const [tel, horas] of [['1', 0], ['2', 0], ['3', 20]] as const)
    await ejecutar("INSERT INTO wa_salientes (odontologo_id, telefono, texto, tipo, creado_en) VALUES (?, ?, 'x', 'reservado', UTC_TIMESTAMP() - INTERVAL ? HOUR)", [OD, tel, horas])
  await despacharCola(OD, async (t) => (t === '2' ? 'Ese número no tiene WhatsApp.' : null))
  assert.deepEqual((await consultar<{ estado: string }>('SELECT estado FROM wa_salientes ORDER BY id')).map((x) => x.estado), ['enviado', 'error', 'vencido'])
})

test('la sesión de WhatsApp sobrevive a un reinicio', async () => {
  const a = await sesionMySQL(OD)
  await a.saveCreds()
  await a.state.keys.set({ session: { 'x.0': Buffer.from([1, 2, 3]) }, 'sender-key-memory': { y: { a: true } } })
  const b = await sesionMySQL(OD)
  assert.equal(JSON.stringify(b.state.creds, BufferJSON.replacer), JSON.stringify(a.state.creds, BufferJSON.replacer))
  assert.deepEqual([...(await b.state.keys.get('session', ['x.0', 'nada']))['x.0']], [1, 2, 3])
  await b.state.keys.set({ session: { 'x.0': null } })
  assert.deepEqual(await b.state.keys.get('session', ['x.0']), {})
})
