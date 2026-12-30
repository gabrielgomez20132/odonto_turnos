import makeWASocket, {
  Browsers, DisconnectReason, fetchLatestWaWebVersion, jidNormalizedUser, makeCacheableSignalKeyStore,
  type WAMessage, type WASocket, type WAVersion,
} from 'baileys'
import mysql from 'mysql2/promise'
import pino from 'pino'
import { consultarUno, ejecutar, opcionesConexion } from '@/lib/db'
import { cargarEnv } from '@/lib/env'
import { pausar, procesar } from './conversacion'
import { borrarSesion, haySesion, sesionMySQL } from './sesion-mysql'
import { despacharCola, prepararRecordatorios } from './tareas'

// Proceso del bot. Corre aparte de la web y se comunican por MySQL:
// el backoffice deja un comando en wa_estado y este proceso le devuelve el QR y el estado.

cargarEnv()
const log = (m: string) => console.log(`[bot] ${m}`)
const logger = pino({ level: process.env.BOT_LOG || 'silent' })
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))

let sock: WASocket | null = null
let conectado = false
let intentos = 0
let huboQr = false
let version: WAVersion | undefined
let reconexion: NodeJS.Timeout | undefined
const propios = new Set<string>() // ids de los mensajes que mandó el bot

type Estado = { estado: 'desconectado' | 'conectando' | 'qr' | 'conectado'; qr?: string | null; aviso?: string | null; telefono?: string | null; nombre?: string | null }
const publicar = (e: Estado) => ejecutar(
  'UPDATE wa_estado SET estado = ?, qr = ?, aviso = ?, telefono = COALESCE(?, telefono), nombre = COALESCE(?, nombre), latido_en = UTC_TIMESTAMP() WHERE id = 1',
  [e.estado, e.qr ?? null, e.aviso ?? null, e.telefono ?? null, e.nombre ?? null])

async function conectar() {
  clearTimeout(reconexion)
  const { state, saveCreds } = await sesionMySQL()
  const s = makeWASocket({
    auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, logger) },
    logger,
    browser: Browsers.appropriate('Turnos'),
    ...(version ? { version } : {}),
    markOnlineOnConnect: false, // para que al odontólogo le sigan sonando las notificaciones en el celular
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    emitOwnEvents: false,
  })
  sock = s
  s.ev.on('creds.update', () => { saveCreds().catch((e) => log(`No pude guardar la sesión: ${e.message}`)) })
  s.ev.on('messages.upsert', ({ messages, type }) => {
    if (type === 'notify') for (const m of messages) enFila(m)
  })
  s.ev.on('connection.update', (u) => { alCambiar(s, u).catch((e) => log(`Error de conexión: ${e.message}`)) })
}

