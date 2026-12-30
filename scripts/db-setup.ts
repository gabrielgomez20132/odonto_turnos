// Prepara o actualiza la base: aplica las migraciones y seeders que falten. Se puede correr todas las veces que haga falta.
import { copyFileSync, existsSync } from 'node:fs'
import { cargarEnv } from '../src/lib/env'
import { migrar } from '../src/lib/migrar'

// Con Docker las variables llegan del entorno y no hace falta el archivo.
if (!process.env.DB_HOST && !existsSync('.env')) {
  copyFileSync('.env.example', '.env')
  console.log('Creé el archivo .env a partir de .env.example. Si tu MySQL usa otra contraseña, cambiala ahí.')
}
cargarEnv()

try {
  const n = await migrar()
  console.log(n ? `Listo. ${n === 1 ? 'Se aplicó 1 migración' : `Se aplicaron ${n} migraciones`}.` : 'La base ya está al día.')
} catch (e) {
  const c = (e as { code?: string }).code
  console.error(c === 'ECONNREFUSED' ? 'MySQL no responde. ¿Está prendido? Revisá DB_HOST y DB_PORT en el archivo .env.'
    : c === 'ER_ACCESS_DENIED_ERROR' ? 'MySQL rechazó el usuario o la contraseña. Corregí DB_USER y DB_PASSWORD en el archivo .env y volvé a correr este comando.'
    : e)
  process.exit(1)
}
