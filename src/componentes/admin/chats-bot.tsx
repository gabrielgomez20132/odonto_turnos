'use client'

import { useState, useTransition } from 'react'
import { chatBot } from '@/app/admin/acciones'
import type { Estado } from '@/app/admin/tipos-estado'
import { mostrarTelefono } from '@/lib/telefono'
import { Mensaje } from './piezas'

const hace = (m: number) => (m < 1 ? 'recién' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : `hace ${Math.floor(m / 1440)} d`)

export function ChatsBot({ chats, errores }: {
  chats: { jid: string; telefono: string | null; nombre: string; silenciado: boolean; pausado: number; minutos: number; pide_atencion: string | null }[]
  errores: { id: number; telefono: string; detalle: string | null; paciente: string | null }[]
}) {
  const [e, setE] = useState<Estado>(null)
  const [haciendo, hacer] = useTransition()
  return (
    <>
      {errores.length > 0 && (
        <section className="rounded-2xl bg-ambar-claro p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Avisos que no llegaron</h2>
          <ul className="mt-2 space-y-1.5">{errores.map((x) => <li key={x.id}><strong>{x.paciente ?? 'Paciente'}</strong>, {mostrarTelefono(x.telefono)}: {x.detalle ?? 'WhatsApp estuvo desconectado más de 12 h.'}</li>)}</ul>
        </section>
      )}
      <section className="rounded-2xl bg-white p-5 sm:p-7">
        <h2 className="text-xl font-semibold">Chats que atendió</h2>
        <div className="my-2"><Mensaje e={e} /></div>
        {!chats.length && <p className="text-tinta-2">Cuando alguien le escriba al bot, lo vas a ver acá y vas a poder silenciarlo en ese chat.</p>}
        <ul>
          {chats.map((c) => (
            <li key={c.jid} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:flex-nowrap border-b border-linea py-2.5 last:border-0">
              <span className="min-w-0"><span className="block truncate font-semibold">{c.nombre || mostrarTelefono(c.telefono) || 'Sin nombre'}</span>
                <span className="block text-sm text-tinta-2">{c.telefono && c.nombre ? `${mostrarTelefono(c.telefono)}, ` : ''}{c.silenciado ? 'silenciado' : c.pausado ? 'en pausa: lo atendés vos' : hace(c.minutos)}</span>
                {c.pide_atencion && <span className="mt-1 block rounded-lg bg-ambar-claro px-2.5 py-1.5 text-sm text-ambar [overflow-wrap:anywhere]">Espera tu respuesta: {c.pide_atencion}</span>}</span>
              <span className="flex shrink-0 flex-wrap gap-1.5 sm:flex-col">
              {c.pide_atencion && <button type="button" className="boton boton-azul boton-chico" disabled={haciendo} onClick={() => hacer(async () => setE(await chatBot(c.jid, 'atendido')))}>Ya le respondí</button>}
              <button type="button" className="boton boton-borde boton-chico" disabled={haciendo} onClick={() => hacer(async () => setE(await chatBot(c.jid, c.silenciado || c.pausado ? 'reanudar' : 'silenciar')))}>{c.silenciado || c.pausado ? 'Que vuelva a responder' : 'No responder acá'}</button></span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
