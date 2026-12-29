export type Role = 'superadmin' | 'admin_empresa' | 'admin_edificio' | 'residente'

export type SessionUser = {
  id: string
  email: string
  nombre: string
  telefono: string | null
  rol: Role
  empresaId: string | null
  activo: boolean
  esDemo: boolean
  empresaEstado: string | null
  empresaNombre: string | null
}

export type Queryable = {
  <T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>
}
