// A signed-out driver's parked timer: kept on this phone only, same shape as the server's check-in so the Parked screen reads both.
// Pure helpers; queries.ts does the localStorage read/write.
import type { CheckIn } from './queries.ts'

/** A new local stay of `minutes` from `now`. id 0 marks it as local. */
export const newGuestStay = (spotId: number, minutes: number, now: Date): CheckIn => ({
  id: 0, spot_id: spotId, started_at: now.toISOString(), ended_at: null,
  expires_at: new Date(now.getTime() + minutes * 60_000).toISOString(),
})

export const extendGuestStay = (s: CheckIn, minutes: number): CheckIn => ({
  ...s, expires_at: new Date(new Date(s.expires_at).getTime() + minutes * 60_000).toISOString(),
})

/** The saved stay if it is well formed and not more than `graceMs` past its end; anything else reads as no stay. */
export function activeGuestStay(raw: string | null, now: Date, graceMs = 0): CheckIn | null {
  try {
    const s = raw ? JSON.parse(raw) as Partial<CheckIn> : null
    const ok = !!s && typeof s.spot_id === 'number' && typeof s.started_at === 'string' && typeof s.expires_at === 'string'
    return ok && !s.ended_at && new Date(s.expires_at!).getTime() + graceMs > now.getTime() ? s as CheckIn : null
  } catch { return null }
}
