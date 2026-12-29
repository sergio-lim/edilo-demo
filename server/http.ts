export function json(data: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(data, {
    status,
    headers: { 'cache-control': 'private, no-store', ...headers },
  })
}

export function fail(message: string, status = 400): Response {
  return json({ error: message }, status)
}

export class HttpError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export function assertMutationOrigin(request: Request): Response | null {
  if (request.method === 'GET' || request.method === 'HEAD') return null
  const site = request.headers.get('sec-fetch-site')
  if (site === 'same-origin' || site === 'none') return null
  if (!site) {
    const origin = request.headers.get('origin')
    if (!origin || origin === 'null') return fail('Origen no permitido', 403)
    return null
  }
  return fail('Origen no permitido', 403)
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    return (await request.json()) as Record<string, unknown>
  } catch {
    return {}
  }
}

export function text(value: unknown): string {
  return String(value ?? '').trim()
}

export function emailOf(value: unknown): string {
  return text(value).toLowerCase()
}
