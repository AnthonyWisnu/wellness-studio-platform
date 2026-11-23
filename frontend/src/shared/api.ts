const base = '/api/v1'

export class ApiError extends Error {
  readonly status: number
  readonly errorCode?: string
  readonly correlationId?: string
  constructor(message: string, status: number, errorCode?: string, correlationId?: string) {
    super(message)
    this.status = status
    this.errorCode = errorCode
    this.correlationId = correlationId
  }
}

let cachedCsrfToken: string | null = null
let csrfInFlight: Promise<string> | null = null

const SESSION_ROTATING_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/logout',
  '/auth/change-password',
  '/auth/reset-password',
])

export function resetCsrfToken() {
  cachedCsrfToken = null
  csrfInFlight = null
}

async function fetchFreshCsrfToken(): Promise<string> {
  if (csrfInFlight) return csrfInFlight
  csrfInFlight = (async () => {
    let response: Response
    try {
      response = await fetch(`${base}/auth/csrf`, { credentials: 'same-origin' })
    } catch {
      throw new ApiError(
        'Tidak dapat terhubung ke layanan studio. Periksa koneksi internet Anda dan coba lagi.',
        0,
      )
    }
    if (!response.ok)
      throw new ApiError(
        'Tidak dapat memulai sesi. Silakan muat ulang halaman dan coba lagi.',
        response.status,
        undefined,
        response.headers.get('x-request-id') ?? undefined,
      )
    const token = ((await response.json()) as { token: string }).token
    cachedCsrfToken = token
    return token
  })()
  try {
    return await csrfInFlight
  } finally {
    csrfInFlight = null
  }
}

async function csrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedCsrfToken) return cachedCsrfToken
  return fetchFreshCsrfToken()
}

export async function api<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    body?: unknown
    headers?: Record<string, string>
  } = {},
): Promise<T> {
  const method = options.method ?? 'GET'

  async function execute(forceFreshCsrf: boolean): Promise<Response> {
    const headers: Record<string, string> = { ...options.headers }
    if (method !== 'GET') headers['x-csrf-token'] = await csrfToken(forceFreshCsrf)
    if (options.body !== undefined && !(options.body instanceof FormData))
      headers['content-type'] = 'application/json'
    try {
      return await fetch(`${base}${path}`, {
        method,
        headers,
        credentials: 'same-origin',
        body:
          options.body === undefined
            ? undefined
            : options.body instanceof FormData
              ? options.body
              : JSON.stringify(options.body),
      })
    } catch {
      throw new ApiError(
        'Tidak dapat terhubung ke layanan studio. Periksa koneksi internet Anda dan coba lagi.',
        0,
      )
    }
  }

  let response = await execute(false)
  if (response.status === 204) {
    if (SESSION_ROTATING_PATHS.has(path)) resetCsrfToken()
    return undefined as T
  }

  let result = (await response.json().catch(() => null)) as
    | T
    | { message?: string | string[]; errorCode?: string; correlationId?: string }
    | null

  // Retry 1x otomatis bila token CSRF kedaluwarsa/sesi diperbarui
  if (
    method !== 'GET' &&
    response.status === 403 &&
    result &&
    typeof result === 'object' &&
    'errorCode' in result &&
    result.errorCode === 'CSRF_INVALID'
  ) {
    resetCsrfToken()
    response = await execute(true)
    if (response.status === 204) {
      if (SESSION_ROTATING_PATHS.has(path)) resetCsrfToken()
      return undefined as T
    }
    result = (await response.json().catch(() => null)) as
      | T
      | { message?: string | string[]; errorCode?: string; correlationId?: string }
      | null
  }

  if (!response.ok) {
    const problem = result as {
      message?: string | string[]
      errorCode?: string
      correlationId?: string
    } | null
    const rawMessage = problem && typeof problem === 'object' ? problem.message : undefined
    const errorCode = problem && typeof problem === 'object' ? problem.errorCode : undefined
    const correlationId =
      (problem && typeof problem === 'object' ? problem.correlationId : undefined) ??
      response.headers.get('x-request-id') ??
      undefined
    const baseMessage = Array.isArray(rawMessage)
      ? rawMessage.join(', ')
      : rawMessage || 'Permintaan tidak dapat diproses saat ini.'
    const displayMessage =
      response.status >= 500 && correlationId
        ? `${baseMessage} (Ref: ${correlationId.slice(0, 8)})`
        : baseMessage
    throw new ApiError(displayMessage, response.status, errorCode, correlationId)
  }

  if (SESSION_ROTATING_PATHS.has(path)) resetCsrfToken()
  return result as T
}

export type { Actor, AdminAccount } from './types/auth'
export type { Studio, Session } from './types/public'
export type { Packages, Membership, PackagePurchase } from './types/membership'
export type { BookingOptions, Booking, BookingCreated } from './types/booking'
export type { Payment, PaymentSettings } from './types/payments'
export type {
  Policy,
  AdminSession,
  AdminClassType,
  AdminPackageOption,
  AdminScheduleRule,
  ExecutiveMetricsResponse,
} from './types/catalog'
export type { HealthProfile } from './types/health'
export type {
  CoachSession,
  CoachParticipant,
  CoachParticipants,
  AdminParticipant,
  AttendanceCorrection,
  CheckInResult,
} from './types/attendance'
export type { LockerMine, AdminLocker, AdminLockers, EligibleMember, BatchLockerResult } from './types/lockers'
export type { StudioContent, MediaAsset } from './types/content'
export type {
  SiteDocument,
  SiteDraft,
  SitePageKey,
  SiteSection,
  SiteSectionType,
  SiteItem,
  PublicClassType,
} from './types/site'
export type {
  PageResult,
  PaymentListingSummary,
  BookingListingSummary,
  WalletListingSummary,
  WithdrawalSummary,
  AdminBookingRecord,
  AdminPaymentRecord,
  AdminPaymentSyncResult,
  AdminWalletRecord,
  AdminWalletEntry,
  AdminWalletLedger,
} from './types/finance'
export type {
  LegalDocumentKind,
  LegalClause,
  LegalSettingsRecord,
  RenderedLegalDocument,
  LegalVariableInfo,
  LegalRevisionItem,
  AdminLegalDocumentRecord,
  AdminLegalState,
  PublicLegalDocumentResponse,
} from './types/legal'
