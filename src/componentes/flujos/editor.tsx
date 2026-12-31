'use client'

import '@xyflow/react/dist/style.css'
import { addEdge, Background, Controls, MiniMap, ReactFlow, ReactFlowProvider, useEdgesState, useNodesInitialized, useNodesState, useReactFlow, type Connection, type Edge, type Node } from '@xyflow/react'
import { ArrowLeft, LayoutGrid, MessageCircle, Plus, Undo2, X } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import type { Estado } from '@/app/admin/tipos-estado'
import { datosNuevos, PASOS, revisar, salidas, type Grafo, type Nodo, type TipoPaso } from '@/lib/flujo-modelo'
import { Contexto, Paso } from './paso'
import { Propiedades } from './propiedades'
import { Simulador, type Probar } from './simulador'

const TIPOS = Object.keys(PASOS) as (keyof typeof PASOS)[]
const nodeTypes = Object.fromEntries(['start', ...TIPOS].map((t) => [t, Paso]))
const GRUPOS = [['charla', 'Charla'], ['consultorio', 'Consultorio'], ['camino', 'Caminos']] as const
const ESTILO = { type: 'smoothstep', style: { stroke: '#8d94bb', strokeWidth: 1.75 }, interactionWidth: 24 }

const aLienzo = (g: Grafo) => ({
  nodes: g.nodes.map((n): Node => ({ ...n, deletable: n.type !== 'start' })),
  edges: g.edges.map((e): Edge => ({ ...e, ...ESTILO })),
})
const aGrafo = (nodes: Node[], edges: Edge[]): Grafo => ({
  nodes: nodes.map((n) => ({ id: n.id, type: n.type, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) }, data: n.data }) as Nodo),
  edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? null })),
})

type Props = {
  flujo: { id: number; nombre: string; activo: boolean; sin_publicar: boolean; grafo: Grafo }
  servicios: string[]; volver: string; de?: string
  guardar: (id: number, nombre: string, grafo: unknown) => Promise<Estado>
  publicar: (id: number) => Promise<Estado>
  probar: Probar
}

export const EditorFlujo = (p: Props) => <ReactFlowProvider><Editor {...p} /></ReactFlowProvider>

