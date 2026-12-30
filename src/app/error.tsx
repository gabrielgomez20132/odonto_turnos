'use client'

export default function Fallo({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-[70dvh] place-items-center p-6">
      <div className="max-w-md">
        <h1 className="text-4xl font-semibold">No pudimos cargar esta página</h1>
        <p className="mt-3 text-tinta-2">Puede ser un corte momentáneo. Si sos el odontólogo y recién instalás el sistema, revisá que MySQL esté prendido y que hayas corrido <code>npm run db:setup</code>.</p>
        <button type="button" className="boton boton-azul mt-6" onClick={reset}>Probar de nuevo</button>
      </div>
    </main>
  )
}
