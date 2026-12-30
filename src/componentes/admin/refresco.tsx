'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Trae los turnos nuevos cada 20 segundos mientras la agenda está a la vista. */
export function Refresco() {
  const router = useRouter()
  useEffect(() => {
    const traer = () => { if (document.visibilityState === 'visible') router.refresh() }
    const i = setInterval(traer, 20_000)
    document.addEventListener('visibilitychange', traer)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', traer) }
  }, [router])
  return null
}
