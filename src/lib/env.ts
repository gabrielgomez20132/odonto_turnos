// Next lee el .env solo; el bot y los scripts lo cargan con esto.
export function cargarEnv() {
  try { process.loadEnvFile('.env') } catch { /* sin .env: se usan las variables del sistema */ }
}
