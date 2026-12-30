import { z } from 'zod'

// Qué se puede armar en la página de un odontólogo. Se usa en el servidor y en el editor.
// Los textos vacíos toman el valor por defecto, así la página se ve bien desde el primer día.

export const PALETAS = {
  encia: { nombre: 'Rosa encía', fondo: '#f5bab4', fondoHondo: '#e39a94', fondoClaro: '#fdeeec', accion: '#2140c8', accionHonda: '#162c92', accionClara: '#e8ecfc', tinta: '#1b2250', tinta2: '#555c84', linea: '#dcdff0', gris: '#f5f6fc', ocupado: '#7d3f3a' },
  menta: { nombre: 'Menta', fondo: '#a9dccb', fondoHondo: '#7dbfa9', fondoClaro: '#e9f6f1', accion: '#0f5c4a', accionHonda: '#0a4135', accionClara: '#e0f1ec', tinta: '#12322b', tinta2: '#4b665f', linea: '#d5e4df', gris: '#f3f8f6', ocupado: '#2c5a4c' },
  cielo: { nombre: 'Cielo', fondo: '#b3d6f2', fondoHondo: '#86b6dc', fondoClaro: '#eaf4fc', accion: '#114b8a', accionHonda: '#0b3463', accionClara: '#e2eefa', tinta: '#13294b', tinta2: '#4e6180', linea: '#d6e2ee', gris: '#f3f7fb', ocupado: '#2f557a' },
  lavanda: { nombre: 'Lavanda', fondo: '#cfc4ee', fondoHondo: '#aa9bd6', fondoClaro: '#f3f0fb', accion: '#4c2f9e', accionHonda: '#36207a', accionClara: '#ece7f9', tinta: '#271b4a', tinta2: '#5f5680', linea: '#e0dbf0', gris: '#f7f5fc', ocupado: '#51427f' },
  durazno: { nombre: 'Durazno', fondo: '#ffc89a', fondoHondo: '#eaa66f', fondoClaro: '#fff2e6', accion: '#8a2f5b', accionHonda: '#651f41', accionClara: '#f8e8ef', tinta: '#3f1a2c', tinta2: '#77525f', linea: '#eedcd9', gris: '#fcf7f5', ocupado: '#7a4a1f' },
  niebla: { nombre: 'Niebla', fondo: '#d3d9e0', fondoHondo: '#adb7c2', fondoClaro: '#f0f2f5', accion: '#1f3a4d', accionHonda: '#142735', accionClara: '#e4eaef', tinta: '#1a2730', tinta2: '#54626d', linea: '#dbe0e5', gris: '#f5f7f8', ocupado: '#46525d' },
} as const
export type Paleta = keyof typeof PALETAS

/** Variables que reemplazan a las del tema dentro de la página pública. */
export function variables(p: Paleta): Record<string, string> {
  const c = PALETAS[p]
  return {
    '--color-encia': c.fondo, '--color-encia-honda': c.fondoHondo, '--color-encia-clara': c.fondoClaro,
    '--color-azul': c.accion, '--color-azul-hondo': c.accionHonda, '--color-azul-claro': c.accionClara,
    '--color-tinta': c.tinta, '--color-tinta-2': c.tinta2, '--color-linea': c.linea, '--color-fondo': c.gris, '--color-ocupado': c.ocupado,
  }
}

const corto = z.string().trim().max(120).default('')
const largo = z.string().trim().max(3000).default('')
const imagen = z.number().int().positive().nullable().default(null)
const comun = { id: z.string().regex(/^[\w-]{1,24}$/), visible: z.boolean().default(true), titulo: corto }

const seccionZ = z.discriminatedUnion('tipo', [
  z.object({ ...comun, tipo: z.literal('obras') }),
  z.object({ ...comun, tipo: z.literal('tratamientos'), texto: largo }),
  z.object({ ...comun, tipo: z.literal('whatsapp'), texto: largo }),
  z.object({ ...comun, tipo: z.literal('donde') }),
  z.object({ ...comun, tipo: z.literal('sobre'), texto: largo, imagen }),
  z.object({ ...comun, tipo: z.literal('texto'), texto: largo, imagen }),
  z.object({ ...comun, tipo: z.literal('galeria'), imagenes: z.array(z.number().int().positive()).max(12).default([]) }),
  z.object({ ...comun, tipo: z.literal('preguntas'), items: z.array(z.object({ p: corto, r: z.string().trim().max(1000).default('') })).max(20).default([]) }),
])
export type Seccion = z.infer<typeof seccionZ>
export type TipoSeccion = Seccion['tipo']

