import { NextResponse, type NextRequest } from 'next/server'
import { slugDeHost } from '@/lib/dominios'

// El dominio principal muestra la plataforma (carpeta app/plataforma) y cada subdominio, el sitio de un odontólogo.
// Acá solo se elige la carpeta. Los permisos se verifican en cada página y en cada acción.
export function proxy(req: NextRequest) {
  const url = req.nextUrl.clone()
  const enPlataforma = slugDeHost(req.headers.get('host')) === null
  if (enPlataforma) {
    url.pathname = `/plataforma${url.pathname === '/' ? '' : url.pathname}`
    return NextResponse.rewrite(url)
  }
  if (url.pathname === '/plataforma' || url.pathname.startsWith('/plataforma/')) {
    url.pathname = '/no-existe'
    return NextResponse.rewrite(url)
  }
}

export const config = { matcher: ['/((?!_next/|api/|icon.svg|favicon.ico).*)'] }
