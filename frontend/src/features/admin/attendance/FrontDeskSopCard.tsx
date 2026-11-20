import { ShieldCheck } from 'lucide-react'

export function FrontDeskSopCard() {
  return (
    <div className="panel" style={{ background: '#ffffff', border: '1px solid var(--color-border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
        <ShieldCheck size={20} style={{ color: 'var(--color-primary)' }} />
        <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--color-ink)' }}>
          Prosedur Standar Operasional Meja Depan (Front Desk SOP)
        </h3>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '14px',
          fontSize: '0.86rem',
          color: 'var(--color-muted)',
        }}
      >
        <div style={{ padding: '14px', background: 'var(--color-canvas)', borderRadius: 0, border: '1px solid var(--color-border)' }}>
          <strong style={{ display: 'block', color: 'var(--color-ink)', marginBottom: '4px' }}>
            1. Validasi E-Ticket QR
          </strong>
          Pindai kode QR atau masukkan ID Booking peserta saat tiba di lobi studio untuk memvalidasi tiket masuk.
        </div>
        <div style={{ padding: '14px', background: 'var(--color-canvas)', borderRadius: 0, border: '1px solid var(--color-border)' }}>
          <strong style={{ display: 'block', color: 'var(--color-ink)', marginBottom: '4px' }}>
            2. Konfirmasi & Pengarahan Loker
          </strong>
          Sistem secara otomatis menampilkan nomor loker fisik aktif member. Arahkan murid ke kompartemen loker dan ruang ganti.
        </div>
        <div style={{ padding: '14px', background: 'var(--color-canvas)', borderRadius: 0, border: '1px solid var(--color-border)' }}>
          <strong style={{ display: 'block', color: 'var(--color-ink)', marginBottom: '4px' }}>
            3. Presensi Matras Kelas (Wewenang Coach)
          </strong>
          Presensi kehadiran fisik di atas matras latihan dilakukan secara eksklusif oleh Pelatih di dalam ruang kelas melalui Coach Dashboard.
        </div>
      </div>
    </div>
  )
}
