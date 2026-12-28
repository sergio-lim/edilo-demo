import type { ReactNode } from 'react'
import { Plus_Jakarta_Sans } from 'next/font/google'
import './globals.css'

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
})

export const metadata = {
  title: 'EDILO · Pedidos de limpieza',
  description: 'Pedidos de limpieza de barbacoa y salón para edificios.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/favicon.svg' },
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-UY" className={jakarta.variable}>
      <head>
        <meta name="theme-color" content="#0B1F3A" />
      </head>
      <body className={jakarta.className}>{children}</body>
    </html>
  )
}
