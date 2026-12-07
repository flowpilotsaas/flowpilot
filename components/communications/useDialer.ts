'use client'

// Re-export everything from DialerContext so imports don't need to change.
export type { DialerState, DialerContact } from './DialerContext'
export { useDialerContext as useDialer } from './DialerContext'

export type UseDialerResult = ReturnType<typeof import('./DialerContext').useDialerContext>

export function fmtElapsed(s: number): string {
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${sec.toString().padStart(2, '0')}`
}
