import type { Metadata } from 'next'
import { ChatsBot } from '@/componentes/admin/chats-bot'
import { FormBot } from '@/componentes/admin/form-bot'
import { Encabezado } from '@/componentes/admin/piezas'
import { VincularWhatsApp } from '@/componentes/admin/vincular-whatsapp'
import { configuracion } from '@/lib/catalogo'
import { consultar } from '@/lib/db'

export const metadata: Metadata = { title: 'WhatsApp' }

export default async function Pagina() {
  const [c, chats, errores] = await Promise.all([
    configuracion(),
    consultar<{ jid: string; telefono: string | null; nombre: string; silenciado: boolean; pausado: number; minutos: number }>(
      `SELECT jid, telefono, nombre, silenciado, (pausado_hasta IS NOT NULL AND pausado_hasta > UTC_TIMESTAMP()) AS pausado, TIMESTAMPDIFF(MINUTE, ultimo_en, UTC_TIMESTAMP()) AS minutos
       FROM wa_conversaciones WHERE atendido = 1 ORDER BY silenciado, ultimo_en DESC LIMIT 25`),
    consultar<{ id: number; telefono: string; detalle: string | null; paciente: string | null }>(
      `SELECT s.id, s.telefono, s.detalle, p.nombre AS paciente FROM wa_salientes s LEFT JOIN turnos t ON t.id = s.turno_id LEFT JOIN pacientes p ON p.id = t.paciente_id
       WHERE s.estado IN ('error','vencido') AND s.creado_en > UTC_TIMESTAMP() - INTERVAL 3 DAY ORDER BY s.id DESC LIMIT 10`),
  ])
  return (
    <>
      <Encabezado titulo="WhatsApp" bajada="El bot atiende desde tu propio número. Vos seguís usando WhatsApp en el celular como siempre." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="space-y-6"><VincularWhatsApp /><ChatsBot chats={chats} errores={errores} /></div>
        <FormBot c={c} />
      </div>
    </>
  )
}
