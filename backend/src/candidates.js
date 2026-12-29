import { Hono } from 'hono'
import { isValidIts, requireMember } from './auth.js'
import { fail } from './http.js'
import { REVIEW_STATUS, REVIEW_STATUSES } from './reviewStatus.js'

const ITS_PARAM = ':its{[1-9][0-9]{7}}'

const scopeFor = ({ its, role }) => ({
  mudaresat: { registeredByIts: its },
  counselor: { memberIts: its },
}[role] ?? {})

const publicCandidate = (candidate, member) => {
  const { memberIts, memberName, memberRemarks, ...rest } = candidate
  const visible = member.role === 'mudaresat' ? rest : candidate
  return { ...visible, reviewStatus: REVIEW_STATUSES[candidate.reviewStatus] ?? null }
}

const publicFollowups = (followups, member) => followups.map(({ memberIts, ...followup }) => (
  member.role === 'mudaresat' ? followup : { memberIts, ...followup }
))

const CHANGE_FIELDS = {
  member_ITS: 'memberIts', review_status: 'reviewStatus', branch: 'branch', darajah: 'darajah',
  mother_name: 'motherName', qualification: 'qualification', about: 'about', hobbies: 'hobbies',
  spouse_preferences: 'spousePreferences', parents_view: 'parentsView', member_remarks: 'memberRemarks',
}

const publicChanges = changes => Object.fromEntries(Object.entries(changes ?? {}).flatMap(([column, change]) => {
  const field = CHANGE_FIELDS[column]
  if (!field) return []
  const value = item => field === 'reviewStatus' ? REVIEW_STATUSES[item] ?? item : item
  return [[field, { old: value(change.old), new: value(change.new) }]]
}))

const publicActivity = (candidate, updates) => [
  ...updates.map(update => ({ ...update, type: 'updated', changes: publicChanges(update.changes) })),
  { id: `registered-${candidate.its}`, type: 'registered', dateCreated: candidate.dateCreated ?? null, memberIts: candidate.registeredByIts },
]

const TEXT_FIELDS = {
  branch: 20, motherName: 50, qualification: 10_000, about: 10_000, hobbies: 10_000,
  spousePreferences: 10_000, parentsView: 10_000, memberRemarks: 10_000,
}

function parseProfile(body, member) {
  const profile = {}
  for (const [key, value] of Object.entries(body)) {
    if (key === 'darajah') {
      if (value !== null && !(Number.isInteger(value) && value >= 0 && value <= 65_535)) return null
      profile.darajah = value
      continue
    }
    if (!Object.hasOwn(TEXT_FIELDS, key) || (key === 'memberRemarks' && member.role === 'mudaresat')) return null
    if (value !== null && (typeof value !== 'string' || value.trim().length > TEXT_FIELDS[key])) return null
    profile[key] = value?.trim() || null
  }
  return profile
}

const readBody = async c => {
  const body = await c.req.json().catch(() => null)
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null
}

const invalidProfile = c => fail(c, 400, 'invalid_input', 'Check the candidate details and try again.')

const FOLLOWUP_FIELDS = { conversation: 10_000, communication: 20, newChallenge: 10_000, mindset: 10_000 }

function parseFollowup(body) {
  const followup = { preferredIts: body.preferredIts ?? null }
  if (followup.preferredIts !== null && !isValidIts(followup.preferredIts)) return null
  for (const [key, max] of Object.entries(FOLLOWUP_FIELDS)) {
    const value = body[key] ?? null
    if (value !== null && (typeof value !== 'string' || value.trim().length > max)) return null
    followup[key] = value?.trim() || null
  }
  const keys = Object.keys(body)
  if (keys.some(key => key !== 'preferredIts' && !Object.hasOwn(FOLLOWUP_FIELDS, key))) return null
  return Object.values(followup).some(value => value !== null) ? followup : null
}

const alreadyRegistered = c => fail(c, 409, 'already_registered', 'This candidate is already registered.')
const notFound = c => fail(c, 404, 'not_found', 'Candidate not found.')

