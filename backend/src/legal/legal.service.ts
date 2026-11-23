import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import {
  DEFAULT_HEALTH_SNAPSHOT_RETENTION_DAYS,
  DEFAULT_MIN_WITHDRAWAL_IDR,
} from '../config/app-config';
import { AuditService } from '../shared/audit.service';
import { Db } from '../shared/db';
import { LEGAL_DOC_VERSIONS, type LegalDocumentType } from '../shared/legal-versions';
import type { AuthRequest } from '../shared/security';
import {
  DEFAULT_LEGAL_DOCUMENTS,
  DEFAULT_LEGAL_SETTINGS,
  formatNextLegalVersion,
  isLegalDocumentKind,
  LEGAL_DOCUMENT_KINDS,
  LEGAL_DOCUMENT_META,
  type LegalClause,
  type LegalDocumentKind,
} from './legal-defaults';
import type { PublishLegalDocumentDto, UpdateLegalSettingsDto } from './legal.dto';

type Queryable = {
  query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    values?: unknown[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
};

type StudioAndPolicyRow = {
  name: string;
  address: string;
  timezone: string;
  guestScheduleDays: number;
  memberScheduleDays: number;
  bookingCutoffMinutes: number;
  cancellationCutoffMinutes: number;
  seatHoldMinutes: number;
  monthlyClassQuota: number;
  healthRetentionDays: number;
  minWithdrawalIdr: number;
  contactEmail: string | null;
};

export type LegalSettingsRecord = {
  legalStatus: 'draft' | 'approved';
  legalStatusBanner: string;
  legalEntityName: string;
  nib: string;
  npwp: string;
  businessLicenseNumber: string;
  pseRegistrationNumber: string;
  jurisdiction: string;
  taxStatus: string;
  pdpPicName: string;
  pdpPicRole: string;
  pdpPicEmail: string;
  pdpPicPhone: string;
  analyticsCookiesEnabled: boolean;
  updatedAt: string | null;
};

type LegalDocRow = {
  kind: LegalDocumentKind;
  consentDocType: 'privacy' | 'terms' | 'health_data' | null;
  activeVersion: string;
  revisionSeq: number;
  title: string;
  intro: string;
  clauses: LegalClause[];
  legalBasis: string[];
  updatedAt: string | null;
};

export type LegalRevisionItem = {
  id: number;
  kind: LegalDocumentKind;
  version: string;
  title: string;
  changeNote: string;
  publishedByName: string | null;
  publishedAt: string;
};

export type LegalVariableInfo = {
  token: string;
  key: string;
  label: string;
  currentValue: string;
};

export function formatDurationLabelId(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded === 0) return '0 menit';
  if (rounded >= 60 && rounded % 60 === 0) return `${rounded / 60} jam`;
  return `${rounded} menit`;
}

export function formatCurrencyIdr(amount: number): string {
  return `Rp${new Intl.NumberFormat('id-ID').format(Math.max(0, Math.round(amount)))}`;
}

export function resolveLegalPlaceholders(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(variables, key) ? variables[key] : match,
  );
}

/** Membaca versi dokumen aktif dari tabel legal_documents untuk pencatatan bukti user_consents. */
export async function readActiveConsentVersions(
  executor: Queryable,
): Promise<Record<LegalDocumentType, string>> {
  const res = await executor.query<{ consent_doc_type: string; active_version: string }>(
    'SELECT consent_doc_type, active_version FROM legal_documents WHERE consent_doc_type IS NOT NULL',
  );
  const versions: Record<LegalDocumentType, string> = { ...LEGAL_DOC_VERSIONS };
  for (const row of res.rows) {
    if (
      (row.consent_doc_type === 'terms' ||
        row.consent_doc_type === 'privacy' ||
        row.consent_doc_type === 'health_data') &&
      row.active_version
    ) {
      versions[row.consent_doc_type] = row.active_version;
    }
  }
  return versions;
}

@Injectable()
export class LegalService {
  private readonly audit: AuditService;

  constructor(
    private readonly db: Db,
    @Optional() audit?: AuditService,
  ) {
    this.audit = audit ?? new AuditService(db);
  }

