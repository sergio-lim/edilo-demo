export type Role = 'owner' | 'company' | 'admin' | 'resident'

export type ServiceId = 'barbacoa' | 'salon'

export type OrderStatus =
  | 'esperando_aprobacion'
  | 'pendiente'
  | 'confirmado'
  | 'hecho'
  | 'rechazado'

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

export type Building = {
  id: string
  companyId?: string
  name: string
  address: string
  priceBarbacoa: number
  priceSalon: number
  requiresApproval: boolean
}

export type Order = {
  id: string
  buildingId: string
  buildingName?: string
  apartment: string
  neighborName: string
  phone: string
  service: ServiceId
  date: string
  time: string
  price: number
  status: OrderStatus
  employeeName?: string | null
  rejectionReason?: string | null
  source: string
}

export type Employee = {
  id: string
  name: string
  phone: string
}

export type Resident = {
  id: string
  name: string
  email: string
  phone: string
  apartment: string
  resident_status: string
  building_id?: string
}

export const TIME_SLOTS = ['10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '21:00', '22:00']
