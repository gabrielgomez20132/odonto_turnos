import mysql from 'mysql2/promise'
import { consultar, ejecutar, opcionesConexion } from '@/lib/db'
import { cargarEnv } from '@/lib/env'
import { Conexion } from './conexion'
import { prepararRecordatorios } from './tareas'

// Proceso del bot: un WhatsApp por odontólogo. Corre aparte de la web y se comunican por MySQL:
// el backoffice deja un comando en wa_estado y este proceso le devuelve el QR y el estado.

cargarEnv()
const log = (m: string) => console.log(`[bot] ${m}`)
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))
const conexiones = new Map<number, Conexion>()

type Fila = { id: number; slug: string; estado: 'activo' | 'suspendido'; comando: 'vincular' | 'desvincular' | null; sesion: number }

/** Compara lo que debería estar conectado con lo que está, y corrige. También atiende los comandos. */
async function sincronizar() {
  const filas = await consultar<Fila>(
    `SELECT o.id, o.slug, o.estado, w.comando, EXISTS (SELECT 1 FROM wa_sesion s WHERE s.odontologo_id = o.id AND s.tipo = 'creds' AND s.valor LIKE '%"me":{%') AS sesion
     FROM odontologos o JOIN wa_estado w ON w.odontologo_id = o.id`)
  for (const f of filas) {
    try {
      let c = conexiones.get(f.id)
      if (f.comando) await ejecutar('UPDATE wa_estado SET comando = NULL WHERE odontologo_id = ?', [f.id])
      if (f.estado === 'suspendido') {
        if (c) { await c.detener(); conexiones.delete(f.id); log(`${f.slug}: suspendido, se desconecta.`) }
        continue
      }
      if (f.comando === 'desvincular') {
        await (c ?? new Conexion(f.id, f.slug)).desvincular()
        conexiones.delete(f.id)
      } else if (f.comando === 'vincular' || (f.sesion && !c)) {
        if (!c) conexiones.set(f.id, (c = new Conexion(f.id, f.slug)))
        if (f.comando) await c.vincular()
        else { await c.conectar(); await dormir(1500) } // al arrancar, de a una
      }
    } catch (e) {
      log(`${f.slug}: ${(e as Error).message}`)
      if (!conexiones.get(f.id)?.activa) conexiones.delete(f.id) // se reintenta en la próxima vuelta
    }
  }
  return filas.filter((f) => f.estado === 'activo')
}

async function principal() {
  // Dos bots con las mismas sesiones se echan uno al otro: este candado lo evita.
  const candado = await mysql.createConnection({ ...opcionesConexion(), database: process.env.DB_NAME || 'odonto_turnos' })
  const [[r]] = await candado.query<mysql.RowDataPacket[]>("SELECT GET_LOCK(CONCAT('bot_', DATABASE()), 20) AS ok")
  if (r.ok !== 1) {
    log('Ya hay un bot funcionando con esta base de datos. Cerralo antes de abrir otro.')
    process.exit(1)
  }
  candado.on('error', () => { log('Se cortó la conexión con MySQL.'); process.exit(1) })

  await ejecutar("UPDATE wa_salientes SET estado = 'error', detalle = 'El bot se cerró mientras lo enviaba' WHERE estado = 'enviando'")
  await ejecutar("UPDATE wa_estado SET estado = 'desconectado', qr = NULL")
  log('Listo. Cada odontólogo vincula su WhatsApp desde su backoffice.')

  for (let vuelta = 0; ; vuelta++) {
    try {
      const activos = await sincronizar()
      if (vuelta % 5 === 0) {
        await candado.query('SELECT 1')
        await ejecutar('UPDATE wa_estado SET latido_en = UTC_TIMESTAMP()')
      }
      if (vuelta % 30 === 0) {
        for (const a of activos) await prepararRecordatorios(a.id).catch((e) => log(`${a.slug}: recordatorios: ${e.message}`))
        await ejecutar('DELETE FROM wa_conversaciones WHERE atendido = 0 AND silenciado = 0 AND pausado_hasta < UTC_TIMESTAMP()')
      }
      for (const c of conexiones.values()) c.despachar()
    } catch (e) {
      log(`Error: ${(e as Error).message}`)
      await dormir(5000)
    }
    await dormir(2000)
  }
}

// La librería de WhatsApp puede dejar una promesa suelta al cortarse una conexión: no tiene que tirar a los demás.
process.on('unhandledRejection', (e) => log(`Aviso: ${(e as Error)?.message ?? e}`))
for (const señal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(señal, async () => {
    await Promise.allSettled([...conexiones.values()].map((c) => c.detener()))
    process.exit(0)
  })
}
principal().catch((e) => {
  log(e.code === 'ECONNREFUSED' ? 'No pude conectarme a MySQL. ¿Está prendido? Revisá el archivo .env.'
    : e.code === 'ER_NO_SUCH_TABLE' ? 'Faltan tablas. Corré "npm run db:setup".' : `No pude arrancar: ${e.message}`)
  process.exit(1)
})
