import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb)

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const hash = ((await scrypt(password, salt, 64)) as Buffer).toString('hex')
  return `${salt}:${hash}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const next = (await scrypt(password, salt, 64)) as Buffer
  const prev = Buffer.from(hash, 'hex')
  return next.length === prev.length && timingSafeEqual(next, prev)
}

export function generatePassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = randomBytes(8)
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')
}

export function newId(prefix: string): string {
  return `${prefix}-${randomBytes(8).toString('hex')}`
}