async function alCambiar(s: WASocket, u: { connection?: string; qr?: string; lastDisconnect?: { error?: Error } }) {
  if (s !== sock) return // evento de una conexión vieja
  if (u.qr) {
    huboQr = true
    log('Código QR listo: abrí el backoffice, sección WhatsApp, y escanealo.')
    await publicar({ estado: 'qr', qr: u.qr })
  }
  if (u.connection === 'open') {
    conectado = true
    intentos = 0
    const tel = s.user?.id ? jidNormalizedUser(s.user.id).split('@')[0] : null
    log(`Conectado${tel ? ` con el número ${tel}` : ''}.`)
    await publicar({ estado: 'conectado', telefono: tel, nombre: s.user?.name || s.user?.notify })
  }
  if (u.connection !== 'close') return

  conectado = false
  sock = null
  const codigo = (u.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode
  if (codigo === DisconnectReason.loggedOut) {
    await borrarSesion()
    log('El teléfono desvinculó esta sesión.')
    return publicar({ estado: 'desconectado', aviso: 'Se cerró la sesión desde el teléfono. Volvé a vincularlo para que el bot siga respondiendo.' })
  }
  if (codigo === DisconnectReason.connectionReplaced) {
    return publicar({ estado: 'desconectado', aviso: 'Esta sesión se abrió en otro lugar. ¿Hay otra copia del bot funcionando?' })
  }
  const vinculado = await haySesion()
  if (codigo === DisconnectReason.restartRequired) return conectar() // normal justo después de escanear
  if (!vinculado && huboQr && codigo === DisconnectReason.timedOut) {
    huboQr = false
    await borrarSesion()
    return publicar({ estado: 'desconectado', aviso: 'El código venció sin que lo escanearas. Pedí uno nuevo.' })
  }
  if (codigo === 405) {
    // WhatsApp rechazó la versión que trae la librería: probamos con la más nueva.
    version = (await fetchLatestWaWebVersion()).version
  }
  intentos++
  if (!vinculado && intentos > 4) {
    intentos = 0
    return publicar({ estado: 'desconectado', aviso: 'No pudimos comunicarnos con WhatsApp. Revisá la conexión a internet y probá de nuevo.' })
  }
  const espera = Math.min(60_000, 2000 * 2 ** Math.min(intentos, 5))
  log(`Conexión cortada (código ${codigo ?? 'desconocido'}). Reintento en ${espera / 1000} s.`)
  await publicar({ estado: 'conectando', aviso: vinculado ? 'Se cortó la conexión. Estamos reintentando.' : null })
  reconexion = setTimeout(() => { conectar().catch((e) => log(e.message)) }, espera)
}

// ── Mensajes ────────────────────────────────────────────────────────

const filas = new Map<string, Promise<void>>()
/** Atiende los mensajes de cada chat en orden, sin frenar a los demás. */
function enFila(m: WAMessage) {
  const jid = m.key.remoteJid
  if (!jid) return
  const p = (filas.get(jid) ?? Promise.resolve())
    .then(() => atender(m))
    .catch((e) => log(`Error al responder: ${e.stack ?? e}`))
    .finally(() => { if (filas.get(jid) === p) filas.delete(jid) })
  filas.set(jid, p)
}

function textoDe(m: WAMessage): string {
  const x = m.message?.ephemeralMessage?.message ?? m.message
  return x?.conversation || x?.extendedTextMessage?.text || x?.buttonsResponseMessage?.selectedDisplayText || ''
}

/** Un chat puede venir identificado por número (@s.whatsapp.net) o por un id privado (@lid). */
async function telefonoDe(s: WASocket, m: WAMessage): Promise<string | null> {
  const candidatos = [m.key.remoteJid, m.key.remoteJidAlt]
  if (m.key.remoteJid?.endsWith('@lid') && !m.key.remoteJidAlt) {
    candidatos.push(await s.signalRepository.lidMapping.getPNForLID(m.key.remoteJid).catch(() => null) ?? undefined)
  }
  const pn = candidatos.find((j) => j?.endsWith('@s.whatsapp.net'))
  return pn ? jidNormalizedUser(pn).split('@')[0] : null
}

async function atender(m: WAMessage) {
  const s = sock
  const jid = m.key.remoteJid!
  // Solo chats de a dos: ni grupos, ni estados, ni canales.
  if (!s || !(jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid'))) return
  if (m.key.id && propios.has(m.key.id)) return
  const telefono = await telefonoDe(s, m)
  if (m.key.fromMe) return pausar(jid, telefono) // escribió el odontólogo desde su celular
  // Al reconectar llegan mensajes viejos: contestar algo de hace horas queda raro.
  if (Date.now() / 1000 - Number(m.messageTimestamp ?? 0) > 600) return

  const respuestas = await procesar({ jid, telefono, nombre: m.pushName ?? '', texto: textoDe(m) })
  if (!respuestas.length) return
  await s.readMessages([m.key]).catch(() => {})
  for (const texto of respuestas) {
    await s.sendPresenceUpdate('composing', jid).catch(() => {})
    await dormir(600 + Math.min(1400, texto.length * 6))
    await enviar(s, jid, texto)
  }
}

async function enviar(s: WASocket, jid: string, texto: string) {
  const r = await s.sendMessage(jid, { text: texto })
  if (r?.key.id) {
    propios.add(r.key.id)
    if (propios.size > 500) propios.delete(propios.values().next().value!)
  }
}

async function enviarAviso(telefono: string, texto: string): Promise<string | null> {
  if (!sock || !conectado) throw new Error('WhatsApp no está conectado')
  const [r] = (await sock.onWhatsApp(telefono)) ?? []
  if (!r?.exists) return 'Ese número no tiene WhatsApp.'
  await enviar(sock, r.jid, texto)
  await dormir(1500 + Math.random() * 2500) // de a poco, para no parecer envío masivo
  return null
}

// ── Ciclo principal ─────────────────────────────────────────────────

async function atenderComando() {
  const e = await consultarUno<{ comando: 'vincular' | 'desvincular' | null }>('SELECT comando FROM wa_estado WHERE id = 1')
  if (!e?.comando) return
  await ejecutar('UPDATE wa_estado SET comando = NULL WHERE id = 1')
  clearTimeout(reconexion)
  const viejo = sock
  if (e.comando === 'vincular') {
    if (conectado) return
    sock = null
    viejo?.end(undefined)
    if (!(await haySesion())) await borrarSesion()
    intentos = 0
    huboQr = false
    await publicar({ estado: 'conectando' })
    await conectar()
  } else {
    sock = null
    conectado = false
    await viejo?.logout().catch(() => {})
    await borrarSesion()
    await ejecutar("UPDATE wa_estado SET estado = 'desconectado', qr = NULL, telefono = NULL, nombre = NULL, aviso = NULL WHERE id = 1")
    log('WhatsApp desvinculado.')
  }
}

async function principal() {
  // Dos bots con la misma sesión se echan uno al otro: este candado lo evita.
  const candado = await mysql.createConnection({ ...opcionesConexion(), database: process.env.DB_NAME || 'odonto_turnos' })
  const [[r]] = await candado.query<mysql.RowDataPacket[]>("SELECT GET_LOCK(CONCAT('bot_', DATABASE()), 0) AS ok")
  if (r.ok !== 1) {
    log('Ya hay un bot funcionando con esta base de datos. Cerralo antes de abrir otro.')
    process.exit(1)
  }
  candado.on('error', () => { log('Se cortó la conexión con MySQL.'); process.exit(1) })

  await ejecutar("UPDATE wa_salientes SET estado = 'error', detalle = 'El bot se cerró mientras lo enviaba' WHERE estado = 'enviando'")
  if (await haySesion()) {
    await publicar({ estado: 'conectando' })
    await conectar()
  } else {
    await publicar({ estado: 'desconectado' })
    log('Todavía no hay un teléfono vinculado. Entrá al backoffice, sección WhatsApp, para escanear el QR.')
  }

  let vuelta = 0
  for (;;) {
    try {
      await atenderComando()
      if (vuelta % 5 === 0) {
        await candado.query('SELECT 1')
        await ejecutar('UPDATE wa_estado SET latido_en = UTC_TIMESTAMP() WHERE id = 1')
      }
      if (vuelta % 30 === 0) {
        await prepararRecordatorios()
        await ejecutar('DELETE FROM wa_conversaciones WHERE atendido = 0 AND silenciado = 0 AND pausado_hasta < UTC_TIMESTAMP()')
      }
      if (conectado) await despacharCola(enviarAviso)
    } catch (e) {
      log(`Error: ${(e as Error).message}`)
      await dormir(5000)
    }
    vuelta++
    await dormir(2000)
  }
}

for (const señal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(señal, async () => {
    sock?.end(undefined)
    await publicar({ estado: 'desconectado' }).catch(() => {})
    process.exit(0)
  })
}
principal().catch((e) => {
  log(e.code === 'ECONNREFUSED' ? 'No pude conectarme a MySQL. ¿Está prendido? Revisá el archivo .env.' : `No pude arrancar: ${e.message}`)
  process.exit(1)
})
