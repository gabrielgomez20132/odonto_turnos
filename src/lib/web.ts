import { randomBytes } from 'node:crypto'
import { consultarUno, ejecutar } from './db'
import { leerWeb, webBase, type Web } from './web-modelo'

// Lectura y escritura de la página de cada odontólogo. La forma de los datos está en web-modelo.ts.

const interpretar = (json: string | null | undefined): Web => {
  try { return leerWeb(JSON.parse(json || 'null')) } catch { return webBase() }
}

export async function webPublicada(od: number) {
  return interpretar((await consultarUno<{ w: string | null }>('SELECT web_publicada AS w FROM configuracion WHERE odontologo_id = ?', [od]))?.w)
}

/** Lo que se está editando. Si no hay cambios sin publicar, es lo mismo que se ve en la web. */
export async function webBorrador(od: number): Promise<{ web: Web; pendiente: boolean }> {
  const f = await consultarUno<{ p: string | null; b: string | null }>('SELECT web_publicada AS p, web_borrador AS b FROM configuracion WHERE odontologo_id = ?', [od])
  return { web: interpretar(f?.b ?? f?.p), pendiente: !!f?.b }
}

export const guardarBorrador = (od: number, web: Web) =>
  ejecutar('UPDATE configuracion SET web_borrador = ? WHERE odontologo_id = ?', [JSON.stringify(web), od])
export const publicarBorrador = (od: number) =>
  ejecutar('UPDATE configuracion SET web_publicada = COALESCE(web_borrador, web_publicada), web_borrador = NULL WHERE odontologo_id = ?', [od])
export const descartarBorrador = (od: number) => ejecutar('UPDATE configuracion SET web_borrador = NULL WHERE odontologo_id = ?', [od])

export const idSeccion = () => randomBytes(5).toString('hex')
