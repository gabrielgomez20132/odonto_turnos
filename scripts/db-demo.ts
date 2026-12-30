// Crea un odontólogo de ejemplo (demo) con dos consultorios y pacientes INVENTADOS, para ver el sistema con datos.
// "npm run db:demo" lo carga; "npm run db:demo -- borrar" saca los pacientes y turnos de prueba. No toca a los demás.
import { cargarEnv } from '../src/lib/env'
import { consultorios, obrasSociales, servicios } from '../src/lib/catalogo'
import { hashClave } from '../src/lib/claves'
import { consultarUno, ejecutar, pool } from '../src/lib/db'
import { disponibilidad } from '../src/lib/disponibilidad'
import { urlDe } from '../src/lib/dominios'
import { hoy, sumarDias } from '../src/lib/fechas'
import { altaOdontologo } from '../src/lib/plataforma'
import { crearTurno, marcarAsistencia } from '../src/lib/turnos'

cargarEnv()
if (process.env.NODE_ENV === 'production') { console.error('Los datos de prueba son solo para desarrollo.'); process.exit(1) }

let od = (await consultarUno<{ id: number }>("SELECT id FROM odontologos WHERE slug = 'demo'"))?.id
if (od) {
  await ejecutar("DELETE FROM turnos WHERE odontologo_id = ? AND paciente_id IN (SELECT id FROM pacientes WHERE dni LIKE '990000__')", [od])
  await ejecutar("DELETE FROM pacientes WHERE odontologo_id = ? AND dni LIKE '990000__'", [od])
}
if (process.argv[2] === 'borrar') console.log('Pacientes y turnos de prueba borrados.')
else {
  if (!od) {
    od = (await altaOdontologo({ nombre: 'Dra. Ana Ejemplo', email: 'demo@example.com', slug: 'demo', maxConsultorios: 2, precioMensual: 45000, localidad: 'San Fernando del Valle de Catamarca' })).id
    await ejecutar('UPDATE usuarios SET clave_hash = ? WHERE odontologo_id = ?', [await hashClave('demo-demo'), od])
    await ejecutar("UPDATE consultorios SET nombre = 'Centro', direccion = 'Rivadavia 850' WHERE odontologo_id = ?", [od])
    const c = (await ejecutar('INSERT INTO consultorios SET ?', [{ odontologo_id: od, nombre: 'Valle Viejo', direccion: 'Av. Presidente Castillo 1200', localidad: 'San Isidro, Valle Viejo' }])).insertId
    await ejecutar("DELETE h FROM horarios h JOIN consultorios c ON c.id = h.consultorio_id WHERE c.odontologo_id = ? AND h.dia_semana IN (2, 4) AND h.desde >= '14:00'", [od])
    for (const d of [2, 4]) await ejecutar("INSERT INTO horarios (consultorio_id, dia_semana, desde, hasta) VALUES (?, ?, '16:00', '20:00')", [c, d])
    for (const [n, p] of [['Consulta y diagnóstico', 25000], ['Limpieza dental', 38500], ['Tratamiento de conducto', 120000]] as const) await ejecutar('UPDATE servicios SET precio = ? WHERE odontologo_id = ? AND nombre = ?', [p, od, n])
  }
  const nombres = ['Laura Gómez', 'Carlos Ahumada', 'Sofía Barrionuevo', 'Ramón Vega', 'Mariela Nieva', 'Tomás Agüero', 'Julieta Moya', 'Hugo Carrizo', 'Camila Reinoso', 'Diego Salas', 'Noelia Brizuela', 'Franco Herrera', 'Elsa Varela', 'Matías Quiroga', 'Rocío Castro', 'Oscar Tapia', 'Valentina Páez', 'Luis Zurita']
  const [ss, os, cs] = [await servicios(od, true), await obrasSociales(od, true), await consultorios(od, true)]
  const notas: Record<number, string> = { 2: 'Me duele una muela de abajo cuando tomo frío.', 6: 'Soy alérgica a la penicilina.' }
  let n = 0
  for (let i = 0; i < nombres.length; i++) {
    const s = ss[(i * 5) % ss.length]
    const c = cs[i % 5 === 0 ? cs.length - 1 : 0]
    const dias = (await disponibilidad(od, c.id, s.duracion_min, hoy(), sumarDias(hoy(), 12), { interno: true })).filter((d) => d.franjas.some((f) => f.libre))
    const dia = dias[i % 3 === 2 ? 2 : i % 2]
    const libres = dia?.franjas.filter((f) => f.libre) ?? []
    if (!libres.length) continue
    // Sin teléfono: así nunca sale un mensaje a un número de verdad.
    const t = await crearTurno(od, {
      consultorioId: c.id, servicioId: s.id, obraSocialId: os[(i * 3) % os.length].id, fecha: dia.fecha, hora: libres[(i * 7) % libres.length].hora, telefono: null,
      origen: 'consultorio', paciente: { nombre: nombres[i], dni: `990000${String(i).padStart(2, '0')}` }, nota: notas[i],
    })
    await ejecutar('UPDATE turnos SET origen = ?, estado = ? WHERE id = ?', [['whatsapp', 'web', 'whatsapp', 'consultorio'][i % 4], i % 9 === 4 ? 'pendiente' : 'confirmado', t.id])
    if (i % 3 === 0) await marcarAsistencia(od, t.id)
    n++
  }
  console.log(`Cargué ${n} turnos de prueba en ${urlDe('demo')}\nBackoffice: ${urlDe('demo')}/admin  (demo@example.com / demo-demo)`)
}
await pool().end()
