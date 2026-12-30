import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { consultarUno } from './db'
import { slugDeHost } from './dominios'

export type Inquilino = { id: number; slug: string; estado: 'activo' | 'suspendido' }

/** El odontólogo dueño de este subdominio, o null si es la plataforma o no existe. */
export const inquilinoActual = cache(async (): Promise<Inquilino | null> => {
  const slug = slugDeHost((await headers()).get('host'))
  return slug ? consultarUno<Inquilino>('SELECT id, slug, estado FROM odontologos WHERE slug = ?', [slug]) : null
})

/** Para las páginas y acciones públicas: exige que exista y que esté al día. */
export async function exigirInquilino(): Promise<Inquilino> {
  const i = await inquilinoActual()
  if (!i || i.estado !== 'activo') notFound()
  return i
}
