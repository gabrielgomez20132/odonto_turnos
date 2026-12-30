// Crea la base, las tablas y los datos iniciales. Se puede correr más de una vez: no pisa lo que ya cargaste.
import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import mysql from 'mysql2/promise'
import { cargarEnv } from '../src/lib/env'
import { ejecutar, opcionesConexion, pool } from '../src/lib/db'
import { feriados } from '../src/lib/feriados'
import { hoy } from '../src/lib/fechas'

// Con Docker las variables llegan del entorno y no hace falta el archivo.
if (!process.env.DB_HOST && !existsSync('.env')) {
  copyFileSync('.env.example', '.env')
  console.log('Creé el archivo .env a partir de .env.example. Si tu MySQL usa otra contraseña, cambiala ahí.')
}
cargarEnv()

const base = process.env.DB_NAME || 'odonto_turnos'
if (!/^\w+$/.test(base)) throw new Error('DB_NAME solo puede tener letras, números y guion bajo.')

async function preparar() {
  const con = await mysql.createConnection({ ...opcionesConexion(), multipleStatements: true })
  await con.query(`CREATE DATABASE IF NOT EXISTS \`${base}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
  await con.query(`USE \`${base}\``)
  await con.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  await con.end()

  const c = await ejecutar(
    `INSERT IGNORE INTO configuracion (id, nombre_consultorio, nombre_profesional, presentacion, localidad)
     VALUES (1, 'Consultorio Odontológico', '', '', 'San Fernando del Valle de Catamarca')`)
  await ejecutar(`INSERT IGNORE INTO wa_estado (id) VALUES (1)`)
  if (!c.affectedRows) return

  const carnet = 'Traé tu credencial (física o digital) y el DNI.'
  const obras: [string, string, boolean, boolean, number][] = [
    ['OSEP (Catamarca)', carnet, true, true, 10],
    ['OSDE', carnet, true, true, 20],
    ['Swiss Medical', carnet, true, true, 30],
    ['Particular', '', false, true, 90],
    // Cargadas pero apagadas: el odontólogo prende las que correspondan desde el backoffice.
    ...['PAMI', 'Galeno', 'Medifé', 'Sancor Salud', 'IOSFA', 'OSECAC', 'Unión Personal', 'Prevención Salud']
      .map((n): [string, string, boolean, boolean, number] => [n, carnet, true, false, 50]),
  ]
  for (const o of obras) await ejecutar('INSERT IGNORE INTO obras_sociales (nombre, indicaciones, pide_credencial, activa, orden) VALUES (?)', [o])

  const servicios: [string, string, number, number][] = [
    ['Consulta y diagnóstico', 'Primera visita, revisión general y plan de tratamiento.', 30, 10],
    ['Limpieza dental', 'Remoción de sarro y pulido.', 30, 20],
    ['Arreglo de caries', 'Restauración de una pieza.', 60, 30],
    ['Tratamiento de conducto', 'Endodoncia de una pieza. Puede llevar más de una sesión.', 90, 40],
    ['Extracción', 'Extracción simple.', 60, 50],
    ['Urgencia por dolor', 'Dolor, golpe o pieza rota.', 30, 60],
  ]
  for (const s of servicios) await ejecutar('INSERT IGNORE INTO servicios (nombre, descripcion, duracion_min, orden) VALUES (?)', [s])

  for (const d of [1, 2, 3, 4, 5]) {
    await ejecutar('INSERT INTO horarios (dia_semana, desde, hasta) VALUES (?), (?)', [[d, '09:00', '13:00'], [d, '17:00', '21:00']])
  }

  // Feriados nacionales de este año y el próximo: el odontólogo puede sacar los que quiera atender.
  const anio = Number(hoy().slice(0, 4))
  for (const f of [...feriados(anio), ...feriados(anio + 1)].filter((x) => x.fecha >= hoy())) {
    await ejecutar('INSERT INTO bloqueos (fecha_desde, fecha_hasta, motivo) VALUES (?)', [[f.fecha, f.fecha, f.motivo]])
  }
}

try {
  await preparar()
} catch (e) {
  const c = (e as { code?: string }).code
  const ayuda = c === 'ECONNREFUSED' ? 'MySQL no responde. ¿Está prendido? Revisá DB_HOST y DB_PORT en el archivo .env.'
    : c === 'ER_ACCESS_DENIED_ERROR' ? 'MySQL rechazó el usuario o la contraseña. Corregí DB_USER y DB_PASSWORD en el archivo .env y volvé a correr este comando.' : null
  if (!ayuda) throw e
  console.error(ayuda)
  process.exit(1)
}
console.log(`Listo. La base "${base}" está preparada.`)
await pool().end()