  private assertValidKind(rawKind: string): LegalDocumentKind {
    if (!isLegalDocumentKind(rawKind)) {
      throw new NotFoundException('Dokumen legal tidak ditemukan');
    }
    return rawKind;
  }

  private sanitizeDocumentInput(input: {
    title: string;
    intro: string;
    clauses: Array<{ title: string; body: string; riskReviewNote?: string }>;
    legalBasis: string[];
  }): {
    title: string;
    intro: string;
    clauses: LegalClause[];
    legalBasis: string[];
  } {
    const title = input.title.trim();
    const intro = input.intro.trim();
    const clauses: LegalClause[] = input.clauses.map((clause) => {
      const cleanedTitle = clause.title.trim();
      const cleanedBody = clause.body.trim();
      const cleanedNote = clause.riskReviewNote?.trim() ?? '';
      return cleanedNote
        ? { title: cleanedTitle, body: cleanedBody, riskReviewNote: cleanedNote }
        : { title: cleanedTitle, body: cleanedBody };
    });
    const legalBasis = input.legalBasis.map((item) => item.trim()).filter((item) => item.length > 0);
    if (!legalBasis.length) {
      throw new BadRequestException('Minimal 1 rujukan dasar hukum wajib diisi');
    }
    return { title, intro, clauses, legalBasis };
  }

