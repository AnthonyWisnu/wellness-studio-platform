import { ArrowUpRight, CreditCard, FileEdit, Radio, Tent, UsersRound } from 'lucide-react'
import type { ExecutiveMetricsResponse } from '../../../shared/api'

type Props = {
  data: ExecutiveMetricsResponse
  go?: (path: string) => void
}

export function StudioPulseCard({ data, go }: Props) {
  const hasDraft = Boolean(data.actionAlerts?.hasUnpublishedCmsDraft)
  const midtransReady = data.actionAlerts?.midtransConfigured ?? true

  return (
    <section className="card analytics-card" aria-label="Ringkasan operasional dan event">
      <div className="card-head">
        <div>
          <h3>Operasional, Event & Kesiapan Sistem</h3>
          <p>Ringkasan pertumbuhan pendaftar event, kapasitas instruktur, dan status integrasi studio.</p>
        </div>
      </div>

      <div className="cockpit-pulse-grid">
        <div className="cockpit-pulse-tile">
          <span>Pendaftar Event Non-Member (Leads)</span>
          <strong>{data.eventLeadsCount}</strong>
          <small>Dari {data.totalEventRegistrations} total registrasi event aktif</small>
        </div>
        <div className="cockpit-pulse-tile">
          <span>Instruktur Aktif</span>
          <strong>{data.activeCoaches}</strong>
          <small>Akun pelatih aktif terdaftar di studio</small>
        </div>
        <div className="cockpit-pulse-tile">
          <span>Konten Publik (CMS)</span>
          <strong>{hasDraft ? 'Ada Draf' : 'Sudah Terbit'}</strong>
          <small>{hasDraft ? 'Perlu diterbitkan agar tampil ke publik' : 'Seluruh perubahan sudah tayang'}</small>
        </div>
        <div className="cockpit-pulse-tile">
          <span>Gerbang Midtrans</span>
          <strong>{midtransReady ? 'Terhubung' : 'Belum Diatur'}</strong>
          <small>{midtransReady ? 'Kredensial tersimpan terenkripsi' : 'Perlu konfigurasi Merchant & Key'}</small>
        </div>
      </div>

      <div className="cockpit-shortcuts-block">
        <h4>Pintasan Pengaturan Pemilik Studio</h4>
        <div className="cockpit-shortcuts-grid">
          <button type="button" className="button button-outline" onClick={() => go?.('/dashboard/accounts')}>
            <UsersRound size={15} aria-hidden="true" /> Kelola Hak Akses Staf <ArrowUpRight size={14} aria-hidden="true" />
          </button>
          <button type="button" className="button button-outline" onClick={() => go?.('/dashboard/policy')}>
            <CreditCard size={15} aria-hidden="true" /> Aturan & Prefix Studio <ArrowUpRight size={14} aria-hidden="true" />
          </button>
          <button type="button" className="button button-outline" onClick={() => go?.('/dashboard/events')}>
            <Tent size={15} aria-hidden="true" /> Kelola Event Komunitas <ArrowUpRight size={14} aria-hidden="true" />
          </button>
          <button type="button" className="button button-outline" onClick={() => go?.('/dashboard/content')}>
            <FileEdit size={15} aria-hidden="true" /> Konten Publik <ArrowUpRight size={14} aria-hidden="true" />
          </button>
          <button type="button" className="button button-outline" onClick={() => go?.('/dashboard/payment')}>
            <Radio size={15} aria-hidden="true" /> Pengaturan Midtrans <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}
