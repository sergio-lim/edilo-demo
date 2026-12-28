export type Role = 'owner' | 'company' | 'admin' | 'resident'

export type SessionUser = {
  id: string
  email: string
  name: string
  phone: string
  role: Role
  companyId: string | null
  buildingId: string | null
  apartment: string | null
  residentStatus: string | null
  isDemo: boolean
  companyStatus: string | null
  companyName: string | null
}