export const webZ = z.object({
  paleta: z.enum(Object.keys(PALETAS) as [Paleta, ...Paleta[]]).default('encia'),
  logo: imagen,
  portada: z.object({ estilo: z.enum(['boca', 'foto']).default('boca'), titulo: corto, texto: largo, imagen }).prefault({}),
  secciones: z.array(seccionZ).max(20),
})
export type Web = z.infer<typeof webZ>

export const SECCIONES: Record<TipoSeccion, { nombre: string; ayuda: string; titulo: string; texto?: string; repetible?: boolean }> = {
  obras: { nombre: 'Obras sociales', ayuda: 'Salen de tu lista de obras sociales activas.', titulo: '¿Con qué obra social venís?' },
  tratamientos: { nombre: 'Tratamientos', ayuda: 'Salen de tu lista de tratamientos, con precio si lo cargaste.', titulo: '¿Qué necesitás hacerte?', texto: 'Si no estás seguro, sacá turno para una consulta y lo vemos en el sillón.' },
  whatsapp: { nombre: 'WhatsApp', ayuda: 'Se muestra solo si hay un número cargado o vinculado.', titulo: 'También podés pedirlo por WhatsApp, a cualquier hora', texto: 'Escribí la palabra turno y un asistente te muestra los horarios libres. Desde el mismo chat lo cambiás o lo cancelás. Si necesitás hablar con una persona, se lo pedís y listo.' },
  donde: { nombre: 'Dónde y cuándo', ayuda: 'Dirección y horarios de tus consultorios.', titulo: 'Dónde y cuándo' },
  sobre: { nombre: 'Sobre mí', ayuda: 'Contá tu formación y cómo trabajás. Se muestra cuando tiene texto o foto.', titulo: '' },
  texto: { nombre: 'Texto con foto', ayuda: 'Para lo que quieras: tecnología, promociones, instrucciones.', titulo: '', repetible: true },
  galeria: { nombre: 'Galería de fotos', ayuda: 'Hasta 12 fotos. Se muestra cuando hay al menos una.', titulo: 'El consultorio' },
  preguntas: { nombre: 'Preguntas frecuentes', ayuda: 'Lo que siempre te preguntan. Se muestra cuando hay al menos una.', titulo: 'Preguntas frecuentes' },
}
export const PORTADA = {
  titulo: { boca: 'Cada diente es un horario. Elegí el tuyo.', foto: 'Tu turno con el dentista, en un minuto.' },
  texto: { boca: 'Los blancos están libres. Tocá uno y reservás en un minuto, sin llamar ni crear una cuenta.', foto: 'Elegí día y horario desde acá, sin llamar ni crear una cuenta.' },
}

export const seccionNueva = (tipo: TipoSeccion, id: string): Seccion => seccionZ.parse({ id, tipo })

/** La página con la que arranca todo odontólogo nuevo. */
export const webBase = (): Web => webZ.parse({
  secciones: (['obras', 'tratamientos', 'whatsapp', 'sobre', 'galeria', 'preguntas', 'donde'] as const).map((tipo) => ({ id: tipo, tipo })),
})

/** Lee lo guardado; si algo no se entiende (una versión vieja, por ejemplo), usa la base en vez de romper la página. */
export function leerWeb(dato: unknown): Web {
  if (!dato) return webBase()
  const r = webZ.safeParse(dato)
  return r.success ? r.data : webBase()
}

/** Todas las fotos que usa una página. */
export const imagenesDe = (w: Web): number[] => [
  w.logo, w.portada.imagen, ...w.secciones.flatMap((s) => ('imagen' in s ? [s.imagen] : 'imagenes' in s ? s.imagenes : [])),
].filter((x): x is number => x !== null)
