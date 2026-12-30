export type EstadoTurno = 'pendiente' | 'confirmado' | 'atendido' | 'ausente' | 'cancelado'
export type Origen = 'web' | 'whatsapp' | 'consultorio'

export type Configuracion = {
  odontologo_id: number
  slug: string
  nombre_consultorio: string
  nombre_profesional: string
  matricula: string
  telefono: string
  email: string
  instagram: string
  intervalo_min: number
  anticipacion_min_horas: number
  anticipacion_max_dias: number
  cancelacion_min_horas: number
  max_turnos_paciente: number
  confirmacion_automatica: boolean
  recordatorio_activo: boolean
  recordatorio_horas: number
  bot_activo: boolean
  bot_modo: 'siempre' | 'palabras'
  bot_saludo: string
  bot_pausa_horas: number
  /** Cuántos consultorios activos tiene. Con uno solo, no se pregunta en cuál. */
  consultorios: number
}

export type Consultorio = {
  id: number
  nombre: string
  direccion: string
  localidad: string
  mapa_url: string
  activo: boolean
}

export type ObraSocial = {
  id: number
  nombre: string
  indicaciones: string
  pide_credencial: boolean
  activa: boolean
  orden: number
}

export type Servicio = {
  id: number
  nombre: string
  descripcion: string
  duracion_min: number
  precio: number | null
  activo: boolean
  orden: number
}

export type Horario = { id: number; consultorio_id: number; dia_semana: number; desde: string; hasta: string }

export type Bloqueo = {
  id: number
  consultorio_id: number | null
  fecha_desde: string
  fecha_hasta: string
  hora_desde: string | null
  hora_hasta: string | null
  motivo: string
}

export type Paciente = {
  id: number
  nombre: string
  dni: string | null
  telefono: string | null
  email: string | null
  fecha_nacimiento: string | null
  obra_social_id: number | null
  nro_credencial: string | null
  notas: string | null
}

export type Turno = {
  id: number
  odontologo_id: number
  consultorio_id: number
  token: string
  paciente_id: number
  servicio_id: number
  obra_social_id: number
  telefono: string | null
  fecha: string
  hora_inicio: string
  hora_fin: string
  estado: EstadoTurno
  origen: Origen
  nota: string
  nota_interna: string | null
  asistencia_confirmada: boolean
  cancelado_por: 'paciente' | 'consultorio' | null
  recordatorio_en: string | null
  // De las tablas relacionadas
  paciente: string
  dni: string | null
  nro_credencial: string | null
  servicio: string
  duracion_min: number
  obra_social: string
  indicaciones: string
  consultorio: string
  direccion: string
  localidad: string
  mapa_url: string
}
