import { ChangePasswordForm } from '../../shared/components/ChangePasswordForm'

type ChangePasswordProps = {
  onCompleted: () => Promise<void>
  show: (message: string) => void
}

export function ChangePasswordPage({ onCompleted, show }: ChangePasswordProps) {
  return (
    <main className="live-centered">
      <div className="panel" style={{ width: '100%', maxWidth: '480px', padding: '24px' }}>
        <ChangePasswordForm mode="forced" onSuccess={onCompleted} show={show} />
      </div>
    </main>
  )
}
