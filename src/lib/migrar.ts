import { readdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import mysql, { type Connection } from 'mysql2/promise'
import { opcionesConexion } from './db'

// Migraciones y seeders de una sola pasada. Cada archivo de db/migraciones se aplica una vez, en orden,
// y queda anotado en la tabla "migraciones". Puede ser .sql, o .ts si exporta `aplicar(con)`.

const CARPETA = path.join(process.cwd(), 'db', 'migraciones')

export async function migrar(avisar: (m: string) => void = console.log): Promise<number> {
  const base = process.env.DB_NAME || 'odonto_turnos'
  if (!/^\w+$/.test(base)) throw new Error('DB_NAME solo puede tener letras, números y guion bajo.')
  const con = await mysql.createConnection({ ...opcionesConexion(), multipleStatements: true })
  try {
    await con.query(`CREATE DATABASE IF NOT EXISTS \`${base}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
    await con.query(`USE \`${base}\``)
    // Dos deploys a la vez no pueden migrar al mismo tiempo.
    const [[c]] = await con.query<mysql.RowDataPacket[]>("SELECT GET_LOCK(CONCAT('migrar_', DATABASE()), 30) AS ok")
    if (c.ok !== 1) throw new Error('Hay otra migración en curso.')
    await con.query(`CREATE TABLE IF NOT EXISTS migraciones (nombre VARCHAR(120) NOT NULL PRIMARY KEY, aplicada_en DATETIME NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)
    const [hechas] = await con.query<mysql.RowDataPacket[]>('SELECT nombre FROM migraciones')
    const ya = new Set(hechas.map((x) => x.nombre))
    // 001_x.ts puede usar 001_x.sql como insumo: en ese caso manda el .ts.
    const archivos = readdirSync(CARPETA).filter((f) => /^\d{3}_.+\.(sql|ts)$/.test(f)).sort()
    const nombres = [...new Set(archivos.map((f) => f.replace(/\.(sql|ts)$/, '')))]
    let n = 0
    for (const nombre of nombres) {
      if (ya.has(nombre)) continue
      avisar(`Aplicando ${nombre}…`)
      if (archivos.includes(`${nombre}.ts`)) {
        const m = (await import(pathToFileURL(path.join(CARPETA, `${nombre}.ts`)).href)) as { aplicar: (c: Connection, leer: (f: string) => string) => Promise<void> }
        await m.aplicar(con, (f) => readFileSync(path.join(CARPETA, f), 'utf8'))
      } else await con.query(readFileSync(path.join(CARPETA, `${nombre}.sql`), 'utf8'))
      await con.query('INSERT INTO migraciones (nombre, aplicada_en) VALUES (?, UTC_TIMESTAMP())', [nombre])
      n++
    }
    return n
  } finally {
    await con.end()
  }
}
