'use client'

import { startTransition, useActionState } from 'react'
import type { Estado } from '@/app/admin/tipos-estado'

/** Como <form action>, pero sin que React vacíe los campos cuando la acción devuelve un error. */
export function useForm(accion: (e: Estado, f: FormData) => Promise<Estado>) {
  const [estado, enviar, guardando] = useActionState(accion, null)
  return {
    estado, guardando,
    form: {
      noValidate: true,
      onSubmit: (x: React.FormEvent<HTMLFormElement>) => {
        x.preventDefault()
        const f = new FormData(x.currentTarget)
        startTransition(() => enviar(f))
      },
    },
    campo: (n: string, valor: string | number | null | undefined) => ({
      id: n, name: n, defaultValue: valor ?? '', className: 'campo', 'aria-invalid': !!estado?.campos?.[n],
    }),
    error: (n: string) => estado?.campos?.[n],
  }
}
