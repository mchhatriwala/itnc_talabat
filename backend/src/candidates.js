import { Hono } from 'hono'
import { isValidIts, requireMember } from './auth.js'
import { fail } from './http.js'
import { isMatchStatus } from './matchStatus.js'
import { REVIEW_STATUS, REVIEW_STATUSES } from './reviewStatus.js'

const ITS_PARAM = ':its{[1-9][0-9]{7}}'
const OTHER_ITS_PARAM = ':otherIts{[1-9][0-9]{7}}'

const scopeFor = ({ its, role }) => ({
  mudaresat: { registeredByIts: its },
  counselor: { memberIts: its },
}[role] ?? {})

const publicCandidate = (candidate, member) => {
  const { memberIts, memberName, mmStatus, ...rest } = candidate
  const visible = member.role === 'mudaresat' ? rest : candidate
  return { ...visible, reviewStatus: REVIEW_STATUSES[candidate.reviewStatus] ?? null }
}

const publicFollowups = (followups, member) => followups.map(({ memberIts, ...followup }) => (
  member.role === 'mudaresat' ? followup : { memberIts, ...followup }
))

const CHANGE_FIELDS = {
  member_ITS: 'memberIts', review_status: 'reviewStatus', reg_status: 'reviewStatus', mm_status: 'mmStatus',
  branch: 'branch', darajah: 'darajah', mother_name: 'motherName', qualification: 'qualification', about: 'about',
  hobbies: 'hobbies', spouse_preferences: 'spousePreferences', parents_view: 'parentsView',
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
  spousePreferences: 10_000, parentsView: 10_000,
}

