'use client'

import { Copy } from 'lucide-react'
import { useState } from 'react'
import { IconoWhatsApp } from '@/componentes/marca'

export function EnlaceAcceso({ enlace, nombre, telefono }: { enlace: string; nombre: string; telefono?: string }) {
  const [copiado, setCopiado] = useState(false)
  const texto = `Hola, ${nombre}. Ya está lista tu página de turnos. Entrá a este enlace para elegir tu contraseña y empezar a usarla: ${enlace}\n\nSirve una sola vez y vence en 7 días.`
  return (
    <div className="space-y-3">
      <p>Pasale este enlace para que elija su contraseña. <strong>Sirve una sola vez y vence en 7 días.</strong> No lo vas a poder ver de nuevo, pero podés generar otro.</p>
      <p className="break-all rounded-xl bg-fondo px-4 py-3 font-medium">{enlace}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="boton boton-azul" onClick={async () => { await navigator.clipboard.writeText(enlace); setCopiado(true) }}><Copy className="size-4" aria-hidden /> {copiado ? 'Copiado' : 'Copiar enlace'}</button>
        <a className="boton boton-borde" target="_blank" rel="noreferrer" href={`https://wa.me/${telefono ?? ''}?text=${encodeURIComponent(texto)}`}><IconoWhatsApp /> Mandar por WhatsApp</a>
      </div>
    </div>
  )
}
