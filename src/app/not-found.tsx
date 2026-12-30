import Link from 'next/link'

export default function NoEncontrado() {
  return (
    <main className="grid min-h-dvh place-items-center bg-encia p-6">
      <div className="max-w-md">
        <h1 className="text-5xl font-semibold">Acá falta una pieza</h1>
        <p className="mt-4 text-lg">Esta página no existe. Si venías de un enlace de turno, puede que esté incompleto: probá abrirlo de nuevo desde el mensaje.</p>
        <Link href="/" className="boton boton-azul mt-6">Ir al inicio</Link>
      </div>
    </main>
  )
}
