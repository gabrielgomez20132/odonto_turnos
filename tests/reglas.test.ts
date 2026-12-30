import assert from 'node:assert/strict'
import { test } from 'node:test'
import { elegir, leerDia, leerHora } from '../src/bot/texto'
import { resumenHorarios } from '../src/lib/catalogo'
import { calcularFranjas, ocupadosDelDia } from '../src/lib/disponibilidad'
import { diaSemana, hoy, sumarDias } from '../src/lib/fechas'
import { feriados } from '../src/lib/feriados'
import { mostrarTelefono, normalizarTelefono } from '../src/lib/telefono'
import { dniValido, nombreValido } from '../src/lib/validar'

test('teléfonos argentinos escritos de cualquier forma', () => {
  for (const t of ['3834123456', '0383 15 4123456', '383-15-412-3456', '+54 9 383 412 3456', '54 383 4123456', '5493834123456', '(0383) 4123456', '549 0383 4123456'])
    assert.equal(normalizarTelefono(t), '5493834123456', t)
  assert.equal(normalizarTelefono('11 15 2345 6789'), '5491123456789')
  assert.equal(normalizarTelefono('03834 15 123456'), '5493834123456')
  assert.equal(normalizarTelefono('+56 9 1234 5678'), '56912345678')
  for (const t of ['4123456', 'hola', '', '123']) assert.equal(normalizarTelefono(t), null, t)
  assert.equal(mostrarTelefono('5493834123456'), '383 412-3456')
})

test('dni y nombre', () => {
  assert.equal(dniValido('30.123.456'), '30123456')
  assert.equal(dniValido('123'), null)
  assert.equal(nombreValido('  Laura   Gómez '), 'Laura Gómez')
  assert.equal(nombreValido('Laura'), null)
})

const base = { fecha: '2027-01-04', intervalo: 30, horarios: [{ id: 1, consultorio_id: 1, dia_semana: 1, desde: '09:00', hasta: '11:00' }], desdeAbs: 0 }
const libres = (f: { hora: string; libre: boolean }[]) => f.filter((x) => x.libre).map((x) => x.hora)

test('un turno largo no se ofrece si no entra antes del cierre ni encima de otro', () => {
  assert.deepEqual(libres(calcularFranjas({ ...base, duracion: 60, ocupados: [] })), ['09:00', '09:30', '10:00'])
  assert.deepEqual(libres(calcularFranjas({ ...base, duracion: 60, ocupados: [{ desde: 570, hasta: 600 }] })), ['10:00'])
  assert.deepEqual(libres(calcularFranjas({ ...base, duracion: 30, ocupados: [{ desde: 570, hasta: 600 }] })), ['09:00', '10:00', '10:30'])
  assert.deepEqual(calcularFranjas({ ...base, fecha: '2027-01-05', duracion: 30, ocupados: [] }), [])
})

test('bloqueos de día completo y por horas', () => {
  const b = { id: 1, consultorio_id: null, fecha_desde: '2027-01-04', fecha_hasta: '2027-01-10', hora_desde: null, hora_hasta: null, motivo: '' }
  assert.deepEqual(libres(calcularFranjas({ ...base, duracion: 30, ocupados: ocupadosDelDia(base.fecha, [], [b]) })), [])
  const parcial = { ...b, hora_desde: '09:00', hora_hasta: '10:00' }
  assert.deepEqual(libres(calcularFranjas({ ...base, duracion: 30, ocupados: ocupadosDelDia(base.fecha, [], [parcial]) })), ['10:00', '10:30'])
})

test('el bot entiende opciones, días y horas escritas a mano', () => {
  const ops = ['OSEP (Catamarca)', 'OSDE', 'Swiss Medical', 'Particular'].map((t) => ({ valor: t, texto: t }))
  assert.equal(elegir('la 2', ops)?.valor, 'OSDE')
  assert.equal(elegir('tengo osep', ops)?.valor, 'OSEP (Catamarca)')
  assert.equal(elegir('Swiss', ops)?.valor, 'Swiss Medical')
  assert.equal(elegir('9', ops), null)
  const horas = ['09:00', '10:00', '10:30', '17:00', '17:30']
  assert.equal(leerHora('10', horas), '10:00')
  assert.equal(leerHora('a las 10 y media', horas), '10:30')
  assert.equal(leerHora('5 de la tarde', horas), '17:00')
  assert.equal(leerHora('17.30', horas), '17:30')
  assert.equal(leerHora('11:00', horas), null)
  assert.equal(leerHora('5/1', horas), null)
  assert.equal(leerDia('mañana'), sumarDias(hoy(), 1))
  assert.equal(diaSemana(leerDia('el viernes')!), 5)
})

test('feriados 2027', () => {
  const f = Object.fromEntries(feriados(2027).map((x) => [x.motivo + x.fecha.slice(5), x.fecha]))
  for (const k of ['Viernes Santo03-26', 'Carnaval02-08', 'Carnaval02-09', 'Paso a la Inmortalidad de Güemes06-21', 'Paso a la Inmortalidad de San Martín08-16'])
    assert.ok(f[k], k)
})

test('resumen de horarios agrupa días iguales', () => {
  const hs = [1, 2, 3, 4, 5].map((d) => ({ id: d, consultorio_id: 1, dia_semana: d, desde: '09:00', hasta: '13:00' }))
  assert.deepEqual(resumenHorarios([...hs, { id: 9, consultorio_id: 1, dia_semana: 6, desde: '10:00', hasta: '12:00' }]),
    [{ dias: 'Lunes a viernes', franjas: '9:00 a 13:00' }, { dias: 'Sábado', franjas: '10:00 a 12:00' }])
})
