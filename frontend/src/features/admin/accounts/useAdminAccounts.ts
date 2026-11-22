import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api, type AdminAccount } from '../../../shared/api'
import { useConfirm } from '../../../shared/confirm-context'
import { errorMessage } from '../../../shared/errors'

function randomPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%'
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')
}

export type StaffDraft = {
  fullName: string
  email: string
  role: 'coach' | 'admin' | 'superadmin'
  permissions: string[]
}

const INITIAL_STAFF_DRAFT: StaffDraft = {
  fullName: '',
  email: '',
  role: 'coach',
  permissions: [],
}

export function useAdminAccounts(show: (message: string) => void) {
  const confirm = useConfirm()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [permission, setPermission] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<AdminAccount[]>([])
  const [staff, setStaff] = useState<StaffDraft>(INITIAL_STAFF_DRAFT)
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null)
  const [verificationNote, setVerificationNote] = useState('')
  const [credential, setCredential] = useState<{ email: string; password: string } | null>(null)
  const [permissionsTarget, setPermissionsTarget] = useState<AdminAccount | null>(null)
  const [editTarget, setEditTarget] = useState<AdminAccount | null>(null)
  const [editProfile, setEditProfile] = useState<{ fullName: string; email: string }>({ fullName: '', email: '' })
  const [staffOpen, setStaffOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    async () =>
      setRows(
        await api<AdminAccount[]>(
          `/admin/accounts?limit=20&page=${page}&q=${encodeURIComponent(query)}${role ? `&role=${role}` : ''}${permission ? `&permission=${encodeURIComponent(permission)}` : ''}`,
        ),
      ),
    [page, query, role, permission],
  )

  useEffect(() => {
    void load().catch((error) => show(errorMessage(error)))
  }, [load, show])

  async function createStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setCredential(null)
    const password = randomPassword()
    try {
      await api('/admin/staff', {
        method: 'POST',
        body: {
          fullName: staff.fullName.trim(),
          email: staff.email.trim(),
          role: staff.role,
          permissions: staff.role === 'admin' ? staff.permissions : undefined,
          password,
        },
      })
      setCredential({ email: staff.email.trim(), password })
      setStaffOpen(false)
      setStaff(INITIAL_STAFF_DRAFT)
      setPage(1)
      await load()
      show('Akun staf dibuat. Sampaikan kata sandi sementara secara langsung.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!resetTarget) return
    setBusy(true)
    setCredential(null)
    try {
      const result = await api<{ temporaryPassword: string }>(
        `/admin/accounts/${resetTarget.id}/reset-password`,
        { method: 'POST', body: { verificationNote: verificationNote.trim() } },
      )
      setCredential({ email: resetTarget.email, password: result.temporaryPassword })
      setResetTarget(null)
      setVerificationNote('')
      await load()
      show('Kata sandi direset dan sesi lama dicabut.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function toggleAccountStatus(row: AdminAccount) {
    const isDisabled = Boolean(row.disabledAt)
    const ok = await confirm({
      title: isDisabled ? `Aktifkan kembali ${row.fullName}?` : `Nonaktifkan akun ${row.fullName}?`,
      description: isDisabled
        ? `Akun ${row.email} akan diizinkan masuk kembali ke sistem studio.`
        : `Akun ${row.email} akan langsung dicabut semua sesi aktifnya dan tidak dapat masuk atau ditugaskan ke kelas baru.`,
      confirmLabel: isDisabled ? 'Aktifkan akun' : 'Nonaktifkan akun',
      tone: isDisabled ? 'primary' : 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      await api(`/admin/accounts/${row.id}/status`, {
        method: 'PATCH',
        body: {
          disabled: !isDisabled,
          reason: isDisabled
            ? 'Diaktifkan kembali oleh pemilik studio melalui panel akun'
            : 'Dinonaktifkan oleh pemilik studio melalui panel akun',
        },
      })
      await load()
      show(
        isDisabled
          ? `Akun ${row.fullName} berhasil diaktifkan kembali.`
          : `Akun ${row.fullName} dinonaktifkan dan seluruh sesinya dicabut.`,
      )
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  function openEditProfile(row: AdminAccount) {
    setEditTarget(row)
    setEditProfile({ fullName: row.fullName, email: row.email })
  }

  async function saveAccountProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editTarget) return
    setBusy(true)
    try {
      await api(`/admin/accounts/${editTarget.id}`, {
        method: 'PATCH',
        body: { fullName: editProfile.fullName.trim(), email: editProfile.email.trim() },
      })
      setEditTarget(null)
      await load()
      show('Profil akun berhasil diperbarui.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(1)
    setQuery(search.trim())
  }

  return {
    search,
    setSearch,
    role,
    setRole,
    permission,
    setPermission,
    page,
    setPage,
    rows,
    staff,
    setStaff,
    resetTarget,
    setResetTarget,
    verificationNote,
    setVerificationNote,
    credential,
    setCredential,
    permissionsTarget,
    setPermissionsTarget,
    editTarget,
    setEditTarget,
    editProfile,
    setEditProfile,
    openEditProfile,
    saveAccountProfile,
    staffOpen,
    setStaffOpen,
    busy,
    load,
    createStaff,
    resetPassword,
    toggleAccountStatus,
    submitSearch,
  }
}
