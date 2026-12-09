import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAuthLink } from './authLink.ts'

test('parseAuthLink: PKCE code, expired link, unrelated and implicit links', () => {
  assert.deepEqual(parseAuthLink('thesi://?code=0f2c9a'), { code: '0f2c9a' })
  assert.deepEqual(parseAuthLink('thesi://?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'),
    { error: 'Email link is invalid or has expired' })
  assert.deepEqual(parseAuthLink('thesi://#error=access_denied&error_description=Email+link+is+invalid+or+has+expired'),
    { error: 'Email link is invalid or has expired' })
  // Implicit-flow tokens in a link could come from anyone: never accepted.
  assert.equal(parseAuthLink('thesi://#access_token=a.b.c&refresh_token=r1&token_type=bearer'), null)
  assert.equal(parseAuthLink('thesi://spot/12'), null)
  assert.equal(parseAuthLink(null), null)
})
