import { useState } from 'react'
import { Download, FileSpreadsheet, Layers } from 'lucide-react'
import { AdminDialog } from '../AdminDialog'
import type { ExportDataset, ExportFormat, Tab } from '../finance-types'

type Props = {
  open: boolean
  activeTab: Tab
  canReports: boolean
  canPayouts: boolean
  activeFilterSummary: string
  exporting: boolean
  onClose: () => void
  onExport: (dataset: ExportDataset, format: ExportFormat, useActiveFilters: boolean) => Promise<boolean>
}

type DatasetOption = {
  id: Exclude<ExportDataset, 'workbook'>
  title: string
  description: string
  columns: string
  allowed: boolean
}

export function FinanceExportDialog({
  open,
  activeTab,
  canReports,
  canPayouts,
  activeFilterSummary,
  exporting,
  onClose,
  onExport,
}: Props) {
  const [format, setFormat] = useState<ExportFormat>('xlsx')
  const [useActiveFilters, setUseActiveFilters] = useState(true)

  const rawOptions: DatasetOption[] = [
    {
      id: 'payments',
      title: 'Laporan Pembayaran Midtrans',
      description: 'Riwayat transaksi kelas, paket membership, dan event berbayar beserta status sengketa.',
      columns: 'Kolom: Order ID, Waktu Transaksi, Kategori, Item/Kelas, Pelanggan, Email, Nominal Kotor (IDR), Status Pembayaran, Status Midtrans, Perlu Tinjauan, Catatan.',
      allowed: canReports,
    },
    {
      id: 'bookings',
      title: 'Laporan Booking Kelas',
      description: 'Daftar reservasi matras beserta sumber bayar (jatah member/satuan), saldo tertahan, dan pembatalan.',
      columns: 'Kolom: ID Booking, Tanggal & Jam Kelas, Nama Kelas, Pelanggan, Sumber Bayar, Status, Harga Kelas, Saldo Ditahan, Tagihan Gateway, Order ID, Asal Pembatalan.',
      allowed: canReports,
    },
    {
      id: 'wallets',
      title: 'Laporan Saldo & Kredit Pelanggan',
      description: 'Saldo kredit terkini milik seluruh pelanggan (mutasi rinci dapat diekspor di Buku Saldo masing-masing akun).',
      columns: 'Kolom: ID Pelanggan, Nama Pelanggan, Email, Saldo Kredit Aktif (IDR), Waktu Pembaruan Terakhir.',
      allowed: canReports,
    },
    {
      id: 'withdrawals',
      title: 'Laporan Penarikan Dana (Payout)',
      description: 'Antrean, pencairan selesai, dan penolakan transfer ke rekening bank / e-wallet member.',
      columns: 'Kolom: ID Penarikan, Waktu Pengajuan, Pelanggan, Tujuan Bank/E-Wallet, Nomor Rekening (Tersamar), Atas Nama, Nominal (IDR), Status, No. Ref, Alasan Penolakan.',
      allowed: canPayouts || canReports,
    },
  ]
  const options = rawOptions.filter((item) => item.allowed)

  async function triggerExport(dataset: ExportDataset, forcedFormat?: ExportFormat) {
    const ok = await onExport(dataset, forcedFormat ?? format, useActiveFilters)
    if (ok) onClose()
  }

  return (
    <AdminDialog
      open={open}
      wide
      title="Pusat Ekspor Laporan Keuangan"
      description="Unduh data transaksi studio dalam format Microsoft Excel (.xlsx) siap olah atau CSV UTF-8. Batas maksimal 5.000 baris per sheet."
      onClose={onClose}
    >
      <div className="finance-export-controls">
        <div className="finance-export-setting">
          <span className="finance-export-label">Format File</span>
          <div className="finance-export-pills" role="radiogroup" aria-label="Pilih format ekspor">
            <button
              type="button"
              className={`finance-export-pill${format === 'xlsx' ? ' is-selected' : ''}`}
              onClick={() => setFormat('xlsx')}
            >
              Excel (.xlsx) · Direkomendasikan
            </button>
            <button
              type="button"
              className={`finance-export-pill${format === 'csv' ? ' is-selected' : ''}`}
              onClick={() => setFormat('csv')}
            >
              CSV UTF-8 (.csv)
            </button>
          </div>
        </div>

        <div className="finance-export-setting">
          <span className="finance-export-label">Cakupan Data</span>
          <div className="finance-export-pills" role="radiogroup" aria-label="Pilih cakupan data ekspor">
            <button
              type="button"
              className={`finance-export-pill${useActiveFilters ? ' is-selected' : ''}`}
              onClick={() => setUseActiveFilters(true)}
            >
              Sesuai Filter Aktif
            </button>
            <button
              type="button"
              className={`finance-export-pill${!useActiveFilters ? ' is-selected' : ''}`}
              onClick={() => setUseActiveFilters(false)}
            >
              Semua Data (Tanpa Filter)
            </button>
          </div>
          <small className="finance-export-filter-note">
            {useActiveFilters ? activeFilterSummary : 'Mengekspor seluruh riwayat tanpa pembatasan filter tab.'}
          </small>
        </div>
      </div>

      <div className="finance-export-featured">
        <div>
          <span className="eyebrow">
            <Layers size={13} aria-hidden="true" /> PAKET LENGKAP EXCEL MULTI-SHEET
          </span>
          <h4>Semua Laporan Keuangan dalam 1 File Excel (.xlsx)</h4>
          <p>
            Berisi sheet <strong>Ringkasan</strong> ditambah seluruh modul yang Anda miliki izinnya ({options.map((o) => o.id === 'payments' ? 'Pembayaran' : o.id === 'bookings' ? 'Booking' : o.id === 'wallets' ? 'Saldo' : 'Penarikan').join(', ')}). Menggunakan filter rentang tanggal bila aktif.
          </p>
        </div>
        <button
          type="button"
          className="button button-primary"
          disabled={exporting}
          onClick={() => void triggerExport('workbook', 'xlsx')}
        >
          <FileSpreadsheet size={16} aria-hidden="true" />
          {exporting ? 'Menyiapkan Excel...' : 'Unduh Paket Lengkap (.xlsx)'}
        </button>
      </div>

      <div className="finance-export-grid">
        {options.map((opt) => {
          const isCurrent = opt.id === activeTab
          return (
            <div key={opt.id} className={`finance-export-card${isCurrent ? ' is-active-tab' : ''}`}>
              <div className="finance-export-card-head">
                <strong>{opt.title}</strong>
                {isCurrent && <span className="tag tag-blue">Tab Aktif</span>}
              </div>
              <p>{opt.description}</p>
              <small>{opt.columns}</small>
              <button
                type="button"
                className={`button ${isCurrent ? 'button-primary' : 'button-outline'}`}
                disabled={exporting}
                onClick={() => void triggerExport(opt.id)}
              >
                <Download size={15} aria-hidden="true" />
                {exporting ? 'Menyiapkan...' : `Unduh ${format === 'xlsx' ? 'Excel (.xlsx)' : 'CSV (.csv)'}`}
              </button>
            </div>
          )
        })}
      </div>
    </AdminDialog>
  )
}
