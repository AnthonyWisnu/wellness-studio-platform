import { useState, type FormEvent } from 'react'
import { AlertTriangle, Check, ShieldCheck } from 'lucide-react'
import { api, type AdminLegalState, type LegalSettingsRecord } from '../../../shared/api'
import { errorMessage } from '../../../shared/errors'
import { localDateTime } from '../../../shared/format'

type Props = {
  initialSettings: LegalSettingsRecord
  timezone: string
  onSaved: (nextState: AdminLegalState) => void
  show: (text: string) => void
}

export function LegalSettingsForm({ initialSettings, timezone, onSaved, show }: Props) {
  const [form, setForm] = useState<LegalSettingsRecord>(initialSettings)
  const [busy, setBusy] = useState(false)
  const isApproved = form.legalStatus === 'approved'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    try {
      const next = await api<AdminLegalState>('/admin/legal/settings', {
        method: 'PUT',
        body: {
          legalStatus: form.legalStatus,
          legalStatusBanner: form.legalStatusBanner,
          legalEntityName: form.legalEntityName,
          nib: form.nib,
          npwp: form.npwp,
          businessLicenseNumber: form.businessLicenseNumber,
          pseRegistrationNumber: form.pseRegistrationNumber,
          jurisdiction: form.jurisdiction,
          taxStatus: form.taxStatus,
          pdpPicName: form.pdpPicName,
          pdpPicRole: form.pdpPicRole,
          pdpPicEmail: form.pdpPicEmail,
          pdpPicPhone: form.pdpPicPhone,
          analyticsCookiesEnabled: form.analyticsCookiesEnabled,
        },
      })
      setForm(next.settings)
      onSaved(next)
      show('Identitas legal dan status pengesahan tersimpan.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel live-form live-admin-form" onSubmit={(e) => void handleSubmit(e)}>
      <div className={`admin-legal-banner ${isApproved ? 'is-approved' : 'is-draft'}`}>
        <div style={{ display: 'grid', gap: '4px' }}>
          <span className="admin-legal-status-pill">
            {isApproved ? <ShieldCheck size={14} /> : <AlertTriangle size={14} />}
            {isApproved ? 'SUDAH DISAHKAN' : 'DRAF TINJAUAN'}
          </span>
          <span style={{ fontSize: '13px', lineHeight: 1.5 }}>
            {isApproved
              ? 'Banner peringatan DRAF dan kotak tinjauan Klausul Berisiko otomatis disembunyikan pada halaman publik.'
              : 'Halaman legal publik masih menampilkan banner peringatan DRAF dan catatan tinjauan konsultan hukum.'}
          </span>
        </div>
        {form.updatedAt && (
          <small style={{ fontSize: '12px' }}>
            Diperbarui: {localDateTime(form.updatedAt, timezone)}
          </small>
        )}
      </div>

      <h3 className="admin-legal-section-title">Status Pengesahan Dokumen</h3>
      <div className="live-form-grid">
        <label>
          Status Publikasi Hukum
          <select
            value={form.legalStatus}
            onChange={(e) =>
              setForm({
                ...form,
                legalStatus: e.target.value === 'approved' ? 'approved' : 'draft',
                legalStatusBanner:
                  e.target.value === 'approved' && form.legalStatusBanner.startsWith('DRAF')
                    ? 'Dokumen legal resmi berlaku untuk operasional studio'
                    : e.target.value === 'draft' &&
                        form.legalStatusBanner === 'Dokumen legal resmi berlaku untuk operasional studio'
                      ? 'DRAF untuk ditinjau konsultan hukum, belum disahkan'
                      : form.legalStatusBanner,
              })
            }
          >
            <option value="draft">Draf Tinjauan (tampilkan peringatan DRAF)</option>
            <option value="approved">Sudah Disahkan (sembunyikan banner DRAF)</option>
          </select>
        </label>
        <label>
          Teks Banner Status Dokumen
          <input
            required
            minLength={3}
            maxLength={200}
            value={form.legalStatusBanner}
            onChange={(e) => setForm({ ...form, legalStatusBanner: e.target.value })}
          />
        </label>
      </div>

      <h3 className="admin-legal-section-title">Identitas Badan Usaha & Perizinan</h3>
      <div className="live-form-grid">
        <label>
          Nama Badan Usaha Resmi
          <input
            required
            minLength={2}
            maxLength={160}
            value={form.legalEntityName}
            onChange={(e) => setForm({ ...form, legalEntityName: e.target.value })}
          />
        </label>
        <label>
          Nomor Induk Berusaha (NIB)
          <input
            maxLength={80}
            value={form.nib}
            onChange={(e) => setForm({ ...form, nib: e.target.value })}
          />
        </label>
        <label>
          NPWP Badan Usaha
          <input
            maxLength={80}
            value={form.npwp}
            onChange={(e) => setForm({ ...form, npwp: e.target.value })}
          />
        </label>
        <label>
          Nomor Izin Usaha / OSS
          <input
            maxLength={120}
            value={form.businessLicenseNumber}
            onChange={(e) => setForm({ ...form, businessLicenseNumber: e.target.value })}
          />
        </label>
        <label>
          Nomor Tanda Daftar PSE Komdigi
          <input
            maxLength={120}
            value={form.pseRegistrationNumber}
            onChange={(e) => setForm({ ...form, pseRegistrationNumber: e.target.value })}
          />
        </label>
        <label>
          Wilayah Hukum / Forum Sengketa
          <input
            required
            minLength={3}
            maxLength={160}
            value={form.jurisdiction}
            onChange={(e) => setForm({ ...form, jurisdiction: e.target.value })}
          />
        </label>
        <label>
          Status Pajak (PKP / Non-PKP)
          <input
            required
            minLength={3}
            maxLength={200}
            value={form.taxStatus}
            onChange={(e) => setForm({ ...form, taxStatus: e.target.value })}
          />
        </label>
      </div>

      <h3 className="admin-legal-section-title">Penanggung Jawab Pelindungan Data Pribadi (PIC UU PDP)</h3>
      <div className="live-form-grid">
        <label>
          Nama PIC UU PDP
          <input
            required
            minLength={2}
            maxLength={120}
            value={form.pdpPicName}
            onChange={(e) => setForm({ ...form, pdpPicName: e.target.value })}
          />
        </label>
        <label>
          Jabatan PIC UU PDP
          <input
            required
            minLength={2}
            maxLength={140}
            value={form.pdpPicRole}
            onChange={(e) => setForm({ ...form, pdpPicRole: e.target.value })}
          />
        </label>
        <label>
          Email Kontak Privasi Resmi
          <input
            required
            type="email"
            maxLength={160}
            value={form.pdpPicEmail}
            onChange={(e) => setForm({ ...form, pdpPicEmail: e.target.value })}
          />
        </label>
        <label>
          Telepon / WhatsApp PIC Privasi
          <input
            maxLength={40}
            value={form.pdpPicPhone}
            onChange={(e) => setForm({ ...form, pdpPicPhone: e.target.value })}
          />
        </label>
      </div>

      <label className="live-checkbox" style={{ marginTop: '6px' }}>
        <input
          type="checkbox"
          checked={form.analyticsCookiesEnabled}
          onChange={(e) => setForm({ ...form, analyticsCookiesEnabled: e.target.checked })}
        />{' '}
        Aktifkan penanda penggunaan cookie analitik opsional (sesuaikan juga isi Kebijakan Cookie bila aktif).
      </label>

      <div style={{ marginTop: '10px' }}>
        <button type="submit" className="button button-primary" disabled={busy} style={{ minHeight: '44px' }}>
          <Check size={16} /> Simpan Identitas Legal
        </button>
      </div>
    </form>
  )
}
