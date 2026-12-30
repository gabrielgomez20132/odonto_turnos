// Charlá con el bot desde la terminal, sin WhatsApp. Los turnos que saques quedan en la base.
// Uso: npm run bot:simular demo            (el bot de ese odontólogo, con un número de prueba)
//      npm run bot:simular demo 3834123456 (simula ese número)
import { createInterface } from 'node:readline/promises'
import { cargarEnv } from '../src/lib/env'
import { consultarUno, pool } from '../src/lib/db'
import { normalizarTelefono } from '../src/lib/telefono'
import { procesar } from '../src/bot/conversacion'

cargarEnv()
const o = await consultarUno<{ id: number }>('SELECT id FROM odontologos WHERE slug = ?', [process.argv[2] ?? 'demo'])
if (!o) { console.error('No hay un odontólogo con esa dirección. Ejemplo: npm run bot:simular demo'); process.exit(1) }
const telefono = normalizarTelefono(process.argv[3] ?? '3834000000')
if (!telefono) { console.error('Ese teléfono no es válido.'); process.exit(1) }

const rl = createInterface({ input: process.stdin, output: process.stdout })
console.log(`Escribí como si fueras el paciente (${telefono}). Probá con "turno". Ctrl+C para salir.\n`)
rl.setPrompt('Vos: ')
rl.prompt()
for await (const texto of rl) {
  const r = await procesar({ od: o.id, jid: `${telefono}@simulador`, telefono, nombre: 'Prueba', texto })
  console.log(r.length ? `\n${r.map((x) => `Bot: ${x}`).join('\n\n')}\n` : '\n(el bot no responde a esto)\n')
  rl.prompt()
}
await pool().end()
