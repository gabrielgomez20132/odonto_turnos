'use client'

import { useActionState } from 'react'
import type { Estado } from '@/app/admin/tipos-estado'

export function FormIngreso({ accion: enviar, primera = false }: { accion: (e: Estado, f: FormData) => Promise<Estado>; primera?: boolean }) {
  const [e, accion, cargando] = useActionState(enviar, null)
  return (
    <form action={accion} className="mt-6 space-y-4">
      {primera && <div><label className="etiqueta" htmlFor="nombre">Tu nombre</label><input id="nombre" name="nombre" className="campo" required /></div>}
      <div><label className="etiqueta" htmlFor="email">Correo</label><input id="email" name="email" type="email" autoComplete="username" className="campo" required /></div>
      <div>
        <label className="etiqueta" htmlFor="clave">Contraseña</label>
        <input id="clave" name="clave" type="password" autoComplete={primera ? 'new-password' : 'current-password'} minLength={primera ? 8 : undefined} className="campo" required />
        {primera && <p className="mt-1.5 text-sm text-tinta-2">Al menos 8 caracteres.</p>}
      </div>
      {e?.error && <p role="alert" className="rounded-xl bg-rojo-claro px-4 py-3 text-rojo">{e.error}</p>}
      <button className="boton boton-azul w-full" disabled={cargando}>{primera ? 'Crear cuenta' : 'Ingresar'}</button>
    </form>
  )
}
