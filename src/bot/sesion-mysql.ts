import { BufferJSON, initAuthCreds, proto, type AuthenticationCreds, type AuthenticationState, type SignalDataTypeMap } from '@whiskeysockets/baileys'
import { consultar, consultarUno, ejecutar, transaccion } from '@/lib/db'

// Guarda la sesión de WhatsApp de cada odontólogo en MySQL en vez de en archivos sueltos.
// Así el teléfono sigue vinculado aunque se mueva el proyecto de carpeta o de servidor.

const leer = (v: string) => JSON.parse(v, BufferJSON.reviver)
const escribir = (v: unknown) => JSON.stringify(v, BufferJSON.replacer)

export async function haySesion(od: number): Promise<boolean> {
  const f = await consultarUno<{ valor: string }>("SELECT valor FROM wa_sesion WHERE odontologo_id = ? AND tipo = 'creds' AND clave = 'creds'", [od])
  return !!f && !!(leer(f.valor) as AuthenticationCreds).me
}
export const borrarSesion = (od: number) => ejecutar('DELETE FROM wa_sesion WHERE odontologo_id = ?', [od])

const revivir = (tipo: string, valor: string) => {
  const v = leer(valor)
  return tipo === 'app-state-sync-key' ? proto.Message.AppStateSyncKeyData.fromObject(v) : v
}

export async function sesionMySQL(od: number): Promise<{ state: AuthenticationState; saveCreds: () => Promise<unknown> }> {
  const f = await consultarUno<{ valor: string }>("SELECT valor FROM wa_sesion WHERE odontologo_id = ? AND tipo = 'creds' AND clave = 'creds'", [od])
  const creds: AuthenticationCreds = f ? leer(f.valor) : initAuthCreds()

  return {
    saveCreds: () => ejecutar(
      "INSERT INTO wa_sesion (odontologo_id, tipo, clave, valor) VALUES (?, 'creds', 'creds', ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)", [od, escribir(creds)]),
    state: {
      creds,
      keys: {
        async get<T extends keyof SignalDataTypeMap>(tipo: T, ids: string[]) {
          const r: { [id: string]: SignalDataTypeMap[T] } = {}
          if (!ids.length) return r
          for (const x of await consultar<{ clave: string; valor: string }>(
            'SELECT clave, valor FROM wa_sesion WHERE odontologo_id = ? AND tipo = ? AND clave IN (?)', [od, tipo, ids])) r[x.clave] = revivir(tipo, x.valor)
          return r
        },
        async set(datos) {
          const guardar: [number, string, string, string][] = []
          const borrar: [number, string, string][] = []
          for (const [tipo, porId] of Object.entries(datos)) {
            for (const [clave, valor] of Object.entries(porId ?? {})) {
              if (valor) guardar.push([od, tipo, clave, escribir(valor)])
              else borrar.push([od, tipo, clave])
            }
          }
          if (!guardar.length && !borrar.length) return
          await transaccion(async (con) => {
            for (let i = 0; i < guardar.length; i += 200) {
              await ejecutar('INSERT INTO wa_sesion (odontologo_id, tipo, clave, valor) VALUES ? ON DUPLICATE KEY UPDATE valor = VALUES(valor)', [guardar.slice(i, i + 200)], con)
            }
            for (const b of borrar) await ejecutar('DELETE FROM wa_sesion WHERE odontologo_id = ? AND tipo = ? AND clave = ?', b, con)
          })
        },
        async clear() { await ejecutar("DELETE FROM wa_sesion WHERE odontologo_id = ? AND tipo <> 'creds'", [od]) },
      },
    },
  }
}
