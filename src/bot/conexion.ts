import makeWASocket, {
  DisconnectReason, fetchLatestBaileysVersion, jidNormalizedUser, makeCacheableSignalKeyStore, normalizeMessageContent,
  type WAMessage, type WASocket, type WAVersion,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import { ejecutar } from '@/lib/db'
import { pausar, procesar } from './conversacion'
import { borrarSesion, haySesion, sesionMySQL } from './sesion-mysql'
import { despacharCola } from './tareas'

// Una Conexion por odontólogo: su QR, su sesión y sus mensajes. Un problema en una no toca a las demás.
// La forma de conectar es la del gateway de break_crm, que ya funciona en producción.

const logger = pino({ level: process.env.BOT_LOG || 'silent' })
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))

let version: { v: WAVersion; en: number } | null = null
/** Versión vigente de WhatsApp Web. Si no se puede consultar, se usa la última conocida o la que trae la librería. */
async function versionWA(): Promise<WAVersion | undefined> {
  if (version && Date.now() - version.en < 6 * 3600_000) return version.v
  try {
    const r = await Promise.race([fetchLatestBaileysVersion(), dormir(8000).then(() => null)])
    if (r?.version?.length) version = { v: r.version, en: Date.now() }
  } catch { /* sin internet o GitHub caído */ }
  return version?.v
}

type Estado = { estado: 'desconectado' | 'conectando' | 'qr' | 'conectado'; qr?: string | null; aviso?: string | null; telefono?: string | null; nombre?: string | null }

export class Conexion {
  private sock: WASocket | null = null
  private conectado = false
  private intentos = 0
  private huboQr = false
  private reintento: NodeJS.Timeout | undefined
  private despachando = false
  private propios = new Set<string>() // ids de los mensajes que mandó el bot
  private filas = new Map<string, Promise<void>>()

  constructor(readonly od: number, private nombre: string) {}

  private log(m: string) { console.log(`[bot] ${this.nombre}: ${m}`) }
  private publicar(e: Estado) {
    return ejecutar(
      'UPDATE wa_estado SET estado = ?, qr = ?, aviso = ?, telefono = COALESCE(?, telefono), nombre = COALESCE(?, nombre), latido_en = UTC_TIMESTAMP() WHERE odontologo_id = ?',
      [e.estado, e.qr ?? null, e.aviso ?? null, e.telefono ?? null, e.nombre ?? null, this.od])
  }

  get activa() { return !!this.sock || !!this.reintento }

  /** Pedido desde el backoffice: mostrar un QR nuevo. */
  async vincular() {
    if (this.conectado) return
    const viejo = this.sock
    this.soltar()
    viejo?.end(undefined)
    if (!(await haySesion(this.od))) await borrarSesion(this.od)
    this.intentos = 0
    this.huboQr = false
    await this.conectar()
  }

  async desvincular() {
    const s = this.sock
    this.soltar()
    await s?.logout().catch(() => {})
    await borrarSesion(this.od)
    await ejecutar("UPDATE wa_estado SET estado = 'desconectado', qr = NULL, telefono = NULL, nombre = NULL, aviso = NULL WHERE odontologo_id = ?", [this.od])
    this.log('WhatsApp desvinculado.')
  }

  /** Corta sin cerrar la sesión: al volver a conectar no hace falta escanear de nuevo. */
  async detener(aviso?: string) {
    const s = this.sock
    this.soltar()
    s?.end(undefined)
    await this.publicar({ estado: 'desconectado', aviso })
  }

  private soltar() {
    clearTimeout(this.reintento)
    this.reintento = undefined
    const s = this.sock
    this.sock = null
    this.conectado = false
    if (s) s.ev.removeAllListeners('messages.upsert')
  }

