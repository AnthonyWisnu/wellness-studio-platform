import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react'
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

function formatUpdatedAt(iso?: string): string {
  if (!iso) return 'Belum pernah diperbarui'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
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
  const [showServerKey, setShowServerKey] = useState(false)
  const [showSignatureKey, setShowSignatureKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  if (adminTab !== 'payment') return null

  const isProd = paymentSettings?.environment === 'production'
  const configured = Boolean(paymentSettings?.configured)
  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/v1/webhooks/midtrans`
      : '/api/v1/webhooks/midtrans'

  async function copyWebhook() {
    try {
      await navigator.clipboard.writeText(webhookUrl)
      setCopiedWebhook(true)
      show('URL Webhook berhasil disalin.')
      window.setTimeout(() => setCopiedWebhook(false), 2000)
    } catch {
      show('Salin manual URL Webhook yang ditampilkan.')
    }
  }

  function handleTestConnection() {
    setTesting(true)
    setBusy(true)
    void api<{ tokenReceived: boolean }>('/admin/payment-settings/test', { method: 'POST' })
      .then((value) =>
        show(
          value.tokenReceived
            ? 'Koneksi Midtrans aktif dan siap menerima pembayaran.'
            : 'Midtrans merespons tanpa token Snap. Periksa kembali kredensial.',
        ),
      )
      .catch((error) => show(errorMessage(error)))
      .finally(() => {
        setTesting(false)
        setBusy(false)
      })
  }

  return (
    <div className="admin-gateway-grid">
      <section className="panel admin-gateway-card">
        <div className="admin-gateway-head">
          <div>
            <span className="eyebrow">INTEGRASI PEMBAYARAN</span>
            <h2>Status Midtrans</h2>
          </div>
          <div className="admin-gateway-badges">
            <span className={`tag ${isProd ? 'tag-blue' : 'tag-gold'}`}>
              {isProd ? 'Produksi' : 'Sandbox'}
            </span>
            <span className={`tag ${configured ? 'tag-green' : 'tag-red'}`}>
              {configured ? 'Terhubung' : 'Belum Aktif'}
            </span>
          </div>
        </div>

        <dl className="admin-gateway-specs">
          <div className="admin-gateway-spec-row">
            <dt>Merchant ID</dt>
            <dd className="admin-gateway-code">{paymentSettings?.merchantId || '-'}</dd>
          </div>
          <div className="admin-gateway-spec-row">
            <dt>Client Key</dt>
            <dd className="admin-gateway-code">{paymentSettings?.clientKey || '-'}</dd>
          </div>
          <div className="admin-gateway-spec-row">
            <dt>Server Key</dt>
            <dd>
              <span className={`tag ${paymentSettings?.serverKeyConfigured ? 'tag-green' : 'tag-gold'}`}>
                {paymentSettings?.serverKeyConfigured ? 'Tersimpan & Terenkripsi' : 'Belum Diatur'}
              </span>
            </dd>
          </div>
          <div className="admin-gateway-spec-row">
            <dt>Signature Key</dt>
            <dd>
              <span className="tag tag-blue">
                {paymentSettings?.signatureKeyConfigured ? 'Kunci Khusus' : 'Otomatis (Server Key)'}
              </span>
            </dd>
          </div>
          <div className="admin-gateway-spec-row">
            <dt>Pembaruan Terakhir</dt>
            <dd>{formatUpdatedAt(paymentSettings?.updatedAt)}</dd>
          </div>
        </dl>

        <div className="admin-gateway-webhook">
          <span className="admin-gateway-webhook-label">URL Notifikasi Pembayaran (Webhook)</span>
          <div className="admin-gateway-webhook-row">
            <input
              type="text"
              readOnly
              aria-label="URL Webhook Midtrans"
              value={webhookUrl}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              className="button button-outline admin-gateway-copy-btn"
              onClick={() => void copyWebhook()}
            >
              {copiedWebhook ? <Check size={15} /> : <Copy size={15} />}
              {copiedWebhook ? 'Tersalin' : 'Salin'}
            </button>
          </div>
        </div>

        <div className="admin-gateway-footer">
          <button
            type="button"
            className="button button-outline"
            disabled={!configured || busy}
            onClick={handleTestConnection}
          >
            <RefreshCw size={15} className={testing ? 'spin-icon' : undefined} />
            {testing ? 'Menguji Koneksi...' : 'Uji Koneksi'}
          </button>
        </div>
      </section>

      <form className="panel admin-gateway-card live-form" autoComplete="off" onSubmit={(event) => void saveGateway(event)}>
        <div className="admin-gateway-head">
          <div>
            <span className="eyebrow">KONFIGURASI API</span>
            <h2>Kredensial Midtrans</h2>
          </div>
          <KeyRound size={18} className="admin-gateway-head-icon" aria-hidden="true" />
        </div>

        <p className="admin-gateway-subtitle">
          Kunci rahasia otomatis dienkripsi saat disimpan dan tidak akan ditampilkan kembali.
        </p>

        <label>
          Merchant ID
          <input
            required
            name="midtrans_merchant_id"
            autoComplete="off"
            placeholder="G123456789"
            value={gatewayForm.merchantId}
            onChange={(event) => setGatewayForm({ ...gatewayForm, merchantId: event.target.value })}
          />
        </label>

        <label>
          Client Key
          <input
            required
            name="midtrans_client_key"
            autoComplete="off"
            placeholder={isProd ? 'Mid-client-...' : 'SB-Mid-client-... atau Mid-client-...'}
            value={gatewayForm.clientKey}
            onChange={(event) => setGatewayForm({ ...gatewayForm, clientKey: event.target.value })}
          />
        </label>

        <div className="admin-gateway-secret-field">
          <label htmlFor="midtrans-server-key-input">Server Key</label>
          <div className="admin-gateway-secret-row">
            <input
              id="midtrans-server-key-input"
              required
              name="midtrans_api_server_key"
              type={showServerKey ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={isProd ? 'Mid-server-...' : 'SB-Mid-server-... atau Mid-server-...'}
              value={gatewayForm.serverKey}
              onChange={(event) => setGatewayForm({ ...gatewayForm, serverKey: event.target.value })}
            />
            <button
              type="button"
              className="button button-outline admin-gateway-eye-btn"
              aria-label={showServerKey ? 'Sembunyikan Server Key' : 'Lihat Server Key'}
              onClick={() => setShowServerKey((v) => !v)}
            >
              {showServerKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div className="admin-gateway-secret-field">
          <label htmlFor="midtrans-signature-key-input">Signature Key (Opsional)</label>
          <div className="admin-gateway-secret-row">
            <input
              id="midtrans-signature-key-input"
              name="midtrans_signature_secret_key"
              type={showSignatureKey ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Kosongkan jika mengikuti Server Key"
              value={gatewayForm.signatureKey}
              onChange={(event) => setGatewayForm({ ...gatewayForm, signatureKey: event.target.value })}
            />
            <button
              type="button"
              className="button button-outline admin-gateway-eye-btn"
              aria-label={showSignatureKey ? 'Sembunyikan Signature Key' : 'Lihat Signature Key'}
              onClick={() => setShowSignatureKey((v) => !v)}
            >
              {showSignatureKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div className="admin-gateway-submit-row">
          <button className="button button-create" disabled={busy}>
            <ShieldCheck size={15} /> Simpan Pengaturan
          </button>
        </div>
      </form>
    </div>
  )
}
