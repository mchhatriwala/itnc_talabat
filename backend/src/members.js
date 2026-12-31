import { Hono } from 'hono'
import { isValidIts, isValidPassword, requireMember } from './auth.js'
import { fail } from './http.js'
import { hashPassword } from './password.js'

const ITS_PARAM = ':its{[1-9][0-9]{7}}'
const ASSIGNABLE = { admin: ['mudaresat', 'counselor'], super_admin: ['mudaresat', 'counselor', 'admin'] }

const publicMember = ({ its, name, role, isActive, phone, email }) => ({ its, name, role, isActive, phone, email })
const inDirectory = (viewer, member) => ({
  counselor: member.role === 'counselor' && member.its !== viewer.its,
  admin: ['mudaresat', 'counselor', 'admin'].includes(member.role),
  super_admin: true,
}[viewer.role])
const canManage = (actor, target) => actor.its !== target.its && (ASSIGNABLE[actor.role] ?? []).includes(target.role)
const readBody = async c => {
  const body = await c.req.json().catch(() => null)
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null
}

const requireStaff = async (c, next) => {
  if (c.get('member').role === 'mudaresat') return fail(c, 403, 'forbidden', 'Only counselors and admins can do this.')
  await next()
}

const requireAdmin = async (c, next) => {
  if (!ASSIGNABLE[c.get('member').role]) return fail(c, 403, 'forbidden', 'Only admins can do this.')
  await next()
}

export function memberRoutes(deps) {
  const routes = new Hono()
  const signedIn = requireMember(deps)

  const lookup = async (c, its) => {
    if (await deps.findMember(its)) return { error: fail(c, 409, 'already_member', 'This ITS ID is already a member.') }
    try {
      const mumin = await deps.fetchMumin(its)
      return mumin ? { mumin } : { error: fail(c, 404, 'not_found', 'ITS ID not found.') }
    } catch (error) {
      if (error.code !== 'its_unavailable') throw error
      return { error: fail(c, 502, 'its_unavailable', 'Could not fetch ITS details. Please try again.') }
    }
  }

  routes.get('/members', signedIn, requireStaff, async c => {
    const members = await deps.listMembers({ search: c.req.query('q')?.trim() })
    return c.json({ members: members.filter(member => inDirectory(c.get('member'), member)).map(publicMember) })
  })

  routes.get(`/members/lookup/${ITS_PARAM}`, signedIn, requireAdmin, async c => {
    const { mumin, error } = await lookup(c, Number(c.req.param('its')))
    return error ?? c.json({ mumin })
  })

  routes.post('/members', signedIn, requireAdmin, async c => {
    const actor = c.get('member')
    const { its, role, password } = (await readBody(c)) ?? {}
    if (['admin', 'super_admin'].includes(role) && !(ASSIGNABLE[actor.role] ?? []).includes(role)) {
      return fail(c, 403, 'forbidden', 'You cannot assign that role.')
    }
    if (!isValidIts(its) || !isValidPassword(password) || !(ASSIGNABLE[actor.role] ?? []).includes(role)) {
      return fail(c, 400, 'invalid_input', 'Check the member details and try again.')
    }

    const { mumin, error } = await lookup(c, its)
    if (error) return error
    if (!await deps.createMember(mumin, { role, passwordHash: await hashPassword(password) })) {
      return fail(c, 409, 'already_member', 'This ITS ID is already a member.')
    }
    return c.json({ member: publicMember(await deps.readMember(its)) }, 201)
  })

  routes.patch(`/members/${ITS_PARAM}`, signedIn, requireAdmin, async c => {
    const actor = c.get('member')
    const its = Number(c.req.param('its'))
    const body = (await readBody(c)) ?? {}
    if (Object.keys(body).length !== 1 || typeof body.isActive !== 'boolean') {
      return fail(c, 400, 'invalid_input', 'Check the member details and try again.')
    }

    const target = await deps.readMember(its)
    if (!target) return fail(c, 404, 'not_found', 'Member not found.')
    if (!canManage(actor, target)) return fail(c, 403, 'forbidden', 'You cannot change that member.')
    await deps.updateMember(its, { isActive: body.isActive })
    return c.json({ member: publicMember(await deps.readMember(its)) })
  })

  return routes
}
