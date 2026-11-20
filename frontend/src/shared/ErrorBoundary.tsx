import { Component, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <main className="shell wellness-public-state" role="alert">
        <span className="eyebrow">GANGGUAN HALAMAN</span>
        <h1>Terjadi kendala saat menampilkan halaman</h1>
        <p>
          Silakan muat ulang halaman ini atau kembali ke beranda. Jika kendala terus terjadi,
          hubungi pengelola studio.
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '16px' }}>
          <button
            type="button"
            className="button button-primary"
            onClick={() => window.location.reload()}
          >
            Muat ulang halaman
          </button>
          <button
            type="button"
            className="button button-outline"
            onClick={() => {
              window.location.href = '/'
            }}
          >
            Kembali ke beranda
          </button>
        </div>
      </main>
    )
  }
}
