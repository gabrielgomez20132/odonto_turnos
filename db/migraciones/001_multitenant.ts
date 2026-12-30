import type { Connection, RowDataPacket } from 'mysql2/promise'

// Crea el esquema multi-odontólogo. Si la base era de la primera versión (un solo consultorio), aparta sus tablas
// con el prefijo v1_ y copia todo al esquema nuevo como primer odontólogo. No borra nada.

const V1 = ['wa_salientes', 'wa_conversaciones', 'wa_sesion', 'wa_estado', 'turnos', 'pacientes', 'bloqueos', 'horarios', 'servicios', 'obras_sociales', 'sesiones', 'usuarios', 'configuracion']

export async function aplicar(con: Connection, leer: (f: string) => string) {
  const [[v1]] = await con.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'configuracion' AND column_name = 'presentacion'")
  if (v1.n) await con.query(`RENAME TABLE ${V1.map((t) => `${t} TO v1_${t}`).join(', ')}`)
  await con.query(leer('001_multitenant.sql'))
  const [[copia]] = await con.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'v1_configuracion'")
  const [[ya]] = await con.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM odontologos')
  if (!copia.n || ya.n) return

  await con.beginTransaction()
  try {
    const [[c]] = await con.query<RowDataPacket[]>('SELECT * FROM v1_configuracion WHERE id = 1')
    if (c) {
      const slug = String(c.nombre_profesional || 'consultorio').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
      await con.query('INSERT INTO odontologos (id, slug, creado_en) VALUES (1, ?, UTC_TIMESTAMP())', [slug.length > 1 ? slug : 'consultorio'])
      const comunes = `nombre_consultorio, nombre_profesional, matricula, telefono, email, instagram, intervalo_min, anticipacion_min_horas, anticipacion_max_dias,
        cancelacion_min_horas, max_turnos_paciente, confirmacion_automatica, recordatorio_activo, recordatorio_horas, bot_activo, bot_modo, bot_saludo, bot_pausa_horas`
      await con.query(`INSERT INTO configuracion (odontologo_id, ${comunes}) SELECT 1, ${comunes} FROM v1_configuracion`)
      if (c.presentacion) {
        const secciones = ['obras', 'tratamientos', 'whatsapp', 'sobre', 'galeria', 'preguntas', 'donde'].map((tipo) => ({ id: tipo, tipo, ...(tipo === 'sobre' ? { texto: c.presentacion } : {}) }))
        await con.query('UPDATE configuracion SET web_publicada = ?', [JSON.stringify({ secciones })])
      }
      await con.query("INSERT INTO consultorios (id, odontologo_id, nombre, direccion, localidad, mapa_url) SELECT 1, 1, 'Consultorio principal', direccion, localidad, mapa_url FROM v1_configuracion")
      await con.query('INSERT INTO usuarios (id, odontologo_id, nombre, email, clave_hash, creado_en) SELECT id, 1, nombre, email, clave_hash, creado_en FROM v1_usuarios')
      // El administrador da de alta y cobra; sin usuario no hay a quién mostrarle.
      await con.query("INSERT INTO usuarios (odontologo_id, nombre, email, creado_en) SELECT 1, 'Sin nombre', '', UTC_TIMESTAMP() FROM odontologos WHERE NOT EXISTS (SELECT 1 FROM v1_usuarios)")
      const copiar = (t: string, cols: string, propias = 'odontologo_id', valores = '1') =>
        con.query(`INSERT INTO ${t} (${propias}, ${cols}) SELECT ${valores}, ${cols} FROM v1_${t}`)
      await copiar('obras_sociales', 'id, nombre, indicaciones, pide_credencial, activa, orden')
      await copiar('servicios', 'id, nombre, descripcion, duracion_min, precio, activo, orden')
      await copiar('horarios', 'id, dia_semana, desde, hasta', 'consultorio_id')
      await copiar('bloqueos', 'id, fecha_desde, fecha_hasta, hora_desde, hora_hasta, motivo')
      await copiar('pacientes', 'id, nombre, dni, telefono, email, fecha_nacimiento, obra_social_id, nro_credencial, notas, creado_en')
      await copiar('turnos', 'id, token, paciente_id, servicio_id, obra_social_id, telefono, fecha, hora_inicio, hora_fin, estado, origen, nota, nota_interna, asistencia_confirmada, cancelado_por, recordatorio_en, creado_en, actualizado_en', 'odontologo_id, consultorio_id', '1, 1')
      await con.query('INSERT INTO wa_estado (odontologo_id) VALUES (1)')
      await copiar('wa_conversaciones', 'jid, telefono, nombre, pausado_hasta, silenciado, atendido, ultimo_en')
      // La sesión de WhatsApp y la cola de avisos no se copian: cambia la librería y hay que escanear el QR otra vez.
    }
    await con.commit()
  } catch (e) {
    await con.rollback()
    throw e
  }
}
