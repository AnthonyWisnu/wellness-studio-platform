import rawProfile from './studio-profile.json'

export type ContentMode = 'demo' | 'production'

export type StudioConfigField<T> = {
  value: T
  status: string
}

export type StudioProfileConfig = typeof rawProfile

export const STUDIO_PROFILE_CONFIG: StudioProfileConfig = rawProfile

export function getContentMode(): ContentMode {
  const mode = (import.meta.env.VITE_CONTENT_MODE ?? 'demo').trim().toLowerCase()
  return mode === 'production' ? 'production' : 'demo'
}

export function isDemoContentMode(): boolean {
  return getContentMode() === 'demo'
}

export const STUDIO_PROFILE = {
  contentStatus: rawProfile.contentStatus,
  legalStatus: rawProfile.legalStatus,
  legalVersion: rawProfile.legalVersion,
  legalStatusBanner: rawProfile.legalStatusBanner,
  demoFooterNotice: rawProfile.demoFooterNotice,
  brandName: rawProfile.studio.brandName.value,
  legalEntityName: rawProfile.studio.legalEntityName.value,
  nib: rawProfile.studio.nib.value,
  npwp: rawProfile.studio.npwp.value,
  businessLicenseNumber: rawProfile.studio.businessLicenseNumber.value,
  pseRegistrationNumber: rawProfile.studio.pseRegistrationNumber.value,
  businessAddress: rawProfile.studio.businessAddress.value,
  jurisdiction: rawProfile.studio.jurisdiction.value,
  domain: rawProfile.studio.domain.value,
  contactEmail: rawProfile.studio.contactEmail.value,
  privacyEmail: rawProfile.studio.privacyEmail.value,
  phone: rawProfile.studio.phone.value,
  whatsapp: rawProfile.studio.whatsapp.value,
  operatingHours: rawProfile.studio.operatingHours.value,
  timezone: rawProfile.studio.timezone.value,
  pdpPicName: rawProfile.studio.pdpPicName.value,
  pdpPicRole: rawProfile.studio.pdpPicRole.value,
  pdpPicEmail: rawProfile.studio.pdpPicEmail.value,
  pdpPicPhone: rawProfile.studio.pdpPicPhone.value,
  taxStatus: rawProfile.studio.taxStatus.value,
  rates: {
    dropInYogaIdr: rawProfile.operationsAndSampleRates.dropInYogaIdr.value,
    dropInPilatesIdr: rawProfile.operationsAndSampleRates.dropInPilatesIdr.value,
    membershipMonthlyIdr: rawProfile.operationsAndSampleRates.membershipMonthlyIdr.value,
    minWithdrawalIdr: rawProfile.operationsAndSampleRates.minWithdrawalIdr.value,
    seatHoldMinutes: rawProfile.operationsAndSampleRates.seatHoldMinutes.value,
    bookingCutoffMinutes: rawProfile.operationsAndSampleRates.bookingCutoffMinutes.value,
    freeCancelHours: rawProfile.operationsAndSampleRates.freeCancelHours.value,
    healthRetentionDays: rawProfile.operationsAndSampleRates.healthRetentionDays.value,
  },
  developer: {
    entityName: rawProfile.developer.entityName.value,
    technicalContactEmail: rawProfile.developer.technicalContactEmail.value,
    supportHours: rawProfile.developer.supportHours.value,
  },
} as const
