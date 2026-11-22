import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { api, type PaymentSettings } from '../../shared/api'
import { errorMessage } from '../../shared/errors'
import type { AdminTab, GatewayForm } from './admin-types'

type PaymentProps = {
  adminTab: AdminTab
  paymentSettings: PaymentSettings | null
  gatewayForm: GatewayForm
  setGatewayForm: Dispatch<SetStateAction<GatewayForm>>
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
  saveGateway: (event: FormEvent<HTMLFormElement>) => void
  show: (message: string) => void
}

export function AdminPaymentSettings({
  adminTab,
  paymentSettings,
  gatewayForm,
  setGatewayForm,
  busy,
  setBusy,
  saveGateway,
  show,
}: PaymentProps) {
  if (adminTab !== 'payment') return null

  return (
    <div className="live-admin-grid">
      <div className="panel">
        <span className="eyebrow">
          {paymentSettings?.environment === 'production' ? 'MIDTRANS PRODUKSI' : 'MIDTRANS SANDBOX'}
        </span>
        <h2>{paymentSettings?.configured ? 'Terhubung' : 'Belum Dikonfigurasi'}</h2>
        <p>Merchant ID: {paymentSettings?.merchantId ?? '-'}</p>
        <p>Client Key: {paymentSettings?.clientKey ?? '-'}</p>
        <p>
          Server API Key:{' '}
          {paymentSettings?.serverKeyConfigured ? 'Tersimpan terenkripsi di backend' : 'Belum ada'}
        </p>
        <p>
          Signature Secret Key:{' '}
          {paymentSettings?.signatureKeyConfigured
            ? 'Tersimpan terpisah di backend'
            : 'Mengikuti Server API Key bawaan'}
        </p>
        <p className="live-note" style={{ marginBottom: '12px' }}>
          Pastikan nama merchant pada pengaturan dasbor Midtrans selaras dengan nama studio di situs agar tampilan halaman Snap konsisten bagi pelanggan.
        </p>
        <button
          className="button button-outline"
          disabled={!paymentSettings?.configured || busy}
          onClick={() => {
            setBusy(true)
            void api<{ tokenReceived: boolean }>('/admin/payment-settings/test', { method: 'POST' })
              .then((value) =>
                show(value.tokenReceived ? 'Koneksi Midtrans berhasil.' : 'Token belum diterima.'),
              )
              .catch((error) => show(errorMessage(error)))
              .finally(() => setBusy(false))
          }}
        >
          Uji Koneksi
        </button>
      </div>
      <form className="panel live-form" onSubmit={(event) => void saveGateway(event)}>
        <h2>Perbarui Kredensial</h2>
        <p>
          Masukkan kredensial Midtrans sesuai mode lingkungan server aktif (termasuk format Access Key modern seperti <code>SB-Mid-server-...~...</code>). Transmisi ke server produksi wajib melalui HTTPS, dan kunci rahasia disimpan terenkripsi AES-256-GCM di backend tanpa ditampilkan kembali.
        </p>
        <label>
          Merchant ID
          <input
            required
            placeholder="Contoh: G123456789"
            value={gatewayForm.merchantId}
            onChange={(event) => setGatewayForm({ ...gatewayForm, merchantId: event.target.value })}
          />
        </label>
        <label>
          Client Key
          <input
            required
            placeholder="Contoh: Mid-client-..."
            value={gatewayForm.clientKey}
            onChange={(event) => setGatewayForm({ ...gatewayForm, clientKey: event.target.value })}
          />
        </label>
        <label>
          API Key / Server Key
          <input
            required
            type="password"
            autoComplete="off"
            placeholder="Contoh: SB-Mid-server-... atau Mid-server-..."
            value={gatewayForm.serverKey}
            onChange={(event) => setGatewayForm({ ...gatewayForm, serverKey: event.target.value })}
          />
        </label>
        <label>
          Signature Secret Key (opsional)
          <input
            type="password"
            autoComplete="off"
            placeholder="Kosongkan jika sama dengan Server Key bawaan"
            value={gatewayForm.signatureKey}
            onChange={(event) => setGatewayForm({ ...gatewayForm, signatureKey: event.target.value })}
          />
        </label>
        <button className="button button-create" disabled={busy}>
          Simpan di Backend
        </button>
      </form>
    </div>
  )
}