  private async loadRuntimeContext(): Promise<{
    settings: LegalSettingsRecord;
    studio: StudioAndPolicyRow;
    variables: Record<string, string>;
    variableList: LegalVariableInfo[];
  }> {
    const [studioRes, settingsRes] = await Promise.all([
      this.db.query<StudioAndPolicyRow>(
        `SELECT s.name, s.address, s.timezone,
                p.guest_schedule_days AS "guestScheduleDays",
                p.member_schedule_days AS "memberScheduleDays",
                p.booking_cutoff_minutes AS "bookingCutoffMinutes",
                p.cancellation_cutoff_minutes AS "cancellationCutoffMinutes",
                p.seat_hold_minutes AS "seatHoldMinutes",
                p.monthly_class_quota AS "monthlyClassQuota",
                p.health_snapshot_retention_days AS "healthRetentionDays",
                p.min_withdrawal_idr AS "minWithdrawalIdr",
                (sc.published -> 'contact' ->> 'email') AS "contactEmail"
         FROM studio s
         JOIN studio_policy p ON p.studio_id = s.id
         LEFT JOIN site_content sc ON sc.studio_id = s.id
         WHERE s.id = 1`,
      ),
      this.db.query<LegalSettingsRecord>(
        `SELECT legal_status AS "legalStatus",
                legal_status_banner AS "legalStatusBanner",
                legal_entity_name AS "legalEntityName",
                nib,
                npwp,
                business_license_number AS "businessLicenseNumber",
                pse_registration_number AS "pseRegistrationNumber",
                jurisdiction,
                tax_status AS "taxStatus",
                pdp_pic_name AS "pdpPicName",
                pdp_pic_role AS "pdpPicRole",
                pdp_pic_email AS "pdpPicEmail",
                pdp_pic_phone AS "pdpPicPhone",
                analytics_cookies_enabled AS "analyticsCookiesEnabled",
                updated_at AS "updatedAt"
         FROM studio_legal_settings
         WHERE studio_id = 1`,
      ),
    ]);

    const studio: StudioAndPolicyRow = studioRes.rows[0] ?? {
      name: 'Wellness Studio',
      address: 'Bali, Indonesia',
      timezone: 'Asia/Makassar',
      guestScheduleDays: 7,
      memberScheduleDays: 30,
      bookingCutoffMinutes: 30,
      cancellationCutoffMinutes: 60,
      seatHoldMinutes: 15,
      monthlyClassQuota: 8,
      healthRetentionDays: DEFAULT_HEALTH_SNAPSHOT_RETENTION_DAYS,
      minWithdrawalIdr: DEFAULT_MIN_WITHDRAWAL_IDR,
      contactEmail: null,
    };

    const settings: LegalSettingsRecord = settingsRes.rows[0]
      ? {
          ...settingsRes.rows[0],
          updatedAt: settingsRes.rows[0].updatedAt ? new Date(settingsRes.rows[0].updatedAt).toISOString() : null,
        }
      : { ...DEFAULT_LEGAL_SETTINGS, updatedAt: null };

    const contactEmail = studio.contactEmail?.trim() || settings.pdpPicEmail;
    const bookingCutoffText = formatDurationLabelId(studio.bookingCutoffMinutes);
    const cancellationCutoffText = formatDurationLabelId(studio.cancellationCutoffMinutes);
    const minWithdrawalFormatted = formatCurrencyIdr(studio.minWithdrawalIdr);

    const variables: Record<string, string> = {
      brandName: studio.name,
      legalEntityName: settings.legalEntityName,
      address: studio.address,
      nib: settings.nib || '-',
      npwp: settings.npwp || '-',
      pseNumber: settings.pseRegistrationNumber || '-',
      businessLicenseNumber: settings.businessLicenseNumber || '-',
      jurisdiction: settings.jurisdiction,
      taxStatus: settings.taxStatus,
      pdpPicName: settings.pdpPicName,
      pdpPicRole: settings.pdpPicRole,
      privacyEmail: settings.pdpPicEmail,
      contactEmail,
      timezone: studio.timezone,
      bookingCutoffMinutes: String(studio.bookingCutoffMinutes),
      bookingCutoffText,
      cancellationCutoffMinutes: String(studio.cancellationCutoffMinutes),
      cancellationCutoffText,
      seatHoldMinutes: String(studio.seatHoldMinutes),
      monthlyClassQuota: String(studio.monthlyClassQuota),
      guestScheduleDays: String(studio.guestScheduleDays),
      memberScheduleDays: String(studio.memberScheduleDays),
      healthRetentionDays: String(studio.healthRetentionDays),
      minWithdrawalIdr: minWithdrawalFormatted,
      cookieSessionName: 'wellness.sid',
    };

    const variableList: LegalVariableInfo[] = [
      { key: 'brandName', token: '{{brandName}}', label: 'Nama Brand Studio', currentValue: variables.brandName },
      { key: 'legalEntityName', token: '{{legalEntityName}}', label: 'Nama Badan Usaha', currentValue: variables.legalEntityName },
      { key: 'address', token: '{{address}}', label: 'Alamat Studio', currentValue: variables.address },
      { key: 'jurisdiction', token: '{{jurisdiction}}', label: 'Wilayah Hukum / Forum', currentValue: variables.jurisdiction },
      { key: 'taxStatus', token: '{{taxStatus}}', label: 'Status Pajak', currentValue: variables.taxStatus },
      { key: 'pdpPicName', token: '{{pdpPicName}}', label: 'Nama PIC UU PDP', currentValue: variables.pdpPicName },
      { key: 'privacyEmail', token: '{{privacyEmail}}', label: 'Email Privasi / PDP', currentValue: variables.privacyEmail },
      { key: 'contactEmail', token: '{{contactEmail}}', label: 'Email Kontak Studio', currentValue: variables.contactEmail },
      { key: 'timezone', token: '{{timezone}}', label: 'Zona Waktu Studio', currentValue: variables.timezone },
      { key: 'bookingCutoffText', token: '{{bookingCutoffText}}', label: 'Batas Tutup Booking', currentValue: variables.bookingCutoffText },
      { key: 'cancellationCutoffText', token: '{{cancellationCutoffText}}', label: 'Batas Pembatalan Gratis', currentValue: variables.cancellationCutoffText },
      { key: 'seatHoldMinutes', token: '{{seatHoldMinutes}}', label: 'Durasi Tahan Kursi (Menit)', currentValue: variables.seatHoldMinutes },
      { key: 'monthlyClassQuota', token: '{{monthlyClassQuota}}', label: 'Kuota Kelas Bulanan', currentValue: variables.monthlyClassQuota },
      { key: 'guestScheduleDays', token: '{{guestScheduleDays}}', label: 'Jendela Jadwal Tamu (Hari)', currentValue: variables.guestScheduleDays },
      { key: 'memberScheduleDays', token: '{{memberScheduleDays}}', label: 'Jendela Jadwal Member (Hari)', currentValue: variables.memberScheduleDays },
      { key: 'healthRetentionDays', token: '{{healthRetentionDays}}', label: 'Retensi Data Kesehatan (Hari)', currentValue: variables.healthRetentionDays },
      { key: 'minWithdrawalIdr', token: '{{minWithdrawalIdr}}', label: 'Minimum Penarikan Saldo', currentValue: variables.minWithdrawalIdr },
      { key: 'cookieSessionName', token: '{{cookieSessionName}}', label: 'Nama Cookie Sesi', currentValue: variables.cookieSessionName },
    ];

    return { settings, studio, variables, variableList };
  }

