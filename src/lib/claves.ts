import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb) as (c: string, s: Buffer, l: number) => Promise<Buffer>

export async function hashClave(clave: string) {
  const sal = randomBytes(16)
  return `scrypt$${sal.toString('hex')}$${(await scrypt(clave, sal, 64)).toString('hex')}`
}
export async function verificarClave(clave: string, guardado: string) {
  const [, sal, hash] = guardado.split('$')
  const esperado = Buffer.from(hash, 'hex')
  return timingSafeEqual(await scrypt(clave, Buffer.from(sal, 'hex'), 64), esperado)
}
