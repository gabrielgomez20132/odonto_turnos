// Flujos armados por cada odontólogo: el motor, la importación de break_crm y que nunca se crucen entre cuentas.
import { cerrar, migrar, nuevoOdontologo, vaciar } from './preparar'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { pausar, procesar } from '../src/bot/conversacion'
import { consultar, consultarUno, ejecutar } from '../src/lib/db'
import { ACLARACION, importarArchivo, leerGrafo, PLANTILLAS, revisar } from '../src/lib/flujo-modelo'
import { buscarRespuesta, flujo, flujoActivo, flujos } from '../src/lib/flujos'
import * as G from '../src/lib/flujos-gestion'
import type { Turno } from '../src/lib/tipos'

after(cerrar)
await vaciar()
await migrar(() => {})
const a = await nuevoOdontologo('dra-a')
const b = await nuevoOdontologo('dr-b')
await ejecutar("UPDATE configuracion SET bot_modo = 'siempre'")
let tel = 5493834100000
const chat = (od: number, numero = String(++tel)) => Object.assign(
  async (texto: string) => (await procesar({ od, jid: `${numero}@s.whatsapp.net`, telefono: numero, nombre: 'Marta', texto })).join('\n---\n'), { numero, jid: `${numero}@s.whatsapp.net` })
const conv = (jid: string) => consultarUno<{ pide_atencion: string | null; pausado: number; datos: string }>(
  'SELECT pide_atencion, datos, pausado_hasta > UTC_TIMESTAMP() AS pausado FROM wa_conversaciones WHERE jid = ?', [jid])
const turnoDe = (numero: string) => consultarUno<Turno>('SELECT * FROM turnos WHERE telefono = ? ORDER BY id DESC LIMIT 1', [numero])
const publicar = async (od: number, crudo: unknown) => {
  const r = await G.importar(od, JSON.stringify(crudo), 'x.json', true)
  assert.ok(r?.ok, r?.error)
  return r!.id!
}
const plantilla = (id: string) => PLANTILLAS.find((p) => p.id === id)!.crudo
/** Desde la elección de obra social hasta confirmar, con un paciente nuevo. */
const reservar = async (di: (t: string) => Promise<string>, dni: string) => {
  assert.match(await di('particular'), /Qué día/)
  assert.match(await di('2'), /Horarios libres/)
  const hora = /\*Mañana:\* ([\d:]+)/.exec(await di('9999').then(() => di('otro dia')).then(() => di('2')))![1]
  await di(hora); await di('Marta Diaz')
  assert.match(await di(dni), /Revisá que esté bien/)
  return di('1')
}

test('las plantillas son válidas y se pueden publicar', () => {
  for (const p of PLANTILLAS) {
    const { grafo, avisos } = leerGrafo(p.crudo)
    assert.deepEqual(avisos, [], p.id)
    if (p.id !== 'vacia') assert.deepEqual(revisar(grafo), [], p.id)
    assert.equal(grafo.edges.length, p.crudo.edges.length)
  }
  assert.ok(revisar(leerGrafo(plantilla('vacia')).grafo).some((x) => x.grave))
})

test('sin flujo activo el bot sigue como siempre', async () => {
  assert.equal(await flujoActivo(a.id), null)
  assert.match(await chat(a.id)('hola'), /Ver, cambiar o cancelar mis turnos/)
})

test('importa un archivo de break_crm y conversa igual', async () => {
  const { nombre, grafo, avisos } = importarArchivo(JSON.parse(readFileSync('tests/flujo-break.json', 'utf8')))
  assert.equal(nombre, 'Ejemplo break')
  assert.equal(avisos.length, 4, avisos.join('\n'))
  assert.ok(!grafo.nodes.some((n) => ['tag', 'create_lead', 'ai_chat'].includes(n.type)))
  assert.deepEqual(revisar(grafo).filter((p) => p.grave), [])

  const id = await publicar(a.id, JSON.parse(readFileSync('tests/flujo-break.json', 'utf8')))
  const di = chat(a.id)
  assert.match(await di('hola'), /Qué te interesa[\s\S]*\*2\.\* Montaña/)
  assert.match(await di('xyz'), /No reconocí esa opción/)
  assert.match(await di('montaña'), /Cuántas personas/)
  assert.equal(await di('muchas'), 'Solo el número.')
  assert.equal(await di('5'), 'Grupo de 5 a Montaña\n---\nTe paso con alguien.')
  const c = (await conv(di.jid))!
  assert.equal(c.pide_atencion, 'Montaña para 5 (grande)')
  assert.equal(c.pausado, 1)
  assert.equal(await di('hola?'), '', 'después de derivar se calla')
  await pausar(a.id, di.jid, di.numero)
  assert.equal((await conv(di.jid))!.pide_atencion, null, 'al contestar el odontólogo deja de figurar como pendiente')

  const di2 = chat(a.id)
  await di2('hola'); await di2('1')
  assert.equal(await di2('2'), 'Te paso con alguien.')
  assert.equal((await conv(di2.jid))!.pide_atencion, 'Playa para 2 (chico)')
  const d = (await G.descargar(a.id, id))!
  assert.deepEqual(importarArchivo(JSON.parse(JSON.stringify(d))).grafo, d.graph, 'lo que se descarga se vuelve a importar igual')
})

