import { AlertCircle, CheckCircle2, KeyRound } from 'lucide-react'
import type { CheckInResult } from '../../../shared/api'
import { localDateTime } from '../../../shared/format'

export function ScanResultBanner({
  result,
  timezone,
}: {
  result: CheckInResult
  timezone: string
}) {
  return (
    <div
      style={{
        marginTop: '16px',
        padding: '18px',
        borderRadius: 0,
        background: result.alreadyCheckedIn ? '#fffbeb' : '#f0fdf4',
        border: result.alreadyCheckedIn ? '1px solid #d97706' : '1px solid #15803d',
        borderLeft: result.alreadyCheckedIn ? '4px solid #b45309' : '4px solid #15803d',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '14px',
      }}
    >
      {result.alreadyCheckedIn ? (
        <AlertCircle size={24} style={{ color: '#d97706', marginTop: '2px', flexShrink: 0 }} />
      ) : (
        <CheckCircle2 size={24} style={{ color: '#16a34a', marginTop: '2px', flexShrink: 0 }} />
      )}
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <strong style={{ color: result.alreadyCheckedIn ? '#92400e' : '#166534', fontSize: '1.05rem' }}>
            {result.alreadyCheckedIn
              ? 'Tiket Sudah Pernah Diverifikasi Sebelumnya'
              : 'Verifikasi Masuk Berhasil · Tamu Tiba di Studio'}
          </strong>
          <span className={`tag ${result.alreadyCheckedIn ? 'tag-gold' : 'tag-green'}`}>
            {result.alreadyCheckedIn ? 'Tamu Sudah Masuk' : 'Check-in Lobi Sukses'}
          </span>
        </div>
        <div style={{ fontSize: '0.9rem', color: '#374151', marginTop: '10px', lineHeight: 1.6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
            {result.avatarUrl ? (
              <img
                src={result.avatarUrl}
                alt={result.customerName}
                style={{ width: '44px', height: '44px', borderRadius: 0, objectFit: 'cover', border: '1px solid var(--color-border)' }}
              />
            ) : (
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: 0,
                  background: '#0f172a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '1rem',
                  color: '#ffffff',
                }}
              >
                {result.customerName.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <div>Nama Murid: <strong>{result.customerName}</strong></div>
              <div>Kode Tiket: <strong>{result.bookingCode || result.bookingId}</strong></div>
            </div>
          </div>
          <div>
            Kelas: <strong>{result.classTitle}</strong> · Jadwal: {localDateTime(result.startsAt, timezone)}
          </div>
          <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {result.lockerCode ? (
              <span
                style={{
                  padding: '6px 12px',
                  background: 'var(--badge-slate-bg)',
                  border: 0,
                  borderRadius: 0,
                  color: 'var(--badge-slate-ink)',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <KeyRound size={15} /> Loker Pribadi: {result.lockerCode}
              </span>
            ) : (
              <span style={{ fontSize: '0.85rem', color: '#64748b' }}>(Tidak ada loker khusus terdaftar)</span>
            )}
            <small style={{ color: '#6b7280' }}>ID Booking: {result.bookingId}</small>
          </div>
        </div>
      </div>
    </div>
  )
}
