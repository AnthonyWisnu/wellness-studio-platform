export const LEGAL_DOC_VERSIONS = {
  terms: '2026-11-v1',
  privacy: '2026-11-v1',
  health_data: '2026-11-v1',
} as const;

export type LegalDocumentType = keyof typeof LEGAL_DOC_VERSIONS;
