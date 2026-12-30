import { BufferJSON, initAuthCreds, proto, type AuthenticationCreds, type AuthenticationState, type SignalDataTypeMap } from 'baileys'
import { consultar, consultarUno, ejecutar, transaccion } from '@/lib/db'

// Guarda la sesión de WhatsApp en MySQL en vez de en archivos sueltos.
// Así el teléfono sigue vinculado aunque se mueva el proyecto de carpeta o de servidor.

const leer = (v: string) => JSON.parse(v, BufferJSON.reviver)
const escribir = (v: unknown) => JSON.stringify(v, BufferJSON.replacer)

export async function haySesion(): Promise<boolean> {
  const f = await consultarUno<{ valor: string }>("SELECT valor FROM wa_sesion WHERE tipo = 'creds' AND clave = 'creds'")
  return !!f && !!(leer(f.valor) as AuthenticationCreds).me
}
export const borrarSesion = () => ejecutar('DELETE FROM wa_sesion')

const revivir = (tipo: string, valor: string) => {
  const v = leer(valor)
  return tipo === 'app-state-sync-key' ? proto.Message.AppStateSyncKeyData.fromObject(v) : v
}

export async function sesionMySQL(): Promise<{ state: AuthenticationState; saveCreds: () => Promise<unknown> }> {
  const f = await consultarUno<{ valor: string }>("SELECT valor FROM wa_sesion WHERE tipo = 'creds' AND clave = 'creds'")
  const creds: AuthenticationCreds = f ? leer(f.valor) : initAuthCreds()

  return {
    saveCreds: () => ejecutar(
      "INSERT INTO wa_sesion (tipo, clave, valor) VALUES ('creds', 'creds', ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)", [escribir(creds)]),
    state: {
      creds,
      keys: {
        async get<T extends keyof SignalDataTypeMap>(tipo: T, ids: string[]) {
          const r: { [id: string]: SignalDataTypeMap[T] } = {}
          if (!ids.length) return r
          for (const x of await consultar<{ clave: string; valor: string }>(
            'SELECT clave, valor FROM wa_sesion WHERE tipo = ? AND clave IN (?)', [tipo, ids])) r[x.clave] = revivir(tipo, x.valor)
          return r
        },
        async set(datos) {
          const guardar: [string, string, string][] = []
          const borrar: [string, string][] = []
          for (const [tipo, porId] of Object.entries(datos)) {
            for (const [clave, valor] of Object.entries(porId ?? {})) {
              if (valor) guardar.push([tipo, clave, escribir(valor)])
              else borrar.push([tipo, clave])
            }
          }
          if (!guardar.length && !borrar.length) return
          await transaccion(async (con) => {
            for (let i = 0; i < guardar.length; i += 200) {
              await ejecutar('INSERT INTO wa_sesion (tipo, clave, valor) VALUES ? ON DUPLICATE KEY UPDATE valor = VALUES(valor)', [guardar.slice(i, i + 200)], con)
            }
            for (const b of borrar) await ejecutar('DELETE FROM wa_sesion WHERE tipo = ? AND clave = ?', b, con)
          })
        },
        async clear() { await ejecutar("DELETE FROM wa_sesion WHERE tipo <> 'creds'") },
        async *list(tipo) {
          for (const x of await consultar<{ clave: string; valor: string }>('SELECT clave, valor FROM wa_sesion WHERE tipo = ?', [tipo])) {
            yield [x.clave, revivir(tipo, x.valor)] as const
          }
        },
        async *listIds(tipo) {
          for (const x of await consultar<{ clave: string }>('SELECT clave FROM wa_sesion WHERE tipo = ?', [tipo])) yield x.clave
        },
      },
    },
  }
}
