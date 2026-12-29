import { Hono } from 'hono'
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie'
import { fail } from './http.js'
import { verifyPassword } from './password.js'

export const ROLES = ['mudaresat', 'counselor', 'admin', 'super_admin']
const SESSION_SECONDS = 8 * 60 * 60
const COOKIE_OPTIONS = { httpOnly: true, secure: true, sameSite: 'Strict' }

export const isValidIts = value => Number.isInteger(value) && value >= 10_000_000 && value <= 99_999_999
export const isValidPassword = value => typeof value === 'string' && value.length > 0 && value.length <= 128
const canSignIn = member => member.isActive && ROLES.includes(member.role)
const publicMember = ({ its, name, role }) => ({ its, name, role })

export const requireMember = ({ findMember, sessionSecret }) => async (c, next) => {
  const session = await getSignedCookie(c, sessionSecret, 'session')
  const [its, expiresAt] = session ? session.split(':').map(Number) : []
  const member = expiresAt > Date.now() ? await findMember(its) : null
  if (!member || !canSignIn(member)) return fail(c, 401, 'unauthenticated', 'Please log in again.')

  c.set('member', publicMember(member))
  await next()
}

export function authRoutes(deps) {
  const { findMember, sessionSecret } = deps
  const auth = new Hono()

  auth.post('/login', async c => {
    const { its, password } = (await c.req.json().catch(() => null)) ?? {}
    if (!isValidIts(its) || !isValidPassword(password)) return fail(c, 400, 'invalid_input', 'Enter a valid ITS ID and password.')

    const member = await findMember(its)
    if (!await verifyPassword(password, member?.passwordHash)) {
      return fail(c, 401, 'invalid_credentials', 'Your login details are incorrect.')
    }
    if (!canSignIn(member)) return fail(c, 403, 'account_inactive', 'Your account is inactive. Please contact an administrator.')

    const expiresAt = Date.now() + SESSION_SECONDS * 1000
    await setSignedCookie(c, 'session', `${its}:${expiresAt}`, sessionSecret, { ...COOKIE_OPTIONS, maxAge: SESSION_SECONDS })
    return c.json({ member: publicMember(member) })
  })

  auth.get('/me', requireMember(deps), c => c.json({ member: c.get('member') }))

  auth.post('/logout', c => {
    deleteCookie(c, 'session', COOKIE_OPTIONS)
    return c.body(null, 204)
  })

  return auth
}
