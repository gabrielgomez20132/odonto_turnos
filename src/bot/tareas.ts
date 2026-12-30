import { configuracion } from '@/lib/catalogo'
import { consultar, ejecutar } from '@/lib/db'
import { ahora, faltanMinutos, sumarDias } from '@/lib/fechas'
import { encolar } from '@/lib/mensajes'
import { turnosEntre } from '@/lib/turnos'

// Lo que el bot hace solo, sin que nadie le escriba: recordatorios y cola de avisos.

/** Encola los recordatorios que toca mandar. Solo de día, para no escribirle a nadie de madrugada. */
export async function prepararRecordatorios(od: number) {
  const cfg = await configuracion(od)
  const a = ahora()
  const h = Number(a.hora.slice(0, 2))
  if (!cfg.recordatorio_activo || h < 8 || h >= 21) return 0
  const ventana = cfg.recordatorio_horas * 60
  let n = 0
  for (const t of await turnosEntre(od, a.fecha, sumarDias(a.fecha, Math.ceil(cfg.recordatorio_horas / 24) + 1))) {
    const falta = faltanMinutos(t.fecha, t.hora_inicio)
    if (t.estado !== 'confirmado' || t.recordatorio_en || falta > ventana || falta < 60 || !t.telefono) continue
    // Marca primero y encola después: si algo falla, preferimos no mandar antes que mandar dos veces.
    // Si sacó el turno hace menos de 3 horas no hace falta recordárselo.
    const r = await ejecutar(
      `UPDATE turnos SET recordatorio_en = UTC_TIMESTAMP() WHERE id = ? AND recordatorio_en IS NULL AND estado = 'confirmado'
       AND actualizado_en < UTC_TIMESTAMP() - INTERVAL 3 HOUR`, [t.id])
    if (r.affectedRows) { await encolar('recordatorio', t, cfg); n++ }
  }
  return n
}

type Saliente = { id: number; telefono: string; texto: string; intentos: number }

/** Manda los avisos pendientes de a uno. `enviar` devuelve null si salió bien, o el motivo si no se puede entregar. */
export async function despacharCola(od: number, enviar: (telefono: string, texto: string) => Promise<string | null>) {
  // Un aviso viejo confunde más de lo que ayuda: si WhatsApp estuvo desconectado, se descarta.
  await ejecutar(
    `UPDATE wa_salientes SET estado = 'vencido' WHERE odontologo_id = ? AND estado = 'pendiente' AND creado_en < UTC_TIMESTAMP() - INTERVAL 12 HOUR`, [od])
  const cola = await consultar<Saliente>("SELECT id, telefono, texto, intentos FROM wa_salientes WHERE odontologo_id = ? AND estado = 'pendiente' ORDER BY id LIMIT 5", [od])
  for (const m of cola) {
    await ejecutar("UPDATE wa_salientes SET estado = 'enviando', intentos = intentos + 1 WHERE id = ?", [m.id])
    try {
      const problema = await enviar(m.telefono, m.texto)
      await ejecutar(`UPDATE wa_salientes SET estado = ?, detalle = ?, enviado_en = IF(? IS NULL, UTC_TIMESTAMP(), NULL) WHERE id = ?`,
        [problema ? 'error' : 'enviado', problema, problema, m.id])
    } catch (e) {
      await ejecutar('UPDATE wa_salientes SET estado = ?, detalle = ? WHERE id = ?',
        [m.intentos >= 2 ? 'error' : 'pendiente', String((e as Error).message).slice(0, 300), m.id])
      return // probablemente se cortó la conexión: se reintenta en la próxima vuelta
    }
  }
}
