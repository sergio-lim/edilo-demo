'use client'

import { Building2, Lock, Mail, Phone, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Wordmark } from './components/BrandMark'
import { api } from './lib/api'
import { ErrorText, Field, PrimaryButton } from './ui'

export function RegisterClient() {
  const [buildingId, setBuildingId] = useState('')
  const [buildingName, setBuildingName] = useState('')
  const [name, setName] = useState('')
  const [apartment, setApartment] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('edificio') ?? ''
    setBuildingId(id)
    if (!id) {
      setError('Este registro necesita el QR del edificio.')
      return
    }
    api<{ building: { name: string } }>(`public/building?id=${encodeURIComponent(id)}`)
      .then((data) => setBuildingName(data.building.name))
      .catch((err: Error) => setError(err.message))
  }, [])

  return (
    <main className="min-h-dvh overflow-y-auto bg-sand">
      <section className="bg-ink px-5 pt-8 pb-14 text-white">
        <Wordmark />
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight">Crear cuenta de vecino</h1>
        {buildingName && (
          <p className="mt-2 inline-flex items-center gap-2 text-base text-white/80">
            <Building2 className="h-4 w-4" strokeWidth={1.75} />
            {buildingName}
          </p>
        )}
      </section>
      <section className="relative -mt-8 px-4 pb-8">
        <form
          className="card-surface mx-auto w-full max-w-md space-y-4 rounded-3xl p-6"
          onSubmit={async (event) => {
            event.preventDefault()
            setError('')
            try {
              await api('auth/register', {
                method: 'POST',
                body: JSON.stringify({ buildingId, name, apartment, phone, email, password }),
              })
              window.location.href = '/'
            } catch (err) {
              setError(err instanceof Error ? err.message : 'No se pudo registrar')
            }
          }}
        >
          <Field label="Nombre" value={name} onChange={setName} icon={UserRound} />
          <Field label="Apartamento" value={apartment} onChange={setApartment} icon={Building2} />
          <Field label="Teléfono" value={phone} onChange={setPhone} icon={Phone} />
          <Field label="Email" value={email} onChange={setEmail} type="email" icon={Mail} />
          <Field label="Contraseña" value={password} onChange={setPassword} type="password" icon={Lock} />
          <ErrorText message={error} />
          <PrimaryButton type="submit">Registrarme</PrimaryButton>
        </form>
      </section>
    </main>
  )
}
