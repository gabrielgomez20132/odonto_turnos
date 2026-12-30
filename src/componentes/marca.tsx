/** El símbolo es una pieza de odontograma: las cinco caras de un diente. */
export function Marca({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="#fff" stroke="var(--color-azul)" strokeWidth="2.6" />
      <path d="M4.500 4.500l7.500 7.500M27.500 4.500L20 12M4.500 27.500L12 20M27.500 27.500L20 20" stroke="var(--color-azul)" strokeWidth="2.6" />
      <circle cx="16" cy="16" r="5.600" fill="var(--color-encia)" stroke="var(--color-azul)" strokeWidth="2.600" />
    </svg>
  )
}

export function IconoWhatsApp({ className = 'size-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.600 15.100L2 22l5-1.300A10 10 0 1 0 12 2Zm0 18.200a8.200 8.200 0 0 1-4.200-1.200l-.3-.2-3 .8.8-2.900-.2-.3A8.200 8.200 0 1 1 12 20.200Zm4.500-6.100c-.2-.1-1.500-.7-1.700-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.200-.3.200-.5.100a6.700 6.700 0 0 1-3.300-2.900c-.3-.4.200-.4.700-1.300.1-.200 0-.300 0-.400l-.8-1.800c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.300 3 3 0 0 0-.9 2.200c0 1.300.900 2.500 1.100 2.700.1.200 1.900 2.900 4.600 4 1.700.700 2.400.800 3.200.700.500-.1 1.500-.600 1.700-1.200.2-.600.2-1.100.2-1.200-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  )
}