  private async loadDocuments(kinds?: LegalDocumentKind[]): Promise<LegalDocRow[]> {
    const res = await this.db.query<LegalDocRow>(
      `SELECT kind,
              consent_doc_type AS "consentDocType",
              active_version AS "activeVersion",
              revision_seq AS "revisionSeq",
              title,
              intro,
              clauses,
              legal_basis AS "legalBasis",
              updated_at AS "updatedAt"
       FROM legal_documents`,
    );
    const byKind = new Map<LegalDocumentKind, LegalDocRow>();
    for (const row of res.rows) {
      byKind.set(row.kind, {
        ...row,
        updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
      });
    }

    const targets = kinds ?? [...LEGAL_DOCUMENT_KINDS];
    return targets.map((kind) => {
      const existing = byKind.get(kind);
      if (existing) return existing;
      const fallback = DEFAULT_LEGAL_DOCUMENTS[kind];
      return {
        kind,
        consentDocType: fallback.consentDocType,
        activeVersion: '2026-11-v1',
        revisionSeq: 1,
        title: fallback.title,
        intro: fallback.intro,
        clauses: fallback.clauses,
        legalBasis: fallback.legalBasis,
        updatedAt: null,
      };
    });
  }

  private renderDocument(
    doc: LegalDocRow,
    variables: Record<string, string>,
    legalStatus: 'draft' | 'approved',
  ) {
    const meta = LEGAL_DOCUMENT_META[doc.kind];
    return {
      kind: doc.kind,
      activeVersion: doc.activeVersion,
      updatedAt: doc.updatedAt,
      eyebrow: `${meta.eyebrowPrefix} · VERSI ${doc.activeVersion.toUpperCase()}`,
      title: resolveLegalPlaceholders(doc.title, variables),
      intro: resolveLegalPlaceholders(doc.intro, variables),
      clauses: doc.clauses.map((clause) => {
        const renderedClause: LegalClause = {
          title: resolveLegalPlaceholders(clause.title, variables),
          body: resolveLegalPlaceholders(clause.body, variables),
        };
        if (legalStatus !== 'approved' && clause.riskReviewNote?.trim()) {
          renderedClause.riskReviewNote = resolveLegalPlaceholders(clause.riskReviewNote, variables);
        }
        return renderedClause;
      }),
      legalBasis: doc.legalBasis.map((basis) => resolveLegalPlaceholders(basis, variables)),
    };
  }

  async getPublicLegalState() {
    const [ctx, docs] = await Promise.all([this.loadRuntimeContext(), this.loadDocuments()]);
    return {
      settings: ctx.settings,
      policySummary: {
        bookingCutoffMinutes: ctx.studio.bookingCutoffMinutes,
        cancellationCutoffMinutes: ctx.studio.cancellationCutoffMinutes,
        seatHoldMinutes: ctx.studio.seatHoldMinutes,
        monthlyClassQuota: ctx.studio.monthlyClassQuota,
        guestScheduleDays: ctx.studio.guestScheduleDays,
        memberScheduleDays: ctx.studio.memberScheduleDays,
        healthRetentionDays: ctx.studio.healthRetentionDays,
        minWithdrawalIdr: ctx.studio.minWithdrawalIdr,
        timezone: ctx.studio.timezone,
      },
      documents: docs.map((doc) => this.renderDocument(doc, ctx.variables, ctx.settings.legalStatus)),
    };
  }

