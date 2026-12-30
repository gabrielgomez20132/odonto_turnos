// Los tests usan una base aparte (<DB_NAME>_test) que se crea de cero en cada corrida.
import { execFileSync } from 'node:child_process'
import mysql from 'mysql2/promise'
import { cargarEnv } from '../src/lib/env'

cargarEnv()
process.env.DB_NAME = `${process.env.DB_NAME || 'odonto_turnos'}_test`
const { ejecutar, opcionesConexion, pool } = await import('../src/lib/db')

const con = await mysql.createConnection(opcionesConexion())
await con.query(`DROP DATABASE IF EXISTS \`${process.env.DB_NAME}\``)
await con.end()
execFileSync(process.execPath, ['--import', 'tsx', 'scripts/db-setup.ts'], { env: process.env, stdio: 'pipe' })

// Agenda conocida para los tests: todos los días de 9 a 13, sin feriados.
await ejecutar('DELETE FROM bloqueos')
await ejecutar('DELETE FROM horarios')
for (let d = 0; d < 7; d++) await ejecutar("INSERT INTO horarios (dia_semana, desde, hasta) VALUES (?, '09:00', '13:00')", [d])

export const cerrar = () => pool().end()
