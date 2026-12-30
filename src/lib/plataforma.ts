import { randomBytes } from 'node:crypto'
import type { PoolConnection } from 'mysql2/promise'
import { consultar, consultarUno, ejecutar, esDuplicado, transaccion } from './db'
import { slugValido, urlDe } from './dominios'
import { hoy } from './fechas'
import { feriados } from './feriados'
import { hashToken } from './sesion-token'

// Lo que maneja el administrador: altas, límites, precios y pagos.
// A propósito, nada de acá lee pacientes ni notas: solo cantidades.

export type Plataforma = { nombre: string; telefono: string; precio_base: number; precio_adicional: number }
export const plataforma = async () => (await consultarUno<Plataforma>('SELECT nombre, telefono, precio_base, precio_adicional FROM plataforma WHERE id = 1'))!
export const precioSugerido = (p: Pick<Plataforma, 'precio_base' | 'precio_adicional'>, consultorios: number) =>
  p.precio_base + p.precio_adicional * Math.max(0, consultorios - 1)

export type ResumenOdontologo = {
  id: number; slug: string; estado: 'activo' | 'suspendido'; max_consultorios: number; precio_mensual: number; notas: string | null
  nombre: string; email: string; ingreso: boolean; consultorios: number; turnos_mes: number; whatsapp: number; pagado: number | null
}
export function odontologos(id?: number) {
  const mes = hoy().slice(0, 7)
  return consultar<ResumenOdontologo>(
    `SELECT o.id, o.slug, o.estado, o.max_consultorios, o.precio_mensual, o.notas, u.nombre, u.email, (u.clave_hash IS NOT NULL) AS ingreso,
       (SELECT COUNT(*) FROM consultorios c WHERE c.odontologo_id = o.id AND c.activo = 1) AS consultorios,
       (SELECT COUNT(*) FROM turnos t WHERE t.odontologo_id = o.id AND t.fecha BETWEEN ? AND ? AND t.estado <> 'cancelado') AS turnos_mes,
       COALESCE((SELECT w.estado = 'conectado' AND w.latido_en > UTC_TIMESTAMP() - INTERVAL 1 MINUTE FROM wa_estado w WHERE w.odontologo_id = o.id), 0) AS whatsapp,
       (SELECT g.importe FROM pagos g WHERE g.odontologo_id = o.id AND g.periodo = ?) AS pagado
     FROM odontologos o JOIN usuarios u ON u.id = (SELECT MIN(x.id) FROM usuarios x WHERE x.odontologo_id = o.id)
     ${id ? 'WHERE o.id = ?' : ''} ORDER BY o.estado, u.nombre`,
    [`${mes}-01`, `${mes}-31`, mes, ...(id ? [id] : [])])
}

export class ErrorAlta extends Error {
  constructor(public campo: string, mensaje: string) { super(mensaje) }
}

/** Crea un odontólogo con todo lo necesario para empezar a dar turnos. Devuelve el enlace para que elija su contraseña. */
export async function altaOdontologo(d: { nombre: string; email: string; slug: string; maxConsultorios: number; precioMensual: number; localidad?: string }) {
  if (!slugValido(d.slug)) throw new ErrorAlta('slug', 'Usá solo minúsculas, números y guiones, por ejemplo dra-ana-perez.')
  try {
    return await transaccion(async (con) => {
      const od = (await ejecutar('INSERT INTO odontologos SET ?, creado_en = UTC_TIMESTAMP()',
        [{ slug: d.slug, max_consultorios: d.maxConsultorios, precio_mensual: d.precioMensual }], con)).insertId
      await ejecutar('INSERT INTO configuracion SET ?', [{ odontologo_id: od, nombre_consultorio: d.nombre, nombre_profesional: d.nombre }], con)
      await ejecutar('INSERT INTO wa_estado SET ?', [{ odontologo_id: od }], con)
      const consultorio = (await ejecutar('INSERT INTO consultorios SET ?', [{ odontologo_id: od, nombre: 'Consultorio principal', localidad: d.localidad ?? '' }], con)).insertId
      await datosIniciales(con, od, consultorio)
      const usuario = (await ejecutar('INSERT INTO usuarios SET ?, creado_en = UTC_TIMESTAMP()', [{ odontologo_id: od, nombre: d.nombre, email: d.email }], con)).insertId
      return { id: od, enlace: await enlaceAcceso(usuario, d.slug, con) }
    })
  } catch (e) {
    if (esDuplicado(e)) throw new ErrorAlta('slug', 'Esa dirección ya la usa otro odontólogo.')
    throw e
  }
}

/** Enlace de un solo uso, válido 7 días, para elegir contraseña. Pedir uno nuevo anula el anterior. */
export async function enlaceAcceso(usuarioId: number, slug: string, con?: PoolConnection) {
  const token = randomBytes(24).toString('hex')
  await ejecutar('DELETE FROM enlaces_acceso WHERE usuario_id = ? OR expira_en < UTC_TIMESTAMP()', [usuarioId], con)
  await ejecutar('INSERT INTO enlaces_acceso (token_hash, usuario_id, expira_en) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL 7 DAY)', [hashToken(token), usuarioId], con)
  return `${urlDe(slug)}/admin/clave/${token}`
}

async function datosIniciales(con: PoolConnection, od: number, consultorio: number) {
  const carnet = 'Traé tu credencial (física o digital) y el DNI.'
  // Las primeras cuatro quedan prendidas; el resto está cargado para que cada uno prenda las que atiende.
  const obras: [string, string, boolean, boolean, number][] = [
    ['OSEP (Catamarca)', carnet, true, true, 10], ['OSDE', carnet, true, true, 20], ['Swiss Medical', carnet, true, true, 30], ['Particular', '', false, true, 90],
    ...['PAMI', 'Galeno', 'Medifé', 'Sancor Salud', 'IOSFA', 'OSECAC', 'Unión Personal', 'Prevención Salud'].map((n): [string, string, boolean, boolean, number] => [n, carnet, true, false, 50]),
  ]
  await ejecutar('INSERT INTO obras_sociales (odontologo_id, nombre, indicaciones, pide_credencial, activa, orden) VALUES ?', [obras.map((o) => [od, ...o])], con)
  const servicios: [string, string, number, number][] = [
    ['Consulta y diagnóstico', 'Primera visita, revisión general y plan de tratamiento.', 30, 10],
    ['Limpieza dental', 'Remoción de sarro y pulido.', 30, 20],
    ['Arreglo de caries', 'Restauración de una pieza.', 60, 30],
    ['Tratamiento de conducto', 'Endodoncia de una pieza. Puede llevar más de una sesión.', 90, 40],
    ['Extracción', 'Extracción simple.', 60, 50],
    ['Urgencia por dolor', 'Dolor, golpe o pieza rota.', 30, 60],
  ]
  await ejecutar('INSERT INTO servicios (odontologo_id, nombre, descripcion, duracion_min, orden) VALUES ?', [servicios.map((s) => [od, ...s])], con)
  await ejecutar('INSERT INTO horarios (consultorio_id, dia_semana, desde, hasta) VALUES ?',
    [[1, 2, 3, 4, 5].flatMap((d) => [[consultorio, d, '09:00', '13:00'], [consultorio, d, '17:00', '21:00']])], con)
  const anio = Number(hoy().slice(0, 4))
  const fs = [...feriados(anio), ...feriados(anio + 1)].filter((f) => f.fecha >= hoy())
  await ejecutar('INSERT INTO bloqueos (odontologo_id, fecha_desde, fecha_hasta, motivo) VALUES ?', [fs.map((f) => [od, f.fecha, f.fecha, f.motivo])], con)
}
