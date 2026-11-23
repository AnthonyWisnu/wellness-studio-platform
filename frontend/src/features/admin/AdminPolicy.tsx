import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { Check, LockKeyhole, RefreshCw } from 'lucide-react'
import type { Policy } from '../../shared/api'
import { AdminStateBox } from '../../shared/components/AdminStateBox'
import type { AdminTab } from './admin-types'

type PolicyProps = {
  adminTab: AdminTab
  policy: Policy | null
  loading?: boolean
  onRetry?: () => void
  setPolicy: Dispatch<SetStateAction<Policy | null>>
  busy: boolean
  savePolicy: (event: FormEvent<HTMLFormElement>) => void
}

const hintStyle = { color: '#475569', fontSize: '12px', marginTop: '2px', display: 'block' } as const

export function AdminPolicy({
  adminTab,
  policy,
  loading = false,
  onRetry,
  setPolicy,
  busy,
  savePolicy,
}: PolicyProps) {
  if (adminTab !== 'policy') return null
  if (loading && !policy) {
    return <AdminStateBox variant="loading" message="Memuat aturan studio..." />
  }
  if (!policy) {
    return (
      <AdminStateBox
        variant="error"
        message="Data aturan studio belum dapat dimuat."
        action={
          onRetry ? (
            <button type="button" className="button button-outline" onClick={onRetry}>
              <RefreshCw size={15} aria-hidden="true" /> Muat ulang
            </button>
          ) : undefined
        }
      />
    )
  }

  return (
    <form className="panel live-form live-admin-form" onSubmit={(event) => void savePolicy(event)}>
      <h2>Aturan Booking dan Jadwal</h2>
      <div className="live-form-grid">
        <label>
          Jadwal pengunjung (hari)
          <input
            type="number"
            min={1}
            max={90}
            value={policy.guestScheduleDays}
            onChange={(event) => setPolicy({ ...policy, guestScheduleDays: Number(event.target.value) })}
          />
          <small style={hintStyle}>Rentang kalender yang dapat dilihat publik/tamu (misal: 7 hari).</small>
        </label>
        <label>
          Jadwal member (hari)
          <input
            type="number"
            min={1}
            max={180}
            value={policy.memberScheduleDays}
            onChange={(event) => setPolicy({ ...policy, memberScheduleDays: Number(event.target.value) })}
          />
          <small style={hintStyle}>Rentang kalender yang dapat dilihat member aktif (misal: 30 hari).</small>
        </label>
        <label>
          Batas booking (menit)
          <input
            type="number"
            min={0}
            max={10080}
            step={5}
            value={policy.bookingCutoffMinutes ?? 30}
            onChange={(event) => {
              const val = event.target.value === '' ? 0 : Number(event.target.value)
              setPolicy({ ...policy, bookingCutoffMinutes: Math.max(0, Math.round(val)) })
            }}
          />
          <small style={hintStyle}>Waktu pemesanan ditutup sebelum sesi kelas dimulai (misal: 30 menit).</small>
        </label>
        <label>
          Batas pembatalan (menit)
          <input
            type="number"
            min={0}
            max={10080}
            step={5}
            value={policy.cancellationCutoffMinutes ?? 60}
            onChange={(event) => {
              const val = event.target.value === '' ? 0 : Number(event.target.value)
              setPolicy({ ...policy, cancellationCutoffMinutes: Math.max(0, Math.round(val)) })
            }}
          />
          <small style={hintStyle}>
            Batas pembatalan tepat waktu sebelum sesi dimulai (misal: 60 menit = 1 jam, 1440 menit = 24 jam).
          </small>
        </label>
        <label>
          Jatah kelas per bulan
          <input
            type="number"
            min={0}
            max={100}
            value={policy.monthlyClassQuota}
            onChange={(event) => setPolicy({ ...policy, monthlyClassQuota: Number(event.target.value) })}
          />
          <small style={hintStyle}>Kuota kelas bulanan bawaan untuk paket member (misal: 8 sesi).</small>
        </label>
        <label>
          Tahan kursi (menit)
          <input
            type="number"
            min={1}
            max={60}
            value={policy.seatHoldMinutes}
            onChange={(event) => setPolicy({ ...policy, seatHoldMinutes: Number(event.target.value) })}
          />
          <small style={hintStyle}>Durasi penahanan kursi saat proses checkout Midtrans (misal: 15 menit).</small>
        </label>
        <label>
          Prefix Kode Pesanan Studio
          <input
            type="text"
            minLength={2}
            maxLength={6}
            value={policy.bookingCodePrefix ?? 'WEL'}
            onChange={(event) =>
              setPolicy({
                ...policy,
                bookingCodePrefix: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
              })
            }
          />
          <small style={hintStyle}>
            Prefix identitas studio untuk tiket dan kartu pesanan (2-6 huruf/angka, contoh: WEL).
          </small>
        </label>
        <label>
          Retensi catatan kesehatan (hari)
          <input
            type="number"
            min={1}
            max={3650}
            value={policy.healthRetentionDays ?? 90}
            onChange={(event) => {
              const val = event.target.value === '' ? 90 : Number(event.target.value)
              setPolicy({ ...policy, healthRetentionDays: Math.max(1, Math.min(3650, Math.round(val))) })
            }}
          />
          <small style={hintStyle}>
            Jumlah hari snapshot catatan kesehatan kelas disimpan sebelum dihapus otomatis (1 - 3650 hari, default 90).
          </small>
        </label>
        <label>
          Minimum penarikan wallet (Rp)
          <input
            type="number"
            min={1000}
            max={10000000}
            step={1000}
            value={policy.minWithdrawalIdr ?? 10000}
            onChange={(event) => {
              const val = event.target.value === '' ? 10000 : Number(event.target.value)
              setPolicy({ ...policy, minWithdrawalIdr: Math.max(1000, Math.min(10000000, Math.round(val))) })
            }}
          />
          <small style={hintStyle}>
            Batas minimum pengajuan pencairan saldo wallet pelanggan ke rekening/e-wallet (Rp1.000 - Rp10.000.000).
          </small>
        </label>
      </div>

      <div className="admin-feature-switch-card">
        <div className="admin-feature-switch-header">
          <div className="admin-feature-switch-icon">
            <LockKeyhole size={20} />
          </div>
          <div className="admin-feature-switch-meta">
            <div className="admin-feature-switch-title-row">
              <strong className="admin-feature-switch-title">Modul Fasilitas Loker Fisik</strong>
              <span className={`admin-feature-status-pill ${policy.lockerEnabled ? 'active' : 'inactive'}`}>
                {policy.lockerEnabled ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>
            <p className="admin-feature-switch-desc">
              Mengatur ketersediaan sistem loker fisik studio. Jika dinonaktifkan, penetapan loker ditutup sementara
              dari meja depan dan nomor loker disembunyikan dari dashboard member.
            </p>
          </div>
        </div>
        <label className="admin-toggle-switch">
          <input
            type="checkbox"
            checked={policy.lockerEnabled}
            onChange={(event) => setPolicy({ ...policy, lockerEnabled: event.target.checked })}
          />
          <span className="admin-toggle-slider" />
          <span className="admin-toggle-label">
            {policy.lockerEnabled ? 'Fasilitas diaktifkan' : 'Fasilitas dinonaktifkan'}
          </span>
        </label>
      </div>

      <button className="button button-create" disabled={busy}>
        Simpan Aturan <Check size={16} />
      </button>
    </form>
  )
}