const requireAdmin = async (c, next) => {
  if (!['admin', 'super_admin'].includes(c.get('member').role)) return fail(c, 403, 'forbidden', 'Only admins can do this.')
  await next()
}

export function candidateRoutes(deps) {
  const routes = new Hono()
  const signedIn = requireMember(deps)

  const lookup = async (c, its) => {
    if (await deps.findCandidate(its, {})) return { error: alreadyRegistered(c) }
    try {
      const mumin = await deps.fetchMumin(its)
      return mumin ? { mumin } : { error: fail(c, 404, 'not_found', 'ITS ID not found.') }
    } catch (error) {
      if (error.code !== 'its_unavailable') throw error
      return { error: fail(c, 502, 'its_unavailable', 'Could not fetch ITS details. Please try again.') }
    }
  }

  routes.get(`/its/${ITS_PARAM}`, signedIn, async c => {
    const { mumin, error } = await lookup(c, Number(c.req.param('its')))
    return error ?? c.json({ mumin })
  })

  routes.get('/candidates', signedIn, async c => {
    const { q, status } = c.req.query()
    const reviewStatus = status ? REVIEW_STATUSES.indexOf(status) : undefined
    if (reviewStatus === -1) return fail(c, 400, 'invalid_input', 'Unknown review status.')

    const member = c.get('member')
    const candidates = await deps.listCandidates({ ...scopeFor(member), search: q?.trim(), reviewStatus })
    return c.json({ candidates: candidates.map(candidate => publicCandidate(candidate, member)) })
  })

  routes.post('/candidates', signedIn, async c => {
    const member = c.get('member')
    const { its, ...fields } = (await readBody(c)) ?? {}
    const profile = isValidIts(its) && parseProfile(fields, member)
    if (!profile) return invalidProfile(c)

    const { mumin, error } = await lookup(c, its)
    if (error) return error
    if (!await deps.createCandidate(mumin, { ...profile, registeredByIts: member.its })) return alreadyRegistered(c)
    return c.json({ candidate: publicCandidate(await deps.findCandidate(its, {}), member) }, 201)
  })

  const candidateWithWork = async (candidate, member) => {
    const visible = {
      ...publicCandidate(candidate, member),
      followups: publicFollowups(await deps.listFollowups(candidate.its), member),
    }
    if (member.role === 'mudaresat') return visible
    return {
      ...visible,
      matchmaking: await deps.listMatchmaking(candidate.its),
      activity: publicActivity(candidate, await deps.listProfileUpdates(candidate.its)),
    }
  }

  const recordReview = async (candidate, member, reviewStatus) => {
    if (candidate.reviewStatus === reviewStatus) return
    await deps.createProfileUpdate({
      candidateIts: candidate.its,
      memberIts: candidate.memberIts ?? null,
      editorIts: member.its,
      changes: { review_status: { old: candidate.reviewStatus, new: reviewStatus } },
    })
  }

  routes.get(`/candidates/${ITS_PARAM}`, signedIn, async c => {
    const member = c.get('member')
    const its = Number(c.req.param('its'))
    const candidate = await deps.findCandidate(its, scopeFor(member))
    if (!candidate) return notFound(c)
    return c.json({ candidate: await candidateWithWork(candidate, member) })
  })

  routes.get('/match-candidates', signedIn, async c => {
    if (c.get('member').role === 'mudaresat') return fail(c, 403, 'forbidden', 'Only counselors and admins can do this.')
    return c.json({ candidates: await deps.listMatchCandidates() })
  })

  routes.post(`/candidates/${ITS_PARAM}/matchmaking`, signedIn, async c => {
    const member = c.get('member')
    const its = Number(c.req.param('its'))
    const from = await deps.findCandidate(its, scopeFor(member))
    if (!from) return notFound(c)
    if (member.role === 'mudaresat') return fail(c, 403, 'forbidden', 'Only counselors and admins can do this.')

    const body = (await readBody(c)) ?? {}
    const status = typeof body.status === 'string' ? body.status.trim() : ''
    const toIts = body.toIts
    if (Object.keys(body).some(key => key !== 'toIts' && key !== 'status') || !isValidIts(toIts) || toIts === its || !status || status.length > 20) {
      return fail(c, 400, 'invalid_input', 'Check the matchmaking details and try again.')
    }
    const to = await deps.findCandidate(toIts, {})
    if (!to) return fail(c, 400, 'invalid_input', 'Check the matchmaking details and try again.')

    return c.json({
      matchmaking: await deps.createMatchmaking({
        fromCandidateIts: its, fromMemberIts: member.its, toCandidateIts: toIts, toMemberIts: to.memberIts ?? null, status,
      }),
    }, 201)
  })

  routes.post(`/candidates/${ITS_PARAM}/followups`, signedIn, async c => {
    const member = c.get('member')
    const its = Number(c.req.param('its'))
    if (!await deps.findCandidate(its, scopeFor(member))) return notFound(c)
    const followup = parseFollowup((await readBody(c)) ?? {})
    if (!followup) return fail(c, 400, 'invalid_input', 'Check the follow-up details and try again.')
    const saved = await deps.createFollowup({ ...followup, candidateIts: its, memberIts: member.its })
    return c.json({ followup: publicFollowups([saved], member)[0] }, 201)
  })

  routes.patch(`/candidates/${ITS_PARAM}`, signedIn, async c => {
    const member = c.get('member')
    const its = Number(c.req.param('its'))
    const profile = parseProfile((await readBody(c)) ?? {}, member)
    if (!profile || !Object.keys(profile).length) return invalidProfile(c)
    const scope = scopeFor(member)
    const current = await deps.findCandidate(its, scope)
    if (!current) return notFound(c)
    const previousStatus = current.reviewStatus
    if (member.role === 'mudaresat' || current.reviewStatus === REVIEW_STATUS.returned) profile.reviewStatus = REVIEW_STATUS.pending

    if (!await deps.updateCandidate(its, scope, profile, member.its)) return notFound(c)
    if (profile.reviewStatus !== undefined) await recordReview({ ...current, reviewStatus: previousStatus }, member, profile.reviewStatus)
    return c.json({ candidate: await candidateWithWork(await deps.findCandidate(its, scope), member) })
  })

  const decide = async (c, changes) => {
    const member = c.get('member')
    const its = Number(c.req.param('its'))
    const current = await deps.findCandidate(its, {})
    const previousStatus = current?.reviewStatus
    const updated = await deps.updateCandidate(its, { reviewStatus: REVIEW_STATUS.pending }, changes, member.its)
    const candidate = await deps.findCandidate(its, {})
    if (!candidate) return notFound(c)
    if (!updated) return fail(c, 409, 'not_pending', 'This candidate is not waiting for review.')
    if (current) await recordReview({ ...current, reviewStatus: previousStatus }, member, changes.reviewStatus)
    return c.json({ candidate: await candidateWithWork(candidate, member) })
  }

  routes.post(`/candidates/${ITS_PARAM}/approve`, signedIn, requireAdmin, async c => {
    const { counselorIts } = (await readBody(c)) ?? {}
    const counselor = isValidIts(counselorIts) && await deps.findMember(counselorIts)
    if (counselor?.role !== 'counselor' || !counselor.isActive) {
      return fail(c, 400, 'invalid_input', 'Choose an active counselor.')
    }
    return decide(c, { reviewStatus: REVIEW_STATUS.approved, memberIts: counselorIts })
  })

  routes.post(`/candidates/${ITS_PARAM}/return`, signedIn, requireAdmin, c => decide(c, { reviewStatus: REVIEW_STATUS.returned }))

  routes.get('/counselors', signedIn, requireAdmin, async c => c.json({ counselors: await deps.listCounselors() }))

  return routes
}
