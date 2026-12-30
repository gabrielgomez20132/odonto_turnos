import QRCode from 'qrcode'
import { consultarUno } from '@/lib/db'
import { usuarioActual } from '@/lib/sesion'
import { mostrarTelefono } from '@/lib/telefono'

export type EstadoWhatsApp = {
  botPrendido: boolean
  estado: 'desconectado' | 'conectando' | 'qr' | 'conectado'
  qr: string | null
  telefono: string
  nombre: string | null
  aviso: string | null
}

export async function GET() {
  const u = await usuarioActual()
  if (!u) return Response.json({ error: 'Sin sesión' }, { status: 401 })
  const e = await consultarUno<{ estado: EstadoWhatsApp['estado']; qr: string | null; telefono: string | null; nombre: string | null; aviso: string | null; vivo: number; comando: string | null }>(
    'SELECT *, (latido_en > UTC_TIMESTAMP() - INTERVAL 40 SECOND) AS vivo FROM wa_estado WHERE odontologo_id = ?', [u.odontologo_id])
  const r: EstadoWhatsApp = {
    botPrendido: !!e?.vivo,
    estado: e?.comando === 'vincular' ? 'conectando' : e?.estado ?? 'desconectado',
    qr: e?.estado === 'qr' && e.qr ? await QRCode.toString(e.qr, { type: 'svg', margin: 0, errorCorrectionLevel: 'L', color: { dark: '#1b2250' } }) : null,
    telefono: mostrarTelefono(e?.telefono), nombre: e?.nombre ?? null, aviso: e?.aviso ?? null,
  }
  return Response.json(r, { headers: { 'Cache-Control': 'no-store' } })
}
