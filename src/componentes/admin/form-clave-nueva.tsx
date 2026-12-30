'use client'

import { useActionState } from 'react'
import { elegirClave } from '@/app/admin/acciones-cuenta'

export function FormClaveNueva({ token, email }: { token: string; email: string }) {
  const [e, accion, cargando] = useActionState(elegirClave.bind(null, token), null)
  return (
    <form action={accion} className="mt-6 space-y-4">
      <input type="hidden" autoComplete="username" value={email} readOnly />
      <div>
        <label className="etiqueta" htmlFor="clave">Contraseña</label>
        <input id="clave" name="clave" type="password" autoComplete="new-password" minLength={8} className="campo" required autoFocus />
        <p className="mt-1.5 text-sm text-tinta-2">Al menos 8 caracteres.</p>
      </div>
      {e?.error && <p role="alert" className="rounded-xl bg-rojo-claro px-4 py-3 text-rojo">{e.error}</p>}
      <button className="boton boton-azul w-full" disabled={cargando}>Guardar y entrar</button>
    </form>
  )
}
