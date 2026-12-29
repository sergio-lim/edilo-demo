import nodemailer from 'nodemailer'

export function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim())
}

export async function enviarCorreo(to: string, subject: string, text: string): Promise<{ ok: boolean; error?: string; omitido?: boolean }> {
  if (!smtpConfigured()) return { ok: true, omitido: true }
  try {
    const port = Number(process.env.SMTP_PORT || 587)
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || '' }
        : undefined,
    })
    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'EDILO <noreply@edilo.local>',
      to,
      subject,
      text,
    })
    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo enviar el correo'
    console.error('correo', message)
    return { ok: false, error: message }
  }
}
