'use client'

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useId, useRef } from 'react'
import { PASOS, VARIABLES, type DatosPaso, type Nodo } from '@/lib/flujo-modelo'

type Cambiar = (d: Record<string, unknown>) => void
type Dato = [string, string]

/** Panel para completar el paso elegido. */
export function Propiedades({ n, propias, servicios, cambiar, borrar }: { n: Nodo; propias: string[]; servicios: string[]; cambiar: Cambiar; borrar: () => void }) {
  const datos: Dato[] = [...propias.map((v): Dato => [v, 'Lo que respondió el paciente']), ...VARIABLES.filter(([v]) => !propias.includes(v))]
  if (n.type === 'start') return <><h2 className="text-lg font-semibold">Inicio</h2><p className="mt-1 text-tinta-2">Acá empieza la charla cuando alguien escribe, y vuelve a empezar si escribe “menú”.</p></>
  return (
    <div className="space-y-5">
      <div><h2 className="text-lg font-semibold">{PASOS[n.type].nombre}</h2><p className="text-sm text-tinta-2">{PASOS[n.type].ayuda}</p></div>
      <Campos n={n} datos={datos} servicios={servicios} cambiar={cambiar} />
      <button type="button" className="boton boton-chico -ml-3 text-rojo hover:bg-rojo-claro" onClick={borrar}><Trash2 className="size-4" aria-hidden /> Eliminar paso</button>
    </div>
  )
}

function Campos({ n, datos, servicios, cambiar }: { n: Nodo; datos: Dato[]; servicios: string[]; cambiar: Cambiar }) {
  switch (n.type) {
    case 'message': return <Texto etiqueta="Mensaje" valor={n.data.text} datos={datos} alCambiar={(text) => cambiar({ text })} />
    case 'end': return <Texto etiqueta="Despedida" opcional valor={n.data.text} datos={datos} alCambiar={(text) => cambiar({ text })} />
    case 'question': return (
      <>
        <Texto etiqueta="Pregunta" valor={n.data.text} datos={datos} alCambiar={(text) => cambiar({ text })} />
        <Lista etiqueta="Qué tiene que responder" valor={n.data.validation} alCambiar={(validation) => cambiar({ validation })}
          opciones={[['none', 'Cualquier texto'], ['number', 'Un número'], ['dni', 'Un DNI'], ['phone', 'Un teléfono'], ['email', 'Un correo']]} />
        {n.data.validation !== 'none' && <Linea etiqueta="Si responde mal" valor={n.data.error_text} ejemplo="No pude entender ese dato. ¿Me lo escribís de nuevo?" alCambiar={(error_text) => cambiar({ error_text })} />}
        <Variable etiqueta="Guardar como" valor={n.data.variable} alCambiar={(variable) => cambiar({ variable })} />
        <Marcar etiqueta="Anotar la respuesta en el turno" ayuda="La ves en la nota del turno, en la agenda." valor={n.data.en_nota} alCambiar={(en_nota) => cambiar({ en_nota })} />
      </>
    )
    case 'options': return (
      <>
        <Texto etiqueta="Texto antes de las opciones" valor={n.data.text} datos={datos} alCambiar={(text) => cambiar({ text })} />
        <Opciones ops={n.data.options} alCambiar={(options) => cambiar({ options })} />
        <Variable etiqueta="Guardar la elección como" valor={n.data.variable} alCambiar={(variable) => cambiar({ variable })} />
        <Marcar etiqueta="Anotar la elección en el turno" valor={n.data.en_nota} alCambiar={(en_nota) => cambiar({ en_nota })} />
      </>
    )
    case 'condition': return (
      <>
        <Lista etiqueta="Si el dato" valor={n.data.variable} alCambiar={(variable) => cambiar({ variable })} opciones={[['', 'Elegí un dato'], ...conActual(datos.map(([v]): Dato => [v, v]), n.data.variable)]} />
        <Lista etiqueta="Cumple que" valor={n.data.operator} alCambiar={(operator) => cambiar({ operator })}
          opciones={[['equals', 'Es igual a'], ['not_equals', 'Es distinto de'], ['contains', 'Contiene'], ['exists', 'Tiene algún valor'], ['gt', 'Es mayor que'], ['lt', 'Es menor que']]} />
        {n.data.operator !== 'exists' && <Linea etiqueta="Valor" valor={n.data.value} alCambiar={(value) => cambiar({ value })} />}
      </>
    )
    case 'set_variable': return (
      <>
        <Variable etiqueta="Nombre del dato" valor={n.data.variable} alCambiar={(variable) => cambiar({ variable })} />
        <Linea etiqueta="Valor" valor={n.data.value} alCambiar={(value) => cambiar({ value })} />
      </>
    )
    case 'turno': return (
      <>
        <Lista etiqueta="Tratamiento" valor={n.data.servicio} alCambiar={(servicio) => cambiar({ servicio })} opciones={[['', 'Que lo elija el paciente'], ...conActual(servicios.map((s): Dato => [s, s]), n.data.servicio)]} />
        <p className="text-sm text-tinta-2">Pregunta obra social, consultorio, día, horario y datos del paciente con tu agenda real. Esa parte es fija, para que nunca se superpongan turnos.</p>
      </>
    )
    case 'preguntas': return (
      <>
        <Texto etiqueta="Texto al entrar" valor={n.data.text} datos={datos} alCambiar={(text) => cambiar({ text })} />
        <Linea etiqueta="Si no encuentra respuesta" valor={n.data.sin_respuesta} ejemplo="Eso no lo sé. ¿Me lo preguntás con otras palabras?" alCambiar={(sin_respuesta) => cambiar({ sin_respuesta })} />
        <p className="text-sm text-tinta-2">Usa las respuestas automáticas que cargás en la pantalla del bot. Al segundo intento sin respuesta sale por “No hay respuesta”.</p>
      </>
    )
    case 'handoff': return (
      <>
        <Texto etiqueta="Qué le dice al paciente" valor={n.data.text} datos={datos} alCambiar={(text) => cambiar({ text })} />
        <Texto etiqueta="Motivo que ves vos" opcional filas={2} valor={n.data.reason} datos={datos} alCambiar={(reason) => cambiar({ reason })} />
      </>
    )
    default: return <p className="text-tinta-2">No hay nada para completar: usa los datos que ya tenés cargados.</p>
  }
}

