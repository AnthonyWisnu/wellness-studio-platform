export function NotFoundPage({ go }: { go: (path: string) => void }) {
  return (
    <main className="shell wellness-public-state" role="alert">
      <span className="eyebrow">404</span>
      <h1>Halaman tidak ditemukan</h1>
      <p>Alamat yang Anda tuju tidak tersedia atau telah dipindahkan.</p>
      <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '16px' }}>
        <button type="button" className="button button-primary" onClick={() => go('/')}>
          Kembali ke beranda
        </button>
        <button type="button" className="button button-outline" onClick={() => go('/jadwal')}>
          Lihat jadwal kelas
        </button>
      </div>
    </main>
  )
}
