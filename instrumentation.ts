export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { correrVencimientos } = await import('./server/solicitudes')
  setInterval(() => {
    correrVencimientos().catch((error: unknown) => {
      console.error('vencimientos', error instanceof Error ? error.message : error)
    })
  }, 5 * 60 * 1000)
}
