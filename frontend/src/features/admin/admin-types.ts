export type AdminTab =
  | 'sessions'
  | 'manage'
  | 'classes'
  | 'packages'
  | 'rules'
  | 'accounts'
  | 'attendance'
  | 'policy'
  | 'legal'
  | 'payment'
  | 'lockers'
  | 'content'
  | 'finance'
  | 'events'
  | 'profile'
export type GatewayForm = {
  merchantId: string
  clientKey: string
  serverKey: string
  signatureKey: string
}
