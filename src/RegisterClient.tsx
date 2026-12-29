'use client'

import { useEffect, useState } from 'react'
import { Wordmark } from './components/BrandMark'
import { api } from './lib/api'
import { ErrorText, Field, PrimaryButton } from './ui'

type Apartamento = { id: string; numero: string; torre: string | null }

export function RegisterClient() {
  const [edificio, setEdificio] = useState<{ nombre: string; direccion: string; empresa: string } | null>(null)
  const [apartamentos, setApartamentos] = useState<Apartamento[]>([])
  const [apartamentoId, setApartamentoId] = useState('')
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [telefono, setTelefono] = useState('')
  const [password, setPassword] = useState('')
  const [codigo, setCodigo] = useState('')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const nextCodigo = params.get('codigo') ?? ''
    const nextToken = params.get('token') ?? params.get('edificio') ?? ''
    setCodigo(nextCodigo)
    setToken(nextToken)
    if (!nextCodigo && !nextToken) {
      setError('Pedí el código o el enlace de invitación de tu edificio.')
      return
    }
    api<{ edificio: { nombre: string; direccion: string; empresa: string }; apartamentos: Apartamento[] }>(
      `public/invitacion?codigo=${encodeURIComponent(nextCodigo)}&token=${encodeURIComponent(nextToken)}`,
    )
      .then((data) => {
        setEdificio(data.edificio)
        setApartamentos(data.apartamentos)
        setApartamentoId(data.apartamentos[0]?.id ?? '')
      })
      .catch((err: Error) => setError(err.message))
  }, [])

  if (done) {
    return (
      <main className="mx-auto max-w-md px-4 py-10">
        <Wordmark tone="dark" />
        <h1 className="mt-6 text-3xl font-extrabold">Tu registro está pendiente de aprobación</h1>
        <p className="mt-3 text-muted">Cuando la administración o la empresa lo aprueben, vas a poder pedir servicios.</p>
        <a href="/" className="mt-6 inline-block font-bold text-navy">
          Ir al inicio
        </a>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-md px-4 py-8">
      <Wordmark tone="dark" />
      <h1 className="mt-6 text-3xl font-extrabold">Registro</h1>
      {edificio && (
        <p className="mt-2 text-muted">
          {edificio.nombre} · {edificio.empresa}
        </p>
      )}
      <form
        className="mt-6 space-y-4"
        onSubmit={async (event) => {
          event.preventDefault()
          setBusy(true)
          setError('')
          try {
            await api('auth/registro', {
              method: 'POST',
              body: JSON.stringify({ codigo, token, nombre, email, telefono, password, apartamentoId }),
            })
            setDone(true)
          } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo registrar')
          } finally {
            setBusy(false)
          }
        }}
      >
        <Field label="Nombre" value={nombre} onChange={setNombre} />
        <Field label="Correo" value={email} onChange={setEmail} type="email" />
        <Field label="Teléfono" value={telefono} onChange={setTelefono} />
        <label className="block">
          <span className="text-sm font-bold">Apartamento</span>
          <select
            value={apartamentoId}
            onChange={(event) => setApartamentoId(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3.5 text-lg"
          >
            {apartamentos.map((item) => (
              <option key={item.id} value={item.id}>
                {item.torre ? `${item.torre} ` : ''}
                {item.numero}
              </option>
            ))}
          </select>
        </label>
        <Field label="Contraseña" value={password} onChange={setPassword} type="password" />
        <ErrorText message={error} />
        <PrimaryButton type="submit" disabled={busy || !edificio}>
          Registrarme
        </PrimaryButton>
      </form>
    </main>
  )
}
