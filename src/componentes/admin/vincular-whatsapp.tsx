'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { comandoWhatsApp } from '@/app/admin/acciones'
import type { EstadoWhatsApp } from '@/app/api/admin/whatsapp/route'

export function VincularWhatsApp() {
  const router = useRouter()
  const [e, setE] = useState<EstadoWhatsApp | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const previo = useRef<string | null>(null)

  const leer = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/whatsapp')
      if (r.status === 401) return router.refresh()
      const x: EstadoWhatsApp = await r.json()
      setE(x)
      if (previo.current && previo.current !== x.estado && x.estado === 'conectado') router.refresh() // actualiza el cartel del menú
      previo.current = x.estado
    } catch { /* se reintenta en la próxima vuelta */ }
  }, [router])
  useEffect(() => {
    leer()
    const i = setInterval(() => { if (document.visibilityState === 'visible') leer() }, 2000)
    return () => clearInterval(i)
  }, [leer])

  const mandar = async (c: 'vincular' | 'desvincular') => {
    setOcupado(true)
    await comandoWhatsApp(c)
    if (c === 'desvincular') await new Promise((r) => setTimeout(r, 2500))
    await leer()
    setOcupado(false); setConfirmando(false)
    if (c === 'desvincular') router.refresh()
  }

  if (!e) return <section className="grid min-h-60 place-items-center rounded-2xl bg-white p-7 text-tinta-2">Consultando el estado…</section>

  return (
    <section className="rounded-2xl bg-white p-5 sm:p-7" aria-live="polite">
      {!e.botPrendido ? (
        <>
          <h2 className="text-2xl font-semibold">El bot no está prendido</h2>
          <p className="mt-2 text-tinta-2">Es el programa que se conecta a WhatsApp y corre junto con la web. En la computadora o el servidor donde está instalado, abrí una terminal en la carpeta del proyecto y ejecutá:</p>
          <pre className="mt-3 rounded-xl bg-tinta px-4 py-3 text-white"><code>npm run bot</code></pre>
          <p className="mt-3 text-tinta-2">Cuando arranque, esta pantalla se actualiza sola.</p>
        </>
      ) : e.estado === 'conectado' ? (
        <>
          <h2 className="text-2xl font-semibold text-verde">WhatsApp conectado</h2>
          <p className="mt-2 text-lg">Responde desde el <strong>{e.telefono}</strong>{e.nombre && ` (${e.nombre})`}.</p>
          <p className="mt-2 text-tinta-2">Para probarlo, escribile <strong>turno</strong> a este número desde otro celular.</p>
          {confirmando ? (
            <div className="mt-5 rounded-xl bg-rojo-claro p-4">
              <p className="font-semibold">El bot va a dejar de responder y no saldrán recordatorios.</p>
              <div className="mt-3 flex gap-2"><button type="button" className="boton boton-rojo" disabled={ocupado} onClick={() => mandar('desvincular')}>{ocupado ? 'Desvinculando…' : 'Desvincular'}</button><button type="button" className="boton boton-borde" onClick={() => setConfirmando(false)}>Mantener conectado</button></div>
            </div>
          ) : <button type="button" className="boton boton-borde mt-5" onClick={() => setConfirmando(true)}>Desvincular</button>}
        </>
      ) : e.estado === 'qr' && e.qr ? (
        <>
          <h2 className="text-2xl font-semibold">Escaneá este código con tu celular</h2>
          <div className="mt-5 grid items-center gap-7 sm:grid-cols-[15rem_1fr]">
            <div className="mx-auto w-60 rounded-2xl border-[10px] border-encia bg-white p-3 [&_svg]:block [&_svg]:w-full" role="img" aria-label="Código QR para vincular WhatsApp" dangerouslySetInnerHTML={{ __html: e.qr }} />
            <ol className="list-decimal space-y-2.5 pl-5 text-lg marker:font-semibold marker:text-azul">
              <li>Abrí WhatsApp en el celular del consultorio.</li>
              <li>Tocá el menú <strong>⋮</strong> en Android o <strong>Configuración</strong> en iPhone.</li>
              <li>Entrá a <strong>Dispositivos vinculados</strong>.</li>
              <li>Tocá <strong>Vincular un dispositivo</strong> y apuntá la cámara acá.</li>
            </ol>
          </div>
          <p className="mt-5 text-sm text-tinta-2">El código cambia cada pocos segundos; esta pantalla siempre muestra el vigente.</p>
        </>
      ) : e.estado === 'conectando' ? (
        <div className="py-10 text-center"><h2 className="text-2xl font-semibold">Conectando con WhatsApp…</h2><p className="mt-2 text-tinta-2">{e.aviso ?? 'El código aparece en unos segundos.'}</p></div>
      ) : (
        <>
          <h2 className="text-2xl font-semibold">Vinculá el WhatsApp del consultorio</h2>
          {e.aviso && <p role="alert" className="mt-3 rounded-xl bg-ambar-claro px-4 py-3 text-ambar">{e.aviso}</p>}
          <p className="mt-2 text-tinta-2">Es como abrir WhatsApp Web: te mostramos un código QR, lo escaneás con el celular y el bot empieza a responder desde ese número.</p>
          <button type="button" className="boton boton-azul mt-5 text-lg" disabled={ocupado} onClick={() => mandar('vincular')}>Mostrar código QR</button>
        </>
      )}
    </section>
  )
}
