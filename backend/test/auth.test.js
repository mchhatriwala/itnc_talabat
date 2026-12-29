import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'
import { hashPassword } from '../src/password.js'

const passwordHash = 'pbkdf2$100000$MDEyMzQ1Njc4OWFiY2RlZg==$WYEVV1ul0qBt7iGnOFpq5RmH0aOFvmOKTlUAgn9mWYM='
const counselor = { its: 30471001, name: 'Sana Ali', role: 'counselor', isActive: true, passwordHash }

const appWith = (...members) => createApp({
  findMember: async its => members.find(member => member.its === its) ?? null,
  sessionSecret: 'test-secret',
})

const login = (app, body, contentType = 'application/json') => app.request('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': contentType },
  body: typeof body === 'string' ? body : JSON.stringify(body),
})

test('member logs in and receives a session cookie', async () => {
  const response = await login(appWith(counselor), { its: 30471001, password: 'correct horse' })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { member: { its: 30471001, name: 'Sana Ali', role: 'counselor' } })
  const cookie = response.headers.get('set-cookie')
  for (const part of [/^session=/, /HttpOnly/, /Secure/, /SameSite=Strict/, /Max-Age=28800/]) assert.match(cookie, part)
})

const assertRejected = async (response, status, code) => {
  assert.equal(response.status, status)
  assert.equal((await response.json()).error.code, code)
  assert.equal(response.headers.get('set-cookie'), null)
}

test('wrong password and unknown ITS ID are rejected alike', async () => {
  const app = appWith(counselor)
  await assertRejected(await login(app, { its: 30471001, password: 'wrong' }), 401, 'invalid_credentials')
  await assertRejected(await login(app, { its: 99999999, password: 'correct horse' }), 401, 'invalid_credentials')
})

test('inactive members and unknown roles cannot log in', async () => {
  for (const change of [{ isActive: false }, { role: 'guest' }]) {
    const app = appWith({ ...counselor, ...change })
    await assertRejected(await login(app, { its: 30471001, password: 'correct horse' }), 403, 'account_inactive')
    await assertRejected(await login(app, { its: 30471001, password: 'wrong' }), 401, 'invalid_credentials')
  }
})

test('malformed login requests are rejected', async () => {
  const app = appWith(counselor)
  const bodies = [
    '{', 'null', {},
    { its: '30471001', password: 'correct horse' },
    { its: 9999999, password: 'correct horse' },
    { its: 100000000, password: 'correct horse' },
    { its: 30471001, password: '' },
    { its: 30471001, password: 'x'.repeat(129) },
  ]
  for (const body of bodies) await assertRejected(await login(app, body), 400, 'invalid_input')
  await assertRejected(await login(app, { its: 30471001, password: 'correct horse' }, 'text/plain'), 400, 'invalid_input')
})

test('a newly hashed password works for login', async () => {
  const app = appWith({ ...counselor, passwordHash: await hashPassword('fresh password') })
  assert.equal((await login(app, { its: 30471001, password: 'fresh password' })).status, 200)
})

test('unknown routes and server failures use the error format', async t => {
  t.mock.method(console, 'error', () => {})
  const app = createApp({ findMember: async () => { throw new Error('db down') }, sessionSecret: 'test-secret' })
  await assertRejected(await app.request('/api/missing'), 404, 'not_found')
  await assertRejected(await login(app, { its: 30471001, password: 'correct horse' }), 500, 'server_error')
})

const cookieOf = response => response.headers.get('set-cookie').split(';')[0]
const signIn = async app => cookieOf(await login(app, { its: 30471001, password: 'correct horse' }))
const me = (app, cookie = '') => app.request('/api/auth/me', { headers: { Cookie: cookie } })

test('a session returns the signed-in member', async () => {
  const app = appWith(counselor)
  const response = await me(app, await signIn(app))

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { member: { its: 30471001, name: 'Sana Ali', role: 'counselor' } })
})

test('missing, tampered, and expired sessions are rejected', async t => {
  const app = appWith(counselor, { ...counselor, its: 30471002 })
  const cookie = await signIn(app)

  await assertRejected(await me(app), 401, 'unauthenticated')
  await assertRejected(await me(app, cookie.replace('30471001', '30471002')), 401, 'unauthenticated')

  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 8 * 60 * 60 * 1000 })
  await assertRejected(await me(app, cookie), 401, 'unauthenticated')
})

test('a session reflects later changes to the member', async () => {
  const member = { ...counselor }
  const app = appWith(member)
  const cookie = await signIn(app)

  member.role = 'admin'
  assert.equal((await (await me(app, cookie)).json()).member.role, 'admin')

  member.role = 'guest'
  await assertRejected(await me(app, cookie), 401, 'unauthenticated')

  Object.assign(member, { role: 'admin', isActive: false })
  await assertRejected(await me(app, cookie), 401, 'unauthenticated')

  await assertRejected(await me(appWith(), cookie), 401, 'unauthenticated')
})

const logout = (app, cookie, contentType = 'application/json') => app.request('/api/auth/logout', {
  method: 'POST',
  headers: { Cookie: cookie, 'Content-Type': contentType },
})

test('logout clears the session cookie', async () => {
  const app = appWith(counselor)
  const response = await logout(app, await signIn(app))

  assert.equal(response.status, 204)
  assert.match(response.headers.get('set-cookie'), /^session=;.*Max-Age=0/)
  await assertRejected(await me(app, cookieOf(response)), 401, 'unauthenticated')
})

test('logout rejects non-JSON requests', async () => {
  await assertRejected(await logout(appWith(counselor), '', 'text/plain'), 400, 'invalid_input')
})