function parseProfile(body) {
  const profile = {}
  for (const [key, value] of Object.entries(body)) {
    if (key === 'darajah') {
      if (value !== null && !(Number.isInteger(value) && value >= 0 && value <= 65_535)) return null
      profile.darajah = value
      continue
    }
    if (!Object.hasOwn(TEXT_FIELDS, key)) return null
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

const canMatch = role => ['counselor', 'admin', 'super_admin'].includes(role)
const matchConflict = (c, code, message) => fail(c, 409, code, message)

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
    const profile = isValidIts(its) && parseProfile(fields)
    if (!profile) return invalidProfile(c)

    const { mumin, error } = await lookup(c, its)
    if (error) return error
    if (!await deps.createCandidate(mumin, { ...profile, registeredByIts: member.its })) return alreadyRegistered(c)
    return c.json({ candidate: publicCandidate(await deps.findCandidate(its, {}), member) }, 201)
  })

  const candidateWithWork = async (candidate, member) => {
    const canSeeContact = member.role !== 'counselor' || candidate.memberIts === member.its
    const profile = publicCandidate(candidate, member)
    if (!canSeeContact) {
      const safeProfile = { ...profile }
      for (const field of ['phone', 'email', 'whatsapp', 'address', 'memberIts', 'memberName', 'mmStatus']) delete safeProfile[field]
      return { ...safeProfile, contactVisible: false }
    }
    const visible = {
      ...profile,
      contactVisible: true,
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
    let candidate = await deps.findCandidate(its, scopeFor(member))
    if (!candidate && member.role === 'counselor') {
      const other = await deps.findCandidate(its, {})
      if (other?.memberIts != null) candidate = other
    }
    if (!candidate) return notFound(c)
    return c.json({ candidate: await candidateWithWork(candidate, member) })
  })

  routes.get('/match-candidates', signedIn, async c => {
    if (!canMatch(c.get('member').role)) return fail(c, 403, 'forbidden', 'Only counselors and admins can do this.')
    return c.json({ candidates: await deps.listMatchCandidates() })
  })

  routes.get('/match-search', signedIn, async c => {
    const member = c.get('member')
    if (!canMatch(member.role)) return fail(c, 403, 'forbidden', 'Only counselors and admins can search candidates.')
    const query = c.req.query()
    const allowed = new Set(['its', 'name', 'jamaat', 'branch', 'ageMin', 'ageMax', 'darajahMin', 'darajahMax'])
    if (Object.keys(query).some(key => !allowed.has(key))) return fail(c, 400, 'invalid_input', 'Check the search filters and try again.')
    const integer = value => value === undefined || value === '' ? undefined : /^\d+$/.test(value) ? Number(value) : null
    const its = query.its === undefined || query.its === '' ? undefined : /^[1-9][0-9]{7}$/.test(query.its) ? Number(query.its) : null
    const ageMin = integer(query.ageMin)
    const ageMax = integer(query.ageMax)
    const darajahMin = integer(query.darajahMin)
    const darajahMax = integer(query.darajahMax)
    if (its === null || ageMin === null || ageMax === null || darajahMin === null || darajahMax === null
      || (ageMin !== undefined && (ageMin < 1 || ageMin > 120))
      || (ageMax !== undefined && (ageMax < 1 || ageMax > 120))
      || (ageMin !== undefined && ageMax !== undefined && ageMin > ageMax)
      || (darajahMin !== undefined && darajahMin > 65_535) || (darajahMax !== undefined && darajahMax > 65_535)
      || (darajahMin !== undefined && darajahMax !== undefined && darajahMin > darajahMax)
      || ['name', 'jamaat'].some(key => (query[key]?.length ?? 0) > 100)
      || (query.branch?.length ?? 0) > 20) {
      return fail(c, 400, 'invalid_input', 'Check the search filters and try again.')
    }
    const candidates = await deps.searchMatchCandidates({
      its, name: query.name?.trim() || undefined, jamaat: query.jamaat?.trim() || undefined,
      branch: query.branch?.trim() || undefined, ageMin, ageMax, darajahMin, darajahMax,
      excludeMemberIts: member.role === 'counselor' ? member.its : undefined,
    })
    return c.json({ candidates: candidates.map(candidate => publicCandidate(candidate, member)) })
  })

  const latestPair = async (fromIts, toIts) => (await deps.listMatchmaking(fromIts)).find(item =>
    (item.fromCandidateIts === fromIts && item.toCandidateIts === toIts)
    || (item.fromCandidateIts === toIts && item.toCandidateIts === fromIts))

  const recordMatchmaking = async (c, record) => {
    try {
      return c.json({ matchmaking: await deps.createMatchmaking(record) }, 201)
    } catch (error) {
      if (['shortlist_full', 'already_shortlisted', 'invalid_match_transition'].includes(error.code)) {
        return matchConflict(c, error.code, error.message)
      }
      throw error
    }
  }

  routes.post(`/candidates/${ITS_PARAM}/matchmaking`, signedIn, async c => {
    const member = c.get('member')
    const fromIts = Number(c.req.param('its'))
    if (!canMatch(member.role)) return fail(c, 403, 'forbidden', 'Only counselors and admins can do this.')
    const from = await deps.findCandidate(fromIts, scopeFor(member))
    if (!from) return notFound(c)

    const body = (await readBody(c)) ?? {}
    const toIts = body.toIts
    const status = body.status
    if (Object.keys(body).some(key => key !== 'toIts' && key !== 'status') || !isValidIts(toIts) || toIts === fromIts || !isMatchStatus(status) || ![2, 3, 5].includes(status)) {
      return fail(c, 400, 'invalid_input', 'Check the matchmaking details and try again.')
    }
    const to = await deps.findCandidate(toIts, {})
    if (!to) return fail(c, 400, 'invalid_input', 'Check the matchmaking details and try again.')
    if (member.role === 'counselor' && to.memberIts === member.its) return fail(c, 400, 'invalid_input', 'Choose a candidate who is not assigned to you.')
    if (from.gender == null || to.gender == null || Number(from.gender) === Number(to.gender)) {
      return fail(c, 400, 'invalid_input', 'Matchmaking requests must pair candidates of opposite genders.')
    }

    const previous = await latestPair(fromIts, toIts)
    if (status === 2 && previous?.status === 2) return matchConflict(c, 'already_shortlisted', 'This candidate is already shortlisted.')
    if (status === 2 && [3, 4, 5].includes(previous?.status)) return matchConflict(c, 'invalid_match_transition', 'This match has already moved past shortlisting.')
    if (status === 3 && (previous?.status !== 2 || previous.fromCandidateIts !== fromIts || previous.toCandidateIts !== toIts)) {
      return matchConflict(c, 'invalid_match_transition', 'Only the counselor who shortlisted this candidate can send the meeting request.')
    }
    if (status === 5 && previous?.status !== 4) return matchConflict(c, 'invalid_match_transition', 'Nisbat can be marked done after the meeting request is accepted.')

    return recordMatchmaking(c, {
      fromCandidateIts: fromIts, fromMemberIts: member.its, toCandidateIts: toIts, toMemberIts: to.memberIts ?? null, status,
    })
  })

  routes.post(`/candidates/${ITS_PARAM}/matchmaking/${OTHER_ITS_PARAM}/accept-meeting`, signedIn, async c => {
    const member = c.get('member')
    if (!canMatch(member.role)) return fail(c, 403, 'forbidden', 'Only counselors and admins can do this.')
    const requesterIts = Number(c.req.param('its'))
    const recipientIts = Number(c.req.param('otherIts'))
    const [requester, recipient] = await Promise.all([
      deps.findCandidate(requesterIts, {}),
      deps.findCandidate(recipientIts, scopeFor(member)),
    ])
    if (!requester || !recipient) return notFound(c)
    const previous = await latestPair(requesterIts, recipientIts)
    if (previous?.status !== 3 || previous.fromCandidateIts !== requesterIts || previous.toCandidateIts !== recipientIts) {
      return matchConflict(c, 'invalid_match_transition', 'There is no pending meeting request for this candidate.')
    }
    return recordMatchmaking(c, {
      fromCandidateIts: recipientIts, fromMemberIts: member.its,
      toCandidateIts: requesterIts, toMemberIts: requester.memberIts ?? null, status: 4,
    })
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
    const profile = parseProfile((await readBody(c)) ?? {})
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
    const member = c.get('member')
    const counselor = isValidIts(counselorIts) && await deps.findMember(counselorIts)
    const assignable = counselor?.role === 'counselor' || (member.role === 'admin' && counselorIts === member.its)
    if (!assignable || !counselor?.isActive) {
      return fail(c, 400, 'invalid_input', 'Choose an active counselor.')
    }
    return decide(c, { reviewStatus: REVIEW_STATUS.approved, memberIts: counselorIts })
  })

  routes.post(`/candidates/${ITS_PARAM}/return`, signedIn, requireAdmin, c => decide(c, { reviewStatus: REVIEW_STATUS.returned }))

  routes.get('/counselors', signedIn, requireAdmin, async c => {
    const { its, name, role } = c.get('member')
    const counselors = await deps.listCounselors()
    return c.json({ counselors: role === 'admin' ? [{ its, name }, ...counselors] : counselors })
  })

  return routes
}
