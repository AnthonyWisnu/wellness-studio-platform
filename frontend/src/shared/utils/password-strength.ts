export type PasswordStrength = {
  score: 0 | 1 | 2 | 3 | 4
  label: string
  tone: 'empty' | 'weak' | 'fair' | 'good' | 'strong'
  checks: {
    length: boolean
    notBlank: boolean
    hasLetters: boolean
    hasNumber: boolean
    hasUpperAndLower: boolean
    hasSymbol: boolean
  }
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const length = password.length >= 12 && password.length <= 128
  const notBlank = password.trim().length > 0
  const hasLower = /[a-z]/.test(password)
  const hasUpper = /[A-Z]/.test(password)
  const hasLetters = hasLower || hasUpper
  const hasUpperAndLower = hasLower && hasUpper
  const hasNumber = /\d/.test(password)
  const hasSymbol = /[^A-Za-z0-9\s]/.test(password)

  if (!password) {
    return {
      score: 0,
      label: 'Belum diisi',
      tone: 'empty',
      checks: { length, notBlank, hasLetters, hasNumber, hasUpperAndLower, hasSymbol },
    }
  }

  let raw = 0
  if (length && notBlank) raw += 2
  else if (password.length >= 8 && notBlank) raw += 1
  if (hasUpperAndLower) raw += 1
  if (hasNumber) raw += 1
  if (hasSymbol || password.length >= 16) raw += 1

  if (!length || !notBlank) {
    return {
      score: 1,
      label: 'Belum memenuhi minimal 12 karakter',
      tone: 'weak',
      checks: { length, notBlank, hasLetters, hasNumber, hasUpperAndLower, hasSymbol },
    }
  }
  if (raw <= 2) {
    return {
      score: 2,
      label: 'Cukup (tambahkan angka atau huruf besar)',
      tone: 'fair',
      checks: { length, notBlank, hasLetters, hasNumber, hasUpperAndLower, hasSymbol },
    }
  }
  if (raw <= 3) {
    return {
      score: 3,
      label: 'Kuat',
      tone: 'good',
      checks: { length, notBlank, hasLetters, hasNumber, hasUpperAndLower, hasSymbol },
    }
  }
  return {
    score: 4,
    label: 'Sangat kuat',
    tone: 'strong',
    checks: { length, notBlank, hasLetters, hasNumber, hasUpperAndLower, hasSymbol },
  }
}
