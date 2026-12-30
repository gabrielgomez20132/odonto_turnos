// Los tests usan una base aparte (<DB_NAME>_test) que se crea de cero en cada corrida.
import mysql from 'mysql2/promise'
import { cargarEnv } from '../src/lib/env'

cargarEnv()
process.env.DB_NAME = `${process.env.DB_NAME || 'odonto_turnos'}_test`
const { ejecutar, opcionesConexion, pool } = await import('../src/lib/db')
const { migrar } = await import('../src/lib/migrar')
const { altaOdontologo } = await import('../src/lib/plataforma')

export async function vaciar() {
  const con = await mysql.createConnection(opcionesConexion())
  await con.query(`DROP DATABASE IF EXISTS \`${process.env.DB_NAME}\``)
  await con.end()
}

/** Odontólogo con agenda conocida: todos los días de 9 a 13, sin feriados. */
export async function nuevoOdontologo(slug: string, maxConsultorios = 1) {
  const { id, enlace } = await altaOdontologo({ nombre: `Dr. ${slug}`, email: `${slug}@example.com`, slug, maxConsultorios, precioMensual: 1000 })
  await ejecutar('DELETE FROM bloqueos WHERE odontologo_id = ?', [id])
  await ejecutar('DELETE h FROM horarios h JOIN consultorios c ON c.id = h.consultorio_id WHERE c.odontologo_id = ?', [id])
  const sede = (await (await import('../src/lib/catalogo')).consultorios(id))[0].id
  for (let d = 0; d < 7; d++) await ejecutar("INSERT INTO horarios (consultorio_id, dia_semana, desde, hasta) VALUES (?, ?, '09:00', '13:00')", [sede, d])
  return { id, sede, enlace }
}
export { migrar }
export const cerrar = () => pool().end()