test('rechaza archivos que no son un flujo, con un motivo entendible', async () => {
  const f = (nodes: unknown[], edges: unknown[] = []) => JSON.stringify({ nodes, edges })
  const ini = { id: 's', type: 'start' }
  for (const [x, motivo] of [
    ['{', /JSON válido/], ['[]', /formato de un flujo/], ['{"a":1}', /formato/], ['null', /formato/], [f([]), /formato/],
    [f([{ id: 'm', type: 'message' }]), /paso de inicio/], [f([ini, ini]), /mismo id/], [f([ini, { id: 'x', type: 'raro' }]), /"raro"/],
    [f([ini, { id: 'o', type: 'options', data: { options: [{ id: '1', label: 'a' }, { id: '1', label: 'b' }] } }]), /mismo id/],
  ] as const) assert.match((await G.importar(a.id, x, 'x.json', false))?.error ?? '', motivo, x)
  const largo = leerGrafo({ nodes: [ini, { id: 'm', type: 'message', data: { text: 'a'.repeat(5000), html: '<script>' } }], edges: [] }).grafo
  assert.deepEqual(largo.nodes[1].data, { text: 'a'.repeat(3000) })
})

test('no deja publicar un flujo que mandaría mensajes sin parar', async () => {
  const loco = { nodes: [{ id: 's', type: 'start' }, { id: 'a', type: 'message', data: { text: 'a' } }, { id: 'b', type: 'message', data: { text: 'b' } }],
    edges: [{ source: 's', target: 'a' }, { source: 'a', target: 'b' }, { source: 'b', target: 'a' }] }
  const antes = (await flujoActivo(a.id))!.id
  const r = await G.importar(a.id, JSON.stringify(loco), 'loco.json', true)
  assert.match(r!.error!, /dan vueltas/)
  assert.match((await G.activar(a.id, r!.id))!.error!, /dan vueltas/)
  assert.equal((await flujoActivo(a.id))!.id, antes)
  await G.eliminar(a.id, r!.id)
})

test('menú básico: reserva de punta a punta, y los atajos siguen andando', async () => {
  await publicar(a.id, plantilla('basica'))
  const di = chat(a.id)
  assert.match(await di('buenas'), /asistente de turnos de \*Dr\. dra-a\*[\s\S]*\*5\.\* Hablar/)
  assert.match(await di('3'), /OSEP[\s\S]*---\n¿Necesitás algo más/)
  assert.match(await di('1'), /Qué necesitás hacerte|necesitás hacerte/)
  await di('1')
  assert.match(await reservar(di, '30111222'), /quedó confirmado/)
  assert.equal((await turnoDe(di.numero))!.origen, 'whatsapp')
  assert.equal(await di('muchas gracias!'), '', 'no vuelve a saludar a quien se despide')
  assert.match(await di('mis turnos'), /Marta Diaz[\s\S]*Cancelar el turno/)
  await di('2')
  assert.match(await di('1'), /quedó cancelado/)
  assert.match(await di('turno'), /Para quién/)
  assert.match(await di('menú'), /Qué necesitás\? Respondé/)
  assert.match(await di('persona'), /Dejá tu mensaje/)
  assert.equal((await conv(di.jid))!.pide_atencion, 'Pidió hablar con una persona')
})

test('flujo corto: saluda, informa y reserva', async () => {
  await publicar(a.id, plantilla('corta'))
  const di = chat(a.id)
  assert.match(await di('hola'), /¡Hola! 👋 Soy el asistente de \*Dr\. dra-a\*[\s\S]*\*4\.\* Hablar/)
  assert.match(await di('3'), /Atendemos por:\n• OSEP[\s\S]*\n\n🕘 [^\n]*13[\s\S]*escribí \*turno\*/)
  assert.match(await di('turno'), /necesitás hacerte/)
  await di('1')
  assert.match(await reservar(di, '30111666'), /quedó confirmado/)
})

