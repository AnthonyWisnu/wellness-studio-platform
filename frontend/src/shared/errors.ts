export function errorMessage(error: unknown, fallback = 'Permintaan gagal.') {
  return error instanceof Error ? error.message : fallback
}
