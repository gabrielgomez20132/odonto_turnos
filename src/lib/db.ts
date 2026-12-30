import mysql, { type Pool, type PoolConnection, type ResultSetHeader } from 'mysql2/promise'

// En desarrollo Next recarga los módulos: guardamos el pool en globalThis para no abrir conexiones de más.
const global_ = globalThis as unknown as { __odontoPool?: Pool }

export function opcionesConexion() {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    charset: 'utf8mb4',
    // MySQL 8 pide la clave pública del servidor para validar la contraseña. En la misma máquina o red de
    // Docker alcanza con pedírsela; si la base está en otro servidor, usar DB_SSL=true para cifrar la conexión.
    ...(process.env.DB_SSL === 'true' ? { ssl: {} } : { allowPublicKeyRetrieval: true }),
  }
}

export function pool(): Pool {
  global_.__odontoPool ??= mysql.createPool({
    ...opcionesConexion(),
    database: process.env.DB_NAME || 'odonto_turnos',
    connectionLimit: 10,
    dateStrings: true,
    // TINYINT(1) se lee como booleano.
    typeCast(field, next) {
      if (field.type === 'TINY' && field.length === 1) {
        const v = field.string()
        return v === null ? null : v === '1'
      }
      return next()
    },
  })
  return global_.__odontoPool
}

export type Conexion = Pool | PoolConnection

export async function consultar<T>(sql: string, params: unknown[] = [], con: Conexion = pool()): Promise<T[]> {
  const [filas] = await con.query(sql, params)
  return filas as T[]
}

export async function consultarUno<T>(sql: string, params: unknown[] = [], con: Conexion = pool()): Promise<T | null> {
  return (await consultar<T>(sql, params, con))[0] ?? null
}

export async function ejecutar(sql: string, params: unknown[] = [], con: Conexion = pool()): Promise<ResultSetHeader> {
  const [r] = await con.query(sql, params)
  return r as ResultSetHeader
}

export async function transaccion<T>(fn: (con: PoolConnection) => Promise<T>): Promise<T> {
  const con = await pool().getConnection()
  try {
    await con.beginTransaction()
    const r = await fn(con)
    await con.commit()
    return r
  } catch (e) {
    await con.rollback()
    throw e
  } finally {
    con.release()
  }
}

export function esDuplicado(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'ER_DUP_ENTRY'
}
