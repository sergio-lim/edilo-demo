'use client'

import { Lock } from 'lucide-react'
import { useState } from 'react'
import { Wordmark } from './components/BrandMark'
import { api } from './lib/api'
import { ErrorText, Field, PrimaryButton } from './ui'

export function ResetClient() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4">
      <Wordmark tone="dark" />
      <h1 className="mt-6 text-3xl font-extrabold">Nueva contraseña</h1>
      {done ? (
        <p className="mt-4 text-lg">La contraseña quedó actualizada. Ya podés entrar.</p>
      ) : (
        <form
          className="mt-6 space-y-4"
          onSubmit={async (event) => {
            event.preventDefault()
            setError('')
            setBusy(true)
            try {
              const token = new URLSearchParams(window.location.search).get('token') ?? ''
              await api('auth/restablecer', { method: 'POST', body: JSON.stringify({ token, password }) })
              setDone(true)
            } catch (err) {
              setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña')
            } finally {
              setBusy(false)
            }
          }}
        >
          <Field label="Contraseña nueva" value={password} onChange={setPassword} type="password" icon={Lock} />
          <ErrorText message={error} />
          <PrimaryButton type="submit" disabled={busy}>
            Guardar contraseña
          </PrimaryButton>
        </form>
      )}
      <a href="/" className="mt-6 font-bold text-navy">
        Ir al ingreso
      </a>
    </main>
  )
}