  async conectar() {
    clearTimeout(this.reintento)
    this.reintento = undefined
    await this.publicar({ estado: 'conectando' })
    const { state, saveCreds } = await sesionMySQL(this.od)
    const v = await versionWA()
    const s = makeWASocket({
      ...(v ? { version: v } : {}),
      auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, logger) },
      logger,
      markOnlineOnConnect: false, // para que al odontólogo le sigan sonando las notificaciones en el celular
      syncFullHistory: false,
      emitOwnEvents: false,
    })
    this.sock = s
    s.ev.on('creds.update', () => { saveCreds().catch((e) => this.log(`No pude guardar la sesión: ${e.message}`)) })
    s.ev.on('messages.upsert', ({ messages, type }) => {
      if (type === 'notify') for (const m of messages) this.enFila(m) // "append" es historial: no se responde
    })
    s.ev.on('connection.update', (u) => { this.alCambiar(s, u).catch((e) => this.log(`Error de conexión: ${e.message}`)) })
  }

  private async alCambiar(s: WASocket, u: { connection?: string; qr?: string; lastDisconnect?: { error?: Error } }) {
    if (s !== this.sock) return // evento de una conexión vieja
    if (u.qr) {
      if (!this.huboQr) this.log('código QR listo para escanear.')
      this.huboQr = true
      await this.publicar({ estado: 'qr', qr: u.qr })
    }
    if (u.connection === 'open') {
      this.conectado = true
      this.intentos = 0
      const tel = s.user?.id ? jidNormalizedUser(s.user.id).split('@')[0] : null
      this.log(`conectado${tel ? ` con el número ${tel}` : ''}.`)
      await this.publicar({ estado: 'conectado', telefono: tel, nombre: s.user?.name || s.user?.notify })
    }
    if (u.connection !== 'close') return

    this.conectado = false
    this.sock = null
    const codigo = (u.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode
    if (codigo === DisconnectReason.loggedOut) {
      await borrarSesion(this.od)
      this.log('el teléfono cerró la sesión.')
      return this.publicar({ estado: 'desconectado', aviso: 'Se cerró la sesión desde el teléfono. Volvé a vincularlo para que el bot siga respondiendo.' })
    }
    if (codigo === DisconnectReason.connectionReplaced) {
      return this.publicar({ estado: 'desconectado', aviso: 'Esta sesión se abrió en otro lugar. ¿Hay otra copia del bot funcionando?' })
    }
    if (codigo === DisconnectReason.restartRequired) return this.conectar() // normal justo después de escanear
    const vinculado = await haySesion(this.od)
    if (!vinculado && this.huboQr && codigo === DisconnectReason.timedOut) {
      await borrarSesion(this.od)
      return this.publicar({ estado: 'desconectado', aviso: 'El código venció sin que lo escanearas. Pedí uno nuevo.' })
    }
    if (codigo === 405) version = null // WhatsApp rechazó la versión: se vuelve a consultar
    this.intentos++
    if (!vinculado && this.intentos > 4) {
      this.intentos = 0
      return this.publicar({ estado: 'desconectado', aviso: 'No pudimos comunicarnos con WhatsApp. Probá de nuevo en unos minutos.' })
    }
    const espera = Math.min(60_000, 2000 * 2 ** Math.min(this.intentos, 5))
    this.log(`conexión cortada (código ${codigo ?? 'desconocido'}). Reintento en ${espera / 1000} s.`)
    await this.publicar({ estado: 'conectando', aviso: vinculado ? 'Se cortó la conexión. Estamos reintentando.' : null })
    this.reintento = setTimeout(() => { this.conectar().catch((e) => this.log(e.message)) }, espera)
  }

  // ── Mensajes ──────────────────────────────────────────────────────

  /** Atiende los mensajes de cada chat en orden, sin frenar a los demás. */
  private enFila(m: WAMessage) {
    const jid = m.key.remoteJid
    if (!jid) return
    const p = (this.filas.get(jid) ?? Promise.resolve())
      .then(() => this.atender(m))
      .catch((e) => this.log(`error al responder: ${e.stack ?? e}`))
      .finally(() => { if (this.filas.get(jid) === p) this.filas.delete(jid) })
    this.filas.set(jid, p)
  }

  private async atender(m: WAMessage) {
    const s = this.sock
    const jid = m.key.remoteJid!
    // Solo chats de a dos: ni grupos, ni estados, ni canales.
    if (!s || !(jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid'))) return
    if (m.key.id && this.propios.has(m.key.id)) return
    const telefono = telefonoDe(m)
    if (m.key.fromMe) return pausar(this.od, jid, telefono) // escribió el odontólogo desde su celular
    // Al reconectar llegan mensajes viejos: contestar algo de hace horas queda raro.
    if (Date.now() / 1000 - Number(m.messageTimestamp ?? 0) > 600) return

    const respuestas = await procesar({ od: this.od, jid, telefono, nombre: m.pushName ?? '', texto: textoDe(m) })
    if (!respuestas.length) return
    await s.readMessages([m.key]).catch(() => {})
    for (const texto of respuestas) {
      await s.sendPresenceUpdate('composing', jid).catch(() => {})
      await dormir(600 + Math.min(1400, texto.length * 6))
      await this.enviar(s, jid, texto)
    }
  }

  private async enviar(s: WASocket, jid: string, texto: string) {
    const r = await s.sendMessage(jid, { text: texto })
    if (r?.key.id) {
      this.propios.add(r.key.id)
      if (this.propios.size > 500) this.propios.delete(this.propios.values().next().value!)
    }
  }

  /** Manda los avisos en cola. Corre de fondo: la espera entre mensajes de uno no demora a los otros odontólogos. */
  despachar() {
    if (!this.conectado || this.despachando) return
    this.despachando = true
    despacharCola(this.od, async (telefono, texto) => {
      const s = this.sock
      if (!s || !this.conectado) throw new Error('WhatsApp no está conectado')
      const [r] = (await s.onWhatsApp(telefono)) ?? []
      if (!r?.exists) return 'Ese número no tiene WhatsApp.'
      await this.enviar(s, r.jid, texto)
      await dormir(1500 + Math.random() * 2500) // de a poco, para no parecer envío masivo
      return null
    }).catch((e) => this.log(`error en la cola de avisos: ${e.message}`)).finally(() => { this.despachando = false })
  }
}

export function textoDe(m: WAMessage): string {
  const x = normalizeMessageContent(m.message)
  return x?.conversation || x?.extendedTextMessage?.text || ''
}

/** Un chat puede venir con el número (@s.whatsapp.net) o con un id privado (@lid); en ese caso el número viaja aparte. */
export function telefonoDe(m: WAMessage): string | null {
  const k = m.key as typeof m.key & { senderPn?: string; remoteJidAlt?: string }
  const pn = [k.remoteJid, k.remoteJidAlt, k.senderPn].find((j) => j?.endsWith('@s.whatsapp.net'))
  return pn ? jidNormalizedUser(pn).split('@')[0] : null
}