test('urgencia: no pregunta el tratamiento, y lo que contó queda en el turno', async () => {
  await publicar(a.id, plantilla('completa'))
  const di = chat(a.id)
  assert.match(await di('hola'), /bienvenido a \*Dr\. dra-a\*/)
  assert.match(await di('2'), /qué te pasó/)
  assert.match(await di('0'), /obra social/, 'dentro de una pregunta, "0" es una respuesta')
  await di('menu'); await di('2')
  assert.match(await di('Se me partió una muela'), /obra social/)
  assert.match(await reservar(di, '30111333'), /quedó confirmado/)
  const t = (await turnoDe(di.numero))!
  assert.equal(t.nota, 'Contame en una línea qué te pasó. Se me partió una muela')
  assert.equal((await consultarUno<{ nombre: string }>('SELECT nombre FROM servicios WHERE id = ?', [t.servicio_id]))!.nombre, 'Urgencia por dolor')
  assert.match(await di('menu'), /^Hola, Marta\. Tenés un turno el .+ a las \d\d:\d\d\./, 'ahora lo reconoce')

  // Si no reserva, sigue por la otra salida.
  const d2 = chat(a.id)
  await d2('hola'); await d2('2'); await d2('Me duele'); await d2('particular'); await d2('2')
  const hora = /(\d\d:\d\d)/.exec(await d2('otro dia').then(() => d2('3')))![1]
  await d2(hora); await d2('Juan Paz'); await d2('30111444')
  assert.match(await d2('3'), /no reservé nada[\s\S]*Le aviso al consultorio/)
  assert.equal((await conv(d2.jid))!.pide_atencion, 'Urgencia sin turno: Me duele')
})

test('lo que se pregunta después de reservar también va al turno', async () => {
  await publicar(a.id, { nodes: [{ id: 's', type: 'start' }, { id: 't', type: 'turno', data: { servicio: 'No existe' } }, { id: 'q', type: 'question', data: { text: 'Hola\n¿Tomás alguna medicación?', variable: 'med' } }, { id: 'f', type: 'end', data: { text: 'Anotado: {{med}}' } }],
    edges: [{ source: 's', target: 't' }, { source: 't', target: 'q', sourceHandle: 'hecho' }, { source: 'q', target: 'f' }] })
  const di = chat(a.id)
  assert.match(await di('hola'), /necesitás hacerte/, 'si el tratamiento ya no existe, lo pregunta')
  await di('1')
  assert.match(await reservar(di, '30111555'), /quedó confirmado[\s\S]*---\nHola\n¿Tomás/)
  assert.equal(await di('Ibuprofeno'), 'Anotado: Ibuprofeno')
  assert.equal((await turnoDe(di.numero))!.nota, '¿Tomás alguna medicación? Ibuprofeno')
})

test('respuestas guardadas: la más específica, palabras completas y con los datos completados', async () => {
  const g = async (palabras: string, respuesta: string) => assert.ok((await G.guardarRespuesta(a.id, { palabras, respuesta }))?.ok)
  await g('precio, cuánto sale', 'Depende del tratamiento. Soy {{profesional}}.')
  await g('precio, blanqueamiento', 'El blanqueamiento lo vemos en la consulta.')
  assert.ok((await G.guardarRespuesta(a.id, { palabras: 'a, b', respuesta: 'x' }))?.campos?.palabras)
  assert.match((await buscarRespuesta(a.id, '¿Qué PRECIO tiene el blanqueamiento?'))!, /blanqueamiento lo vemos/)
  assert.equal(await buscarRespuesta(a.id, 'los precios'), null)
  assert.equal(await buscarRespuesta(b.id, 'precio'), null, 'son de cada odontólogo')

  await publicar(a.id, plantilla('completa'))
  const di = chat(a.id)
  assert.match(await di('hola, cuanto sale una limpieza?'), /^Depende del tratamiento\. Soy Dr\. dra-a\.[\s\S]*menú/)
  await di('menu')
  assert.match(await di('y el blanqueamiento?'), /lo vemos en la consulta[\s\S]*---\n¿Seguimos\?/)
  assert.match(await di('4'), /Preguntame/)
  assert.match(await di('cuanto sale'), /Depende/)
  assert.match(await di('atienden perros'), /otras palabras/)
  assert.match(await di('menú'), /Qué necesitás/)
  await di('4'); await di('bla bla')
  assert.match(await di('ble ble'), /Dejá tu mensaje/)
  assert.equal((await conv(di.jid))!.pausado, 1)

  // También con la conversación original, y despierta al bot en modo "palabras".
  await G.original(a.id)
  await ejecutar("UPDATE configuracion SET bot_modo = 'palabras' WHERE odontologo_id = ?", [a.id])
  const d2 = chat(a.id)
  assert.equal(await d2('hola que tal'), '')
  assert.match(await d2('che cuanto sale'), /^Depende/)
  assert.match(await d2('1'), /necesitás hacerte/)
  await ejecutar("UPDATE configuracion SET bot_modo = 'siempre' WHERE odontologo_id = ?", [a.id])
})

