// Email sign-in link (PKCE): Supabase's verify page redirects to thesi://?code=... or, when the link is used up
// or expired, thesi://?error=...&error_description=... (some errors arrive in the #fragment instead).
// The code is useless without the verifier this device stored at signInWithOtp, so an app that hijacks the
// thesi:// scheme can't sign in with it. Implicit #access_token links are deliberately not accepted.
export type AuthLink = { code: string } | { error: string } | null

export function parseAuthLink(url: string | null): AuthLink {
  if (!url) return null
  const [beforeHash, hash = ''] = url.split('#')
  const query = beforeHash.split('?')[1] ?? ''
  const q = new URLSearchParams(query), h = new URLSearchParams(hash)
  const error = q.get('error_description') ?? q.get('error') ?? h.get('error_description') ?? h.get('error')
  if (error) return { error }
  const code = q.get('code')
  return code ? { code } : null
}
