import { Fragment } from 'react'

/** Muestra un texto como lo va a mostrar WhatsApp: *negrita*, _cursiva_ y, resaltados, los {{datos}}. */
export function Formato({ texto }: { texto: string }) {
  return texto.split(/(\*[^*\n]+\*|_[^_\n]+_|\{\{[^}]*\}\})/).map((x, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{x}</Fragment>
    if (x[0] === '{') return <span key={i} className="rounded bg-azul-claro px-1 text-azul-hondo">{x.slice(2, -2).split('|')[0].trim()}</span>
    return x[0] === '*' ? <strong key={i}><Formato texto={x.slice(1, -1)} /></strong> : <em key={i}><Formato texto={x.slice(1, -1)} /></em>
  })
}