const conActual = (ops: Dato[], v: string): Dato[] => (v && !ops.some(([x]) => x === v) ? [...ops, [v, `${v} (ya no existe)`]] : ops)

function Texto({ etiqueta, valor, datos, alCambiar, opcional, filas = 5 }: { etiqueta: string; valor: string; datos: Dato[]; alCambiar: (v: string) => void; opcional?: boolean; filas?: number }) {
  const id = useId()
  const ref = useRef<HTMLTextAreaElement>(null)
  const insertar = (v: string) => {
    const t = ref.current
    const [a, b] = t ? [t.selectionStart, t.selectionEnd] : [valor.length, valor.length]
    alCambiar(`${valor.slice(0, a)}{{${v}}}${valor.slice(b)}`)
    requestAnimationFrame(() => { t?.focus(); t?.setSelectionRange(a + v.length + 4, a + v.length + 4) })
  }
  return (
    <div>
      <label htmlFor={id} className="etiqueta">{etiqueta}{opcional && <span className="font-normal text-tinta-2"> (opcional)</span>}</label>
      <textarea ref={ref} id={id} rows={filas} maxLength={3000} className="campo resize-y" value={valor} onChange={(e) => alCambiar(e.target.value)} />
      <select className="mt-1.5 min-h-9 w-full rounded-lg bg-azul-claro px-2.5 text-sm text-azul-hondo" value="" aria-label={`Insertar un dato en ${etiqueta.toLowerCase()}`} onChange={(e) => e.target.value && insertar(e.target.value)}>
        <option value="">Insertar un dato…</option>
        {datos.map(([v, t]) => <option key={v} value={v}>{v}: {t}</option>)}
      </select>
    </div>
  )
}

