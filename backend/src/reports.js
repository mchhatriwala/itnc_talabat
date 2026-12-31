import { Hono } from 'hono'
import { isValidIts, requireMember } from './auth.js'
import { fail } from './http.js'
import { isMatchStatus } from './matchStatus.js'
import { REVIEW_STATUS } from './reviewStatus.js'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const validDate = value => DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value

function parseFilter(query) {
  const filter = {}
  if (query.from) {
    if (!validDate(query.from)) return null
    filter.from = query.from
  }
  if (query.to) {
    if (!validDate(query.to)) return null
    filter.to = query.to
  }
  if (query.gender !== undefined && query.gender !== '') {
    if (query.gender !== '0' && query.gender !== '1') return null
    filter.gender = Number(query.gender)
  }
  if (query.reviewStatus) {
    if (!(query.reviewStatus in REVIEW_STATUS)) return null
    filter.reviewStatus = REVIEW_STATUS[query.reviewStatus]
  }
  if (query.matchStatus) {
    if (query.matchStatus === 'None') filter.matchStatus = 'None'
    else {
      const matchStatus = Number(query.matchStatus)
      if (!isMatchStatus(matchStatus)) return null
      filter.matchStatus = matchStatus
    }
  }
  if (query.watan) {
    const watan = query.watan.trim()
    if (!watan || watan.length > 50) return null
    filter.watan = watan
  }
  if (query.memberIts) {
    const memberIts = Number(query.memberIts)
    if (!isValidIts(memberIts)) return null
    filter.memberIts = memberIts
  }
  return filter
}

export function reportRoutes(deps) {
  const routes = new Hono()
  routes.get('/reports', requireMember(deps), async c => {
    if (!['admin', 'super_admin'].includes(c.get('member').role)) return fail(c, 403, 'forbidden', 'Only admins can do this.')
    const filter = parseFilter(c.req.query())
    if (!filter) return fail(c, 400, 'invalid_input', 'Check the report filters and try again.')
    return c.json({ report: await deps.readReport(filter) })
  })
  return routes
}