function Editor({ flujo, servicios, volver, de, guardar, publicar, probar }: Props) {
  const inicial = useMemo(() => aLienzo(flujo.grafo), [flujo.grafo])
  const [nodes, setNodes, onNodesChange] = useNodesState(inicial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(inicial.edges)
  const [nombre, setNombre] = useState(flujo.nombre)
  const [activo, setActivo] = useState(flujo.activo)
  const [pendiente, setPendiente] = useState(flujo.sin_publicar || !flujo.activo)
  const [guardado, setGuardado] = useState<'si' | 'no' | 'error'>('si')
  const [aviso, setAviso] = useState<Estado>(null)
  const [panel, setPanel] = useState<'paso' | 'probar' | 'agregar'>('paso')
  const [actual, setActual] = useState<string | null>(null)
  const [publicando, hacer] = useTransition()
  const [atras, setAtras] = useState<string[]>([])
  const rf = useReactFlow()
  const medidos = useNodesInitialized()
  const encuadrado = useRef(false)
  useEffect(() => {
    if (!medidos || encuadrado.current) return
    encuadrado.current = true
    rf.fitView({ maxZoom: 1, padding: '28px' })
  }, [medidos, rf])
  const lienzo = useRef<HTMLDivElement>(null)

  const grafo = useMemo(() => aGrafo(nodes, edges), [nodes, edges])
  const foto = JSON.stringify({ nombre, grafo })
  const problemas = useMemo(() => revisar(grafo), [grafo])
  const elegidos = nodes.filter((n) => n.selected)
  const elegido = elegidos.length === 1 ? (elegidos[0] as unknown as Nodo) : null
  const conexion = !elegidos.length ? edges.filter((e) => e.selected)[0] : undefined
  const propias = useMemo(() => [...new Set(grafo.nodes.flatMap((n) => ('variable' in n.data && n.type !== 'condition' && n.data.variable ? [n.data.variable] : [])))], [grafo])
  const contexto = useMemo(() => ({ problemas, actual }), [problemas, actual])

  // ── Guardado automático y deshacer ──
  const guardada = useRef(foto)
  const vigente = useRef(foto)
  vigente.current = foto
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined)
  const cola = useRef<Promise<boolean>>(Promise.resolve(true))

  const mandar = useCallback((recordar = true) => {
    clearTimeout(espera.current)
    espera.current = undefined
    if (vigente.current !== guardada.current) {
      const previa = guardada.current
      if (recordar) setAtras((a) => [...a.slice(-49), previa])
      guardada.current = vigente.current
      const x = JSON.parse(vigente.current) as { nombre: string; grafo: Grafo }
      cola.current = cola.current.then(async () => {
        const r = await guardar(flujo.id, x.nombre, x.grafo).catch(() => ({ error: 'No se pudo guardar. Revisá tu conexión: se reintenta con el próximo cambio.' }) as Estado)
        setGuardado(r?.error ? 'error' : 'si')
        if (r?.error) setAviso(r)
        return !r?.error
      })
    }
    return cola.current
  }, [guardar, flujo.id])

  useEffect(() => {
    if (foto === guardada.current) return
    setGuardado('no'); setPendiente(true); setAviso(null)
    clearTimeout(espera.current)
    espera.current = setTimeout(() => mandar(), 700)
  }, [foto, mandar])
  useEffect(() => {
    const alSalir = (e: BeforeUnloadEvent) => { if (espera.current) e.preventDefault() }
    addEventListener('beforeunload', alSalir)
    return () => { removeEventListener('beforeunload', alSalir); if (espera.current) mandar() }
  }, [mandar])

  const deshacer = useCallback(() => {
    const sinGuardar = vigente.current !== guardada.current
    const s = sinGuardar ? guardada.current : atras.at(-1)
    if (!s) return
    clearTimeout(espera.current); espera.current = undefined
    if (!sinGuardar) setAtras((a) => a.slice(0, -1))
    const x = JSON.parse(s) as { nombre: string; grafo: Grafo }
    const l = aLienzo(x.grafo)
    setNodes(l.nodes); setEdges(l.edges); setNombre(x.nombre)
    if (sinGuardar) { setGuardado('si'); return }
    vigente.current = s
    setGuardado('no'); setPendiente(true); setAviso(null)
    mandar(false)
  }, [atras, mandar, setNodes, setEdges])
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.shiftKey || (e.target as HTMLElement).closest('input, textarea, select')) return
      e.preventDefault(); deshacer()
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  }, [deshacer])

  // ── Cambios en el lienzo ──
  const conectar = useCallback((c: Connection) => setEdges((es) => addEdge({ ...c, id: `e-${c.source}|${c.sourceHandle}`, ...ESTILO },
    es.filter((e) => !(e.source === c.source && (e.sourceHandle ?? null) === (c.sourceHandle ?? null))))), [setEdges]) // cada salida lleva a un solo lugar

  const agregar = (t: TipoPaso, donde?: { x: number; y: number }) => {
    const id = `${t}_${Date.now().toString(36)}`
    const desde = donde ? null : elegido
    const caja = lienzo.current!.getBoundingClientRect()
    let position = donde ?? (desde ? { x: desde.position.x + 320, y: desde.position.y } : rf.screenToFlowPosition({ x: caja.x + caja.width / 2 - 120, y: caja.y + caja.height / 3 }))
    // Se corre hacia abajo hasta encontrar un hueco.
    for (let choca; (choca = nodes.find((n) => Math.abs(n.position.x - position.x) < 250 && position.y < n.position.y + (n.measured?.height ?? 120) + 20 && position.y + 130 > n.position.y));) position = { x: position.x, y: choca.position.y + (choca.measured?.height ?? 120) + 24 }
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), { id, type: t, position, data: datosNuevos(t), selected: true } as Node])
    // Si hay un paso elegido con una salida libre, el nuevo queda conectado ahí.
    const libre = desde && salidas(desde).find((s) => !edges.some((e) => e.source === desde.id && (e.sourceHandle ?? null) === s.id))
    if (libre) conectar({ source: desde!.id, sourceHandle: libre.id, target: id, targetHandle: null })
    setPanel('paso')
    if (!donde) requestAnimationFrame(() => rf.setCenter(position.x + 120, position.y + 80, { zoom: Math.max(rf.getZoom(), 0.7), duration: 250 }))
  }
  const cambiar = (d: Record<string, unknown>) => {
    if (!elegido) return
    const nuevo = { ...elegido, data: { ...elegido.data, ...d } } as Nodo
    setNodes((ns) => ns.map((n) => (n.id === elegido.id ? { ...n, data: nuevo.data as Node['data'] } : n)))
    if (d.options) { // al quitar una opción se va su conexión
      const ids = salidas(nuevo).map((s) => s.id)
      setEdges((es) => es.filter((e) => e.source !== elegido.id || ids.includes(e.sourceHandle ?? null)))
    }
  }
  const borrar = () => elegido && rf.deleteElements({ nodes: [{ id: elegido.id }] })
  const enfocar = (id: string) => {
    setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === id })))
    setPanel('paso')
    rf.fitView({ nodes: [{ id }], duration: 300, maxZoom: 1 })
  }
  /** Acomoda los pasos en columnas, según a cuántos pasos están del inicio. */
  const ordenar = () => {
    const nivel = new Map<string, number>()
    let fila = nodes.filter((n) => n.type === 'start').map((n) => n.id)
    for (let k = 0; fila.length; k++) {
      fila.forEach((id) => nivel.set(id, k))
      fila = [...new Set(fila.flatMap((id) => { const n = nodes.find((x) => x.id === id) as unknown as Nodo; return salidas(n).flatMap((s) => edges.filter((e) => e.source === id && (e.sourceHandle ?? null) === s.id).map((e) => e.target)) }))].filter((id) => !nivel.has(id))
    }
    const ultimo = Math.max(0, ...nivel.values()) + 1
    const columnas = new Map<number, Node[]>()
    const orden = [...nivel.keys()]
    for (const n of [...nodes].sort((a, b) => orden.indexOf(a.id) - orden.indexOf(b.id))) { const k = nivel.get(n.id) ?? ultimo; columnas.set(k, [...(columnas.get(k) ?? []), n]) }
    const lugar = new Map<string, { x: number; y: number }>()
    for (const [k, ns] of columnas) {
      const alto = ns.reduce((t, n) => t + (n.measured?.height ?? 120) + 40, -40)
      let y = -alto / 2
      for (const n of ns) { lugar.set(n.id, { x: k * 330, y }); y += (n.measured?.height ?? 120) + 40 }
    }
    setNodes((ns) => ns.map((n) => ({ ...n, position: lugar.get(n.id)! })))
    setTimeout(() => rf.fitView({ duration: 300, maxZoom: 1, padding: '28px' }), 60)
  }

  const alPublicar = () => hacer(async () => {
    if (!(await mandar())) return
    const r = await publicar(flujo.id)
    setAviso(r)
    if (r?.ok) { setPendiente(false); setActivo(true) }
  })
  const graves = problemas.filter((p) => p.grave).length

  return (
    <div className="flex h-dvh flex-col bg-white">
      <header className="flex flex-wrap items-center gap-2 border-b border-linea px-3 py-2">
        <Link href={volver} className="grid size-10 shrink-0 place-items-center rounded-xl hover:bg-fondo" aria-label="Volver a los flujos"><ArrowLeft className="size-5" /></Link>
        <div className="w-[calc(100%-3.5rem)] min-w-0 sm:w-auto sm:max-w-md sm:flex-1">
          <input aria-label="Nombre del flujo" className="w-full truncate rounded-lg px-2 py-0.5 text-lg font-semibold hover:bg-fondo focus:bg-fondo" maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <p className="truncate px-2 text-sm text-tinta-2" role="status">{de && `${de}. `}{guardado === 'no' ? 'Guardando…' : guardado === 'error' ? 'No se guardó el último cambio.' : !activo ? 'Guardado. El bot todavía no lo usa.' : pendiente ? 'Guardado, sin publicar.' : 'Publicado.'}</p>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" className="grid size-10 place-items-center rounded-xl hover:bg-fondo disabled:opacity-30" aria-label="Deshacer" title="Deshacer" disabled={!atras.length && guardado !== 'no'} onClick={deshacer}><Undo2 className="size-5" /></button>
          <button type="button" className="hidden size-10 place-items-center rounded-xl hover:bg-fondo sm:grid" aria-label="Ordenar los pasos" title="Ordenar los pasos" onClick={ordenar}><LayoutGrid className="size-5" /></button>
          <button type="button" className="boton boton-borde px-3.5" aria-pressed={panel === 'probar'} onClick={() => setPanel(panel === 'probar' ? 'paso' : 'probar')}><MessageCircle className="size-4" aria-hidden /> Probar</button>
          <button type="button" className="boton boton-azul px-4" disabled={!pendiente || publicando} onClick={alPublicar}>{publicando ? 'Publicando…' : 'Publicar'}</button>
        </div>
      </header>
      {(aviso?.error || aviso?.ok) && (
        <p role={aviso.error ? 'alert' : 'status'} className={`flex items-center justify-between gap-3 px-4 py-2 ${aviso.error ? 'bg-rojo-claro text-rojo' : 'bg-verde-claro text-verde'}`}>{aviso.error ?? aviso.ok}<button type="button" aria-label="Cerrar aviso" onClick={() => setAviso(null)}><X className="size-4" /></button></p>
      )}

      <div className="relative flex min-h-0 flex-1">
        <aside className={`${panel === 'agregar' ? 'absolute inset-x-0 bottom-0 z-20 max-h-[65%] rounded-t-2xl border-t border-linea' : 'hidden'} overflow-y-auto bg-white p-3 lg:static lg:block lg:max-h-none lg:w-56 lg:shrink-0 lg:rounded-none lg:border-r lg:border-t-0 lg:border-linea`}>
          <div className="flex items-center justify-between lg:hidden"><h2 className="px-2 text-lg font-semibold">Agregar un paso</h2><button type="button" className="grid size-10 place-items-center" aria-label="Cerrar" onClick={() => setPanel('paso')}><X className="size-5" /></button></div>
          {GRUPOS.map(([g, titulo]) => (
            <div key={g} className="mb-4">
              <h2 className="px-2 pb-1 text-sm font-medium text-tinta-2">{titulo}</h2>
              <ul className="grid grid-cols-2 lg:grid-cols-1">
                {TIPOS.filter((t) => PASOS[t].grupo === g).map((t) => (
                  <li key={t}><button type="button" draggable title={PASOS[t].ayuda} onClick={() => agregar(t)} onDragStart={(e) => { e.dataTransfer.setData('text/paso', t); e.dataTransfer.effectAllowed = 'move' }}
                    className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left hover:bg-fondo"><span className="size-3.5 shrink-0 rounded" style={{ background: PASOS[t].color }} aria-hidden />{PASOS[t].nombre}</button></li>
                ))}
              </ul>
            </div>
          ))}
        </aside>

        <div ref={lienzo} className="relative min-w-0 flex-1 bg-fondo" onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' }}
          onDrop={(e) => { e.preventDefault(); const t = e.dataTransfer.getData('text/paso') as keyof typeof PASOS; if (t in PASOS) agregar(t, rf.screenToFlowPosition({ x: e.clientX - 120, y: e.clientY - 16 })) }}>
          <Contexto.Provider value={contexto}>
            <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={conectar}
              isValidConnection={(c) => c.source !== c.target} onNodeClick={() => setPanel('paso')} onEdgeClick={() => setPanel('paso')}
              deleteKeyCode={['Backspace', 'Delete']} minZoom={0.15} maxZoom={1.6} connectionRadius={36}>
              <Background gap={22} color="#c9cde4" />
              <Controls showInteractive={false} />
              <MiniMap pannable zoomable className="hidden! lg:block!" nodeColor={(n) => (n.type === 'start' ? '#1b2250' : PASOS[n.type as keyof typeof PASOS]?.color ?? '#8d94bb')} />
            </ReactFlow>
          </Contexto.Provider>
          <button type="button" className="boton boton-azul absolute right-3 top-3 z-10 lg:hidden" onClick={() => setPanel('agregar')}><Plus className="size-5" aria-hidden /> Agregar paso</button>
        </div>

        <aside aria-label={panel === 'probar' ? 'Prueba' : 'Paso elegido'}
          className={`${panel === 'probar' || (panel === 'paso' && (elegido || conexion)) ? 'absolute inset-x-0 bottom-0 z-20 h-[62%] rounded-t-2xl border-t border-linea' : 'hidden'} flex-col overflow-hidden bg-white lg:static lg:flex lg:h-auto lg:w-[21.5rem] lg:shrink-0 lg:rounded-none lg:border-l lg:border-t-0 lg:border-linea ${panel === 'probar' || elegido || conexion ? 'flex' : ''}`}>
          <button type="button" className="absolute right-1.5 top-1 z-10 grid size-10 place-items-center rounded-xl bg-white lg:hidden" aria-label="Cerrar panel"
            onClick={() => { if (panel === 'probar') return setPanel('paso'); setNodes((ns) => ns.map((n) => ({ ...n, selected: false }))); setEdges((es) => es.map((e) => ({ ...e, selected: false }))) }}><X className="size-5" /></button>
          {panel === 'probar' ? <div className="min-h-0 flex-1 pt-10 lg:pt-0"><Simulador grafo={grafo} probar={probar} alMover={setActual} /></div> : (
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {elegido ? <Propiedades key={elegido.id} n={elegido} propias={propias} servicios={servicios} cambiar={cambiar} borrar={borrar} />
                : conexion ? (
                  <><h2 className="text-lg font-semibold">Conexión</h2><p className="mb-3 text-tinta-2">Arrastrá desde el punto de salida a otro paso para cambiarla.</p>
                    <button type="button" className="boton boton-borde" onClick={() => rf.deleteElements({ edges: [{ id: conexion.id }] })}>Quitar conexión</button></>
                ) : (
                  <>
                    <h2 className="text-lg font-semibold">{problemas.length ? (graves ? 'Falta corregir' : 'Para revisar') : 'Todo en orden'}</h2>
                    {!problemas.length && <p className="mt-1 text-tinta-2">Tocá un paso para editarlo. Para unir dos, arrastrá desde el punto de la derecha de uno hasta el otro.</p>}
                    <ul className="mt-3 space-y-2">
                      {problemas.map((p, i) => {
                        const n = grafo.nodes.find((x) => x.id === p.nodo)
                        const clase = `block w-full rounded-xl px-3 py-2 text-left text-[15px] ${p.grave ? 'bg-rojo-claro text-rojo' : 'bg-ambar-claro text-ambar'}`
                        return <li key={i}>{n ? <button type="button" className={clase} onClick={() => enfocar(n.id)}><strong>{n.type === 'start' ? 'Inicio' : PASOS[n.type].nombre}:</strong> {p.texto}</button> : <p className={clase}>{p.texto}</p>}</li>
                      })}
                    </ul>
                  </>
                )}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
