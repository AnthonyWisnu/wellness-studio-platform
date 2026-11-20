import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import LiveApp from './app/LiveApp.tsx'
import { ConfirmProvider } from './shared/ConfirmDialog.tsx'
import { ErrorBoundary } from './shared/ErrorBoundary.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ConfirmProvider>
        <LiveApp />
      </ConfirmProvider>
    </ErrorBoundary>
  </StrictMode>,
)
