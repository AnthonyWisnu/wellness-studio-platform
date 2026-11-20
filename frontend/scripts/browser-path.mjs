import { existsSync } from 'node:fs'

const candidates = [
  process.env.PLAYWRIGHT_BROWSER_PATH,
  process.env.LOCALAPPDATA
    ? `${process.env.LOCALAPPDATA}/Thorium/Application/thorium.exe`
    : undefined,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].filter(Boolean)

export function resolveBrowserPath() {
  const match = candidates.find((candidate) => existsSync(candidate))
  if (!match) {
    throw new Error('Tidak ditemukan browser Chromium/Thorium/Edge/Chrome yang valid.')
  }
  return match
}
