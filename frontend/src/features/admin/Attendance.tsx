import { useRef, useState, type FormEvent } from 'react'
import { AlertCircle, QrCode, X } from 'lucide-react'
import { api, type CheckInResult } from '../../shared/api'
import { errorMessage } from '../../shared/errors'
import '../dashboard/Panels.css'
import { FrontDeskSopCard } from './attendance/FrontDeskSopCard'
import { RecentCheckInsCard, type RecentCheckIn } from './attendance/RecentCheckInsCard'
import { ScanResultBanner } from './attendance/ScanResultBanner'

export function AdminAttendancePanel({
  timezone,
  show,
}: {
  timezone: string
  show: (text: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [scanInput, setScanInput] = useState('')
  const [scanResult, setScanResult] = useState<CheckInResult | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const [recentList, setRecentList] = useState<RecentCheckIn[]>([])

  function focusScanner() {
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }

  async function handleQuickCheckIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    let raw = scanInput.trim()
    if (!raw) return
    setScanError(null)
    setScanResult(null)

    if (raw.startsWith('{') && raw.endsWith('}')) {
      try {
        const parsed = JSON.parse(raw) as { bookingId?: string; bookingCode?: string }
        if (parsed.bookingId) raw = parsed.bookingId
        else if (parsed.bookingCode) raw = parsed.bookingCode
      } catch {
        // biarkan apa adanya agar divalidasi server
      }
    }
    if (raw.toUpperCase().startsWith('CLS-')) raw = raw.slice(4)

    setBusy(true)
    try {
      const res = await api<CheckInResult>('/admin/sessions/check-in', {
        method: 'POST',
        body: { bookingId: raw },
      })
      setScanResult(res)
      setScanInput('')
      setRecentList((prev) => [
        { ...res, timestamp: new Date() },
        ...prev.filter((item) => item.bookingId !== res.bookingId).slice(0, 9),
      ])
      show(
        res.alreadyCheckedIn
          ? `Perhatian: Tiket ${res.customerName} sudah diverifikasi sebelumnya.`
          : `Sukses: ${res.customerName} berhasil check-in kelas ${res.classTitle}!`,
      )
    } catch (err) {
      setScanError(errorMessage(err))
      show(errorMessage(err))
    } finally {
      setBusy(false)
      focusScanner()
    }
  }

  return (
    <section className="live-admin-attendance" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="panel live-form" style={{ borderLeft: '4px solid var(--color-primary)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <QrCode size={22} style={{ color: 'var(--color-primary)' }} />
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Verifikasi Masuk & Lobi Studio (Scan QR E-Ticket)</h2>
        </div>
        <p style={{ margin: '0 0 16px', fontSize: '0.88rem', color: 'var(--color-muted)', lineHeight: 1.5 }}>
          Gunakan scanner 2D QR USB/Bluetooth (mode keyboard) untuk memindai e-ticket peserta, atau ketik kode tiket / ID booking secara manual. Kolom akan otomatis kembali siap pindai setelah setiap check-in.
        </p>

        <form onSubmit={(e) => void handleQuickCheckIn(e)} style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            ref={inputRef}
            style={{
              flex: '1',
              minWidth: '280px',
              padding: '12px 16px',
              borderRadius: 0,
              border: '1px solid var(--color-border)',
              fontSize: '0.92rem',
              outline: 'none',
            }}
            aria-label="Kode QR atau ID Booking untuk check-in lobi"
            placeholder="Arahkan scanner 2D QR USB/Bluetooth atau ketik kode tiket manual (mis. WEL-2026...)"
            value={scanInput}
            onChange={(e) => setScanInput(e.target.value)}
            disabled={busy}
            autoComplete="off"
            autoFocus
          />
          {scanInput && !busy && (
            <button
              className="button button-outline"
              type="button"
              onClick={() => { setScanInput(''); focusScanner() }}
              aria-label="Bersihkan kolom kode"
            >
              <X size={15} /> Bersihkan
            </button>
          )}
          <button
            className="button button-create"
            type="submit"
            disabled={busy || !scanInput.trim()}
            style={{ whiteSpace: 'nowrap', padding: '12px 20px', fontWeight: 700 }}
          >
            {busy ? 'Memverifikasi...' : 'Verifikasi & Masuk'}
          </button>
        </form>

        {scanResult && <ScanResultBanner result={scanResult} timezone={timezone} />}

        {scanError && (
          <div
            role="alert"
            style={{
              marginTop: '14px',
              padding: '12px 16px',
              borderRadius: 0,
              background: '#fef2f2',
              border: '1px solid #fecaca',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: '#991b1b',
              fontSize: '0.88rem',
            }}
          >
            <AlertCircle size={20} style={{ color: '#dc2626', flexShrink: 0 }} />
            <span>{scanError}</span>
          </div>
        )}
      </div>

      <RecentCheckInsCard items={recentList} timezone={timezone} />
      <FrontDeskSopCard />
    </section>
  )
}
