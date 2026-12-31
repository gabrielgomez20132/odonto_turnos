// La base de la primera versión (un solo consultorio) pasa al esquema nuevo sin perder nada.
import { cerrar, migrar, vaciar } from './preparar'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import mysql from 'mysql2/promise'
import { consultorios, horarios, obrasSociales } from '../src/lib/catalogo'
import { consultar, consultarUno, opcionesConexion } from '../src/lib/db'
import { turnoPorToken } from '../src/lib/turnos'
import { webPublicada } from '../src/lib/web'

after(cerrar)

test('migra los datos de la versión 1 y correr de nuevo no hace nada', async () => {
  await vaciar()
  const con = await mysql.createConnection({ ...opcionesConexion(), multipleStatements: true })
  await con.query(`CREATE DATABASE ${process.env.DB_NAME} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE ${process.env.DB_NAME}`)
  await con.query(readFileSync('tests/v1.sql', 'utf8'))
  await con.query(`UPDATE configuracion SET nombre_profesional = 'Dra. Ana Pérez', presentacion = 'Hola', direccion = 'Rivadavia 850';
    INSERT INTO usuarios (nombre, email, clave_hash, creado_en) VALUES ('Ana', 'ana@example.com', 'scrypt$x$y', NOW());
    INSERT INTO pacientes (id, nombre, dni, telefono, obra_social_id, creado_en) VALUES (7, 'Laura Gómez', '30123456', '5493834123456', 2, NOW());
    INSERT INTO turnos (token, paciente_id, servicio_id, obra_social_id, fecha, hora_inicio, hora_fin, estado, origen, creado_en, actualizado_en)
      VALUES ('0123456789abcdef0123456789abcdef', 7, 1, 2, '2027-01-05', '10:00', '10:30', 'confirmado', 'web', NOW(), NOW())`)
  await con.end()

  assert.equal(await migrar(() => {}), 2)
  const o = await consultarUno<{ id: number; slug: string }>('SELECT * FROM odontologos')
  assert.deepEqual([o!.id, o!.slug], [1, 'dra-ana-perez'])
  const t = await turnoPorToken(1, '0123456789abcdef0123456789abcdef')
  assert.deepEqual([t!.paciente, t!.obra_social, t!.direccion, t!.hora_inicio], ['Laura Gómez', 'OSDE', 'Rivadavia 850', '10:00'])
  assert.equal((await consultorios(1)).length, 1)
  assert.equal((await horarios(1)).length, 10)
  assert.equal((await obrasSociales(1)).length, 12)
  assert.equal((await consultar('SELECT * FROM bloqueos WHERE odontologo_id = 1')).length, (await consultar('SELECT * FROM v1_bloqueos')).length)
  assert.equal((await consultarUno<{ clave_hash: string }>("SELECT clave_hash FROM usuarios WHERE email = 'ana@example.com'"))!.clave_hash, 'scrypt$x$y')
  const sobre = (await webPublicada(1)).secciones.find((s) => s.tipo === 'sobre')
  assert.equal(sobre && 'texto' in sobre && sobre.texto, 'Hola')
  assert.equal((await consultar('SELECT * FROM v1_turnos')).length, 1, 'las tablas viejas quedan guardadas')
  assert.equal(await migrar(() => {}), 0)
})
