import type { ReactNode } from 'react'
import { Plus_Jakarta_Sans } from 'next/font/google'
import './globals.css'
import { RegisterSW } from '../src/RegisterSW'

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
})

export const metadata = {
  title: 'EDILO',
  description: 'Servicios para edificios, residentes y empresas.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/favicon.svg' },
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-UY" className={jakarta.variable}>
      <head>
        <meta name="theme-color" content="#0B1F3A" />
      </head>
      <body className={jakarta.className}>
        {children}
        <RegisterSW />
      </body>
    </html>
  )
}
