// Email sign-in link: Supabase's verify page redirects to ticked://#access_token=...&refresh_token=...
// (implicit flow) or ticked://#error=...&error_description=... when the link is used up or expired.

export type AuthLink = { access_token: string; refresh_token: string } | { error: string } | null

export function parseAuthLink(url: string | null): AuthLink {
  const hash = url?.split('#')[1]
  if (!hash) return null
  const p = new URLSearchParams(hash)
  const access_token = p.get('access_token'), refresh_token = p.get('refresh_token')
  if (access_token && refresh_token) return { access_token, refresh_token }
  const error = p.get('error_description') ?? p.get('error')
  return error ? { error } : null
}
