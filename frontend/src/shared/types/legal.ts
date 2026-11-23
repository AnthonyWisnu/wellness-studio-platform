export type LegalDocumentKind = 'privacy' | 'terms' | 'cookies' | 'health'

export type LegalClause = {
  title: string
  body: string
  riskReviewNote?: string
}

export type LegalSettingsRecord = {
  legalStatus: 'draft' | 'approved'
  legalStatusBanner: string
  legalEntityName: string
  nib: string
  npwp: string
  businessLicenseNumber: string
  pseRegistrationNumber: string
  jurisdiction: string
  taxStatus: string
  pdpPicName: string
  pdpPicRole: string
  pdpPicEmail: string
  pdpPicPhone: string
  analyticsCookiesEnabled: boolean
  updatedAt: string | null
}

export type RenderedLegalDocument = {
  kind: LegalDocumentKind
  activeVersion: string
  updatedAt: string | null
  eyebrow: string
  title: string
  intro: string
  clauses: LegalClause[]
  legalBasis: string[]
}

export type LegalVariableInfo = {
  token: string
  key: string
  label: string
  currentValue: string
}

export type LegalRevisionItem = {
  id: number
  kind: LegalDocumentKind
  version: string
  title: string
  changeNote: string
  publishedByName: string | null
  publishedAt: string
}

export type AdminLegalDocumentRecord = {
  kind: LegalDocumentKind
  consentDocType: 'privacy' | 'terms' | 'health_data' | null
  activeVersion: string
  revisionSeq: number
  title: string
  intro: string
  clauses: LegalClause[]
  legalBasis: string[]
  updatedAt: string | null
  renderedPreview: RenderedLegalDocument
  revisions: LegalRevisionItem[]
}

export type AdminLegalState = {
  settings: LegalSettingsRecord
  placeholderVariables: LegalVariableInfo[]
  documents: AdminLegalDocumentRecord[]
}

export type PublicLegalDocumentResponse = {
  settings: LegalSettingsRecord
  document: RenderedLegalDocument
}
