// Cada odontólogo tiene su dirección: https://<slug>.<dominio>. La plataforma vive en el dominio pelado.
// El dominio sale de APP_URL. DOMINIO_ODONTOLOGOS permite usar otro (por ejemplo, un nivel más arriba).

const raiz = () => new URL(process.env.APP_URL || 'http://localhost:3000')

/** Dominio, con puerto si hace falta, del que cuelgan los odontólogos. */
export const dominioOdontologos = () => (process.env.DOMINIO_ODONTOLOGOS || raiz().host).toLowerCase()

export const urlPlataforma = () => raiz().origin
export const urlDe = (slug: string) => `${raiz().protocol}//${slug}.${dominioOdontologos()}`

/** De quién es un pedido según el Host: null = la plataforma, '' = un dominio que no reconocemos. */
export function slugDeHost(host: string | null): string | null {
  const h = (host ?? '').toLowerCase()
  if (h === raiz().host) return null
  const sufijo = `.${dominioOdontologos()}`
  if (h.endsWith(sufijo)) {
    const slug = h.slice(0, -sufijo.length)
    return SLUG.test(slug) ? slug : ''
  }
  return ''
}

// Un guion bajo no es válido en un dominio; por eso dra-perez y no dra_perez.
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/
const RESERVADOS = new Set(['www', 'admin', 'api', 'app', 'mail', 'ftp', 'static', 'img', 'plataforma', 'soporte', 'ayuda'])
export const slugValido = (s: string) => SLUG.test(s) && !s.includes('--') && !RESERVADOS.has(s)

/** "Dra. Ana Pérez" → "dra-ana-perez" */
export const sugerirSlug = (nombre: string) =>
  nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