  async getPublicDocument(rawKind: string) {
    const kind = this.assertValidKind(rawKind);
    const [ctx, docs] = await Promise.all([this.loadRuntimeContext(), this.loadDocuments([kind])]);
    return {
      settings: ctx.settings,
      document: this.renderDocument(docs[0], ctx.variables, ctx.settings.legalStatus),
    };
  }

  async listDocumentRevisions(rawKind: string): Promise<LegalRevisionItem[]> {
    const kind = this.assertValidKind(rawKind);
    const res = await this.db.query<LegalRevisionItem>(
      `SELECT r.id,
              r.kind,
              r.version,
              r.title,
              r.change_note AS "changeNote",
              u.full_name AS "publishedByName",
              r.published_at AS "publishedAt"
       FROM legal_document_revisions r
       LEFT JOIN app_users u ON u.id = r.published_by
       WHERE r.kind = $1
       ORDER BY r.published_at DESC, r.id DESC
       LIMIT 30`,
      [kind],
    );
    return res.rows.map((row) => ({
      ...row,
      id: Number(row.id),
      publishedAt: new Date(row.publishedAt).toISOString(),
    }));
  }

  async getAdminLegalState() {
    const [ctx, docs, revisions] = await Promise.all([
      this.loadRuntimeContext(),
      this.loadDocuments(),
      Promise.all(LEGAL_DOCUMENT_KINDS.map((kind) => this.listDocumentRevisions(kind))),
    ]);
    const revByKind = new Map<LegalDocumentKind, LegalRevisionItem[]>();
    LEGAL_DOCUMENT_KINDS.forEach((kind, index) => {
      revByKind.set(kind, revisions[index]);
    });

    return {
      settings: ctx.settings,
      placeholderVariables: ctx.variableList,
      documents: docs.map((doc) => ({
        ...doc,
        renderedPreview: this.renderDocument(doc, ctx.variables, ctx.settings.legalStatus),
        revisions: revByKind.get(doc.kind) ?? [],
      })),
    };
  }

  async updateSettings(adminId: string, body: UpdateLegalSettingsDto, req: AuthRequest) {
    await this.db.transaction(async (client) => {
      await client.query(
        `INSERT INTO studio_legal_settings (
           studio_id, legal_status, legal_status_banner, legal_entity_name,
           nib, npwp, business_license_number, pse_registration_number,
           jurisdiction, tax_status, pdp_pic_name, pdp_pic_role,
           pdp_pic_email, pdp_pic_phone, analytics_cookies_enabled, updated_by, updated_at
         )
         VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, now())
         ON CONFLICT (studio_id) DO UPDATE SET
           legal_status = EXCLUDED.legal_status,
           legal_status_banner = EXCLUDED.legal_status_banner,
           legal_entity_name = EXCLUDED.legal_entity_name,
           nib = EXCLUDED.nib,
           npwp = EXCLUDED.npwp,
           business_license_number = EXCLUDED.business_license_number,
           pse_registration_number = EXCLUDED.pse_registration_number,
           jurisdiction = EXCLUDED.jurisdiction,
           tax_status = EXCLUDED.tax_status,
           pdp_pic_name = EXCLUDED.pdp_pic_name,
           pdp_pic_role = EXCLUDED.pdp_pic_role,
           pdp_pic_email = EXCLUDED.pdp_pic_email,
           pdp_pic_phone = EXCLUDED.pdp_pic_phone,
           analytics_cookies_enabled = EXCLUDED.analytics_cookies_enabled,
           updated_by = EXCLUDED.updated_by,
           updated_at = now()`,
        [
          body.legalStatus,
          body.legalStatusBanner.trim(),
          body.legalEntityName.trim(),
          body.nib.trim(),
          body.npwp.trim(),
          body.businessLicenseNumber.trim(),
          body.pseRegistrationNumber.trim(),
          body.jurisdiction.trim(),
          body.taxStatus.trim(),
          body.pdpPicName.trim(),
          body.pdpPicRole.trim(),
          body.pdpPicEmail.trim().toLowerCase(),
          body.pdpPicPhone.trim(),
          body.analyticsCookiesEnabled,
          adminId,
        ],
      );
      await this.audit.record(
        {
          actorId: adminId,
          action: 'update_legal_settings',
          resourceType: 'studio_legal_settings',
          resourceId: 'studio:1',
          metadata: {
            legalStatus: body.legalStatus,
            legalEntityName: body.legalEntityName.trim(),
            analyticsCookiesEnabled: body.analyticsCookiesEnabled,
          },
          req,
        },
        client,
      );
    });
    return this.getAdminLegalState();
  }