test('cambiar el flujo en medio de una charla no la rompe', async () => {
  const id = await publicar(a.id, plantilla('basica'))
  const di = chat(a.id)
  await di('hola')
  await G.guardar(a.id, id, 'Otro', { nodes: [{ id: 's', type: 'start' }, { id: 'nuevo', type: 'message', data: { text: 'Hola nuevo' } }], edges: [{ source: 's', target: 'nuevo' }] })
  assert.match(await di('3'), /OSEP/, 'sin publicar, el bot sigue con la versión anterior')
  assert.equal((await flujos(a.id)).find((f) => f.id === id)!.sin_publicar, true)
  await G.activar(a.id, id)
  assert.equal(await di('3'), 'Hola nuevo')
  await publicar(a.id, plantilla('basica'))
  await di('hola'); await di('1')
  await G.original(a.id)
  assert.match(await di('1'), /obra social/, 'termina la reserva que había empezado')
})

test('la prueba del editor no escribe nada', async () => {
  const cuenta = async () => JSON.stringify(await Promise.all(['turnos', 'pacientes', 'wa_conversaciones', 'wa_salientes'].map((t) => consultar(`SELECT COUNT(*) n FROM ${t}`))))
  const antes = await cuenta()
  const g = plantilla('completa')
  let r = await G.simular(a.id, g, null, null, 'open')
  assert.match(r.respuestas[0], /Laura\. Tenés un turno el viernes/)
  assert.equal(r.nodo, 'menu')
  const di = async (t: string) => {
    const enviado = Object.freeze(r.estado)
    r = await G.simular(a.id, g, t, enviado, 'new')
    assert.notEqual(r.estado, enviado, 'nunca devuelve el mismo objeto que recibió')
    return r.respuestas.join('\n')
  }
  await di('2'); await di('Me duele'); await di('particular'); await di('2')
  assert.equal(r.nodo, 'turnourgente')
  const hora = /(\d\d:\d\d)/.exec(r.respuestas[0])![1]
  await di(hora); await di('Pedro Sosa'); await di('27888999')
  assert.match(await di('1'), new RegExp(`^${ACLARACION}Acá se reserva[\\s\\S]*qué te pasó\\. Me duele`))
  await di('menu')
  assert.match(await di('3'), new RegExp(ACLARACION))
  await di('menu'); assert.match(await di('5'), /te avisa: "Pidió/)
  assert.ok((await G.simular(a.id, g, 'x', { paso: 'dia', datos: {} }, 'new')).respuestas.length >= 0, 'un estado inventado no rompe nada')
  assert.equal(await cuenta(), antes)
})

test('nadie ve ni toca los flujos de otro', async () => {
  const id = await publicar(a.id, plantilla('basica'))
  const pausado = (await G.crear(a.id, 'Pausado', 'vacia'))!.id!
  const resp = (await consultarUno<{ id: number }>('SELECT id FROM respuestas WHERE odontologo_id = ? LIMIT 1', [a.id]))!.id
  const foto = async () => JSON.stringify([await flujos(a.id), await flujo(a.id, id), await consultar('SELECT * FROM respuestas WHERE odontologo_id = ?', [a.id])])
  const antes = await foto()
  assert.equal(await flujo(b.id, id), null)
  assert.equal(await G.descargar(b.id, id), null)
  assert.ok((await G.guardar(b.id, id, 'Robado', plantilla('vacia')))!.error)
  assert.ok((await G.activar(b.id, id))!.error)
  assert.ok((await G.eliminar(b.id, pausado))!.error)
  await G.original(b.id)
  await G.guardarRespuesta(b.id, { id: resp, palabras: 'robado', respuesta: 'robado' })
  await G.borrarRespuesta(b.id, resp)
  assert.equal(await foto(), antes)
  assert.equal(await flujoActivo(b.id), null)
  assert.match(await chat(b.id)('hola'), /Dr\. dr-b[\s\S]*Ver, cambiar/)
  assert.ok((await G.eliminar(a.id, id))!.error, 'el que está en uso no se borra')
})