function Linea({ etiqueta, valor, ejemplo, alCambiar }: { etiqueta: string; valor: string; ejemplo?: string; alCambiar: (v: string) => void }) {
  const id = useId()
  return <div><label htmlFor={id} className="etiqueta">{etiqueta}</label><input id={id} className="campo" maxLength={500} value={valor} placeholder={ejemplo} onChange={(e) => alCambiar(e.target.value)} /></div>
}

function Variable({ etiqueta, valor, alCambiar }: { etiqueta: string; valor: string; alCambiar: (v: string) => void }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="etiqueta">{etiqueta} <span className="font-normal text-tinta-2">(opcional)</span></label>
      <input id={id} className="campo" maxLength={40} value={valor} placeholder="motivo" onChange={(e) => alCambiar(e.target.value.toLowerCase().replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_]/gu, ''))} />
      {valor && <p className="mt-1 text-sm text-tinta-2">Después lo usás escribiendo {`{{${valor}}}`} en cualquier texto.</p>}
    </div>
  )
}

function Lista({ etiqueta, valor, opciones, alCambiar }: { etiqueta: string; valor: string; opciones: Dato[]; alCambiar: (v: string) => void }) {
  const id = useId()
  return <div><label htmlFor={id} className="etiqueta">{etiqueta}</label><select id={id} className="campo" value={valor} onChange={(e) => alCambiar(e.target.value)}>{opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
}

const Marcar = ({ etiqueta, ayuda, valor, alCambiar }: { etiqueta: string; ayuda?: string; valor: boolean; alCambiar: (v: boolean) => void }) => (
  <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-azul" checked={valor} onChange={(e) => alCambiar(e.target.checked)} /><span><span className="font-medium">{etiqueta}</span>{ayuda && <span className="block text-sm text-tinta-2">{ayuda}</span>}</span></label>
)

function Opciones({ ops, alCambiar }: { ops: DatosPaso['options']['options']; alCambiar: (o: DatosPaso['options']['options']) => void }) {
  const mover = (i: number, d: number) => { const s = [...ops]; [s[i], s[i + d]] = [s[i + d], s[i]]; alCambiar(s) }
  const boton = 'grid size-8 shrink-0 place-items-center rounded-lg text-tinta-2 hover:bg-fondo hover:text-tinta disabled:opacity-30 [&_svg]:size-4'
  return (
    <fieldset>
      <legend className="etiqueta">Opciones</legend>
      <ol className="space-y-2">
        {ops.map((o, i) => (
          <li key={o.id} className="flex items-center gap-1">
            <span className="w-5 shrink-0 text-sm text-tinta-2">{i + 1}.</span>
            <input className="campo min-h-10 px-2.5 py-1.5" aria-label={`Opción ${i + 1}`} maxLength={200} value={o.label} onChange={(e) => alCambiar(ops.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)))} />
            <button type="button" className={boton} aria-label={`Subir la opción ${i + 1}`} disabled={!i} onClick={() => mover(i, -1)}><ArrowUp /></button>
            <button type="button" className={boton} aria-label={`Bajar la opción ${i + 1}`} disabled={i === ops.length - 1} onClick={() => mover(i, 1)}><ArrowDown /></button>
            <button type="button" className={boton} aria-label={`Quitar la opción ${i + 1}`} onClick={() => alCambiar(ops.filter((x) => x.id !== o.id))}><Trash2 /></button>
          </li>
        ))}
      </ol>
      {ops.length < 20 && <button type="button" className="boton boton-texto text-sm" onClick={() => alCambiar([...ops, { id: `o${Date.now().toString(36)}`, label: '' }])}><Plus className="size-4" aria-hidden /> Agregar opción</button>}
    </fieldset>
  )
}
