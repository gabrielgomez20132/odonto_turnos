// Llena la agenda con pacientes INVENTADOS para ver cómo queda el sistema.
// "npm run db:demo" los carga; "npm run db:demo -- borrar" los saca. No toca pacientes reales.
import { cargarEnv } from '../src/lib/env'
import { obrasSociales, servicios } from '../src/lib/catalogo'
import { ejecutar, pool } from '../src/lib/db'
import { disponibilidad } from '../src/lib/disponibilidad'
import { hoy, sumarDias } from '../src/lib/fechas'
import { crearTurno, marcarAsistencia } from '../src/lib/turnos'

cargarEnv()
// Los DNI 99.000.0xx no se asignan a personas: sirven para reconocer y borrar los datos de prueba.
const DNI = "p.dni LIKE '990000__'"
await ejecutar(`DELETE t FROM turnos t JOIN pacientes p ON p.id = t.paciente_id WHERE ${DNI}`)
await ejecutar(`DELETE p FROM pacientes p WHERE ${DNI}`)

if (process.argv[2] === 'borrar') console.log('Datos de prueba borrados.')
else {
  const nombres = ['Laura Gómez', 'Carlos Ahumada', 'Sofía Barrionuevo', 'Ramón Vega', 'Mariela Nieva', 'Tomás Agüero', 'Julieta Moya', 'Hugo Carrizo', 'Camila Reinoso', 'Diego Salas', 'Noelia Brizuela', 'Franco Herrera', 'Elsa Varela', 'Matías Quiroga', 'Rocío Castro', 'Oscar Tapia', 'Valentina Páez', 'Luis Zurita']
  const [ss, os] = [await servicios(true), await obrasSociales(true)]
  const notas: Record<number, string> = { 2: 'Me duele una muela de abajo cuando tomo frío.', 6: 'Soy alérgica a la penicilina.' }
  let n = 0
  for (let i = 0; i < nombres.length; i++) {
    const s = ss[(i * 5) % ss.length]
    const dias = (await disponibilidad(s.duracion_min, hoy(), sumarDias(hoy(), 12), { interno: true })).filter((d) => d.franjas.some((f) => f.libre))
    const dia = dias[i % 3 === 2 ? 2 : i % 2]
    const libres = dia?.franjas.filter((f) => f.libre) ?? []
    if (!libres.length) continue
    // Sin teléfono: así nunca sale un mensaje a un número de verdad.
    const t = await crearTurno({
      servicioId: s.id, obraSocialId: os[(i * 3) % os.length].id, fecha: dia.fecha, hora: libres[(i * 7) % libres.length].hora, telefono: null,
      origen: 'consultorio', paciente: { nombre: nombres[i], dni: `990000${String(i).padStart(2, '0')}` }, nota: notas[i],
    })
    await ejecutar('UPDATE turnos SET origen = ?, estado = ? WHERE id = ?', [['whatsapp', 'web', 'whatsapp', 'consultorio'][i % 4], i % 9 === 4 ? 'pendiente' : 'confirmado', t.id])
    if (i % 3 === 0) await marcarAsistencia(t.id)
    n++
  }
  console.log(`Cargué ${n} turnos de prueba. Para sacarlos: npm run db:demo -- borrar`)
}
await pool().end()