  private async commitDocumentRevision(
    kind: LegalDocumentKind,
    adminId: string,
    payload: {
      title: string;
      intro: string;
      clauses: LegalClause[];
      legalBasis: string[];
    },
    changeNote: string,
    auditAction: 'publish_legal_document' | 'reset_legal_document',
    req: AuthRequest,
  ) {
    const cleanNote = changeNote.trim().slice(0, 300);
    await this.db.transaction(async (client) => {
      const studioRes = await client.query<{ timezone: string }>('SELECT timezone FROM studio WHERE id = 1');
      const timezone = studioRes.rows[0]?.timezone || 'Asia/Makassar';

      const currentRes = await client.query<{ revision_seq: number; active_version: string }>(
        'SELECT revision_seq, active_version FROM legal_documents WHERE kind = $1 FOR UPDATE',
        [kind],
      );
      const existing = currentRes.rows[0];
      const nextSeq = existing ? existing.revision_seq + 1 : 1;
      const nextVersion = formatNextLegalVersion(timezone, nextSeq);
      const consentDocType = LEGAL_DOCUMENT_META[kind].consentDocType;

      await client.query(
        `INSERT INTO legal_documents (
           kind, consent_doc_type, active_version, revision_seq, title, intro, clauses, legal_basis, updated_by, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, now())
         ON CONFLICT (kind) DO UPDATE SET
           active_version = EXCLUDED.active_version,
           revision_seq = EXCLUDED.revision_seq,
           title = EXCLUDED.title,
           intro = EXCLUDED.intro,
           clauses = EXCLUDED.clauses,
           legal_basis = EXCLUDED.legal_basis,
           updated_by = EXCLUDED.updated_by,
           updated_at = now()`,
        [
          kind,
          consentDocType,
          nextVersion,
          nextSeq,
          payload.title,
          payload.intro,
          JSON.stringify(payload.clauses),
          JSON.stringify(payload.legalBasis),
          adminId,
        ],
      );

      await client.query(
        `INSERT INTO legal_document_revisions (
           kind, version, title, intro, clauses, legal_basis, published_by, change_note
         )
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8)`,
        [
          kind,
          nextVersion,
          payload.title,
          payload.intro,
          JSON.stringify(payload.clauses),
          JSON.stringify(payload.legalBasis),
          adminId,
          cleanNote,
        ],
      );

      await this.audit.record(
        {
          actorId: adminId,
          action: auditAction,
          resourceType: 'legal_document',
          resourceId: kind,
          metadata: {
            kind,
            previousVersion: existing?.active_version ?? null,
            version: nextVersion,
            revisionSeq: nextSeq,
            changeNote: cleanNote,
          },
          req,
        },
        client,
      );
    });

    return this.getAdminLegalState();
  }

  async publishDocument(
    rawKind: string,
    adminId: string,
    body: PublishLegalDocumentDto,
    req: AuthRequest,
  ) {
    const kind = this.assertValidKind(rawKind);
    const sanitized = this.sanitizeDocumentInput(body);
    return this.commitDocumentRevision(
      kind,
      adminId,
      sanitized,
      body.changeNote ?? 'Pembaruan naskah dokumen legal oleh Superadmin',
      'publish_legal_document',
      req,
    );
  }

  async resetDocumentToDefault(rawKind: string, adminId: string, req: AuthRequest) {
    const kind = this.assertValidKind(rawKind);
    const defaults = DEFAULT_LEGAL_DOCUMENTS[kind];
    return this.commitDocumentRevision(
      kind,
      adminId,
      {
        title: defaults.title,
        intro: defaults.intro,
        clauses: defaults.clauses,
        legalBasis: defaults.legalBasis,
      },
      'Pulihkan dokumen ke templat baku sistem',
      'reset_legal_document',
      req,
    );
  }
}
