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
          Server Key: {paymentSettings?.serverKeyConfigured ? 'Tersimpan aman di backend' : 'Belum ada'}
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
          Masukkan kredensial Midtrans sesuai mode lingkungan server aktif. Server Key dikirim terenkripsi ke
          backend dan tidak ditampilkan kembali.
        </p>
        <label>
          Merchant ID
          <input
            required
            value={gatewayForm.merchantId}
            onChange={(event) => setGatewayForm({ ...gatewayForm, merchantId: event.target.value })}
          />
        </label>
        <label>
          Client Key
          <input
            required
            value={gatewayForm.clientKey}
            onChange={(event) => setGatewayForm({ ...gatewayForm, clientKey: event.target.value })}
          />
        </label>
        <label>
          Server Key
          <input
            required
            type="password"
            autoComplete="off"
            value={gatewayForm.serverKey}
            onChange={(event) => setGatewayForm({ ...gatewayForm, serverKey: event.target.value })}
          />
        </label>
        <button className="button button-create" disabled={busy}>
          Simpan di Backend
        </button>
      </form>
    </div>
  )
}
