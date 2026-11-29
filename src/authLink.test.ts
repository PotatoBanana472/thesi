import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAuthLink } from './authLink.ts'

test('parseAuthLink: tokens, expired link, unrelated links', () => {
  assert.deepEqual(parseAuthLink('ticked://#access_token=a.b.c&expires_in=3600&refresh_token=r1&token_type=bearer&type=signup'),
    { access_token: 'a.b.c', refresh_token: 'r1' })
  assert.deepEqual(parseAuthLink('ticked://#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'),
    { error: 'Email link is invalid or has expired' })
  assert.equal(parseAuthLink('ticked://spot/12'), null)
  assert.equal(parseAuthLink(null), null)
})
