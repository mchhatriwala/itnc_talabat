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
  const { memberIts, memberName, mmStatus, incomingMeeting, ...rest } = candidate
  const visible = member.role === 'mudaresat' ? rest : candidate
  return { ...visible, reviewStatus: REVIEW_STATUSES[candidate.reviewStatus] ?? null }
}

const publicSearch = (candidate, member) => {
  const visible = publicCandidate(candidate, member)
  if (member.role !== 'counselor') return visible
  const { memberIts, memberName, mmStatus, incomingMeeting, ...rest } = visible
  return rest
}

const publicFollowups = (followups, member) => followups.map(({ memberIts, memberName, ...followup }) => (
  member.role === 'mudaresat' ? followup : { memberIts, memberName, ...followup }
))

const LOOKUP_FIELDS = ['its', 'nameEn', 'nameAr', 'age', 'gender', 'height', 'maritalStatus', 'jamaat', 'watan']
const publicLookup = mumin => Object.fromEntries(LOOKUP_FIELDS.map(field => [field, mumin[field] ?? null]))

const canOpen = (candidate, member) => ({
  mudaresat: candidate.registeredByIts === member.its,
  counselor: candidate.memberIts === member.its || candidate.registeredByIts === member.its || candidate.memberIts != null,
}[member.role] ?? true)

const returnReasonOf = updates => {
  for (const update of updates) {
    const reason = update.changes?.return_reason?.new ?? update.changes?.returnReason?.new
    if (reason) return reason
  }
  return null
}

const CHANGE_FIELDS = {
  member_ITS: 'memberIts', review_status: 'reviewStatus', reg_status: 'reviewStatus', mm_status: 'mmStatus',
  return_reason: 'returnReason',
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
    const existing = await deps.findCandidate(its, {})
    if (existing) {
      const body = { error: { code: 'already_registered', message: 'This candidate is already registered.' } }
      if (canOpen(existing, c.get('member'))) body.candidate = { its: existing.its, nameEn: existing.nameEn }
      return { error: c.json(body, 409) }
    }
    try {
      const mumin = await deps.fetchMumin(its)
      return mumin ? { mumin } : { error: fail(c, 404, 'not_found', 'ITS ID not found.') }
    } catch (error) {
      if (error.code !== 'its_unavailable') throw error
      return { error: fail(c, 502, 'its_unavailable', 'Could not fetch ITS details. Please try again.') }
    }
  }

  const findAccessible = async (its, member, { preview = false } = {}) => {
    const scoped = await deps.findCandidate(its, scopeFor(member))
    if (scoped) return scoped
    if (member.role !== 'counselor') return null
    const other = await deps.findCandidate(its, {})
    if (!other) return null
    if (other.registeredByIts === member.its && (other.memberIts == null || other.memberIts === member.its)) return other
    if (preview && other.memberIts != null) return other
    return null
  }

  const listVisible = async (member, filter) => {
    const listed = await deps.listCandidates({ ...scopeFor(member), ...filter })
    if (member.role !== 'counselor') return listed
    const own = await deps.listCandidates({ registeredByIts: member.its, ...filter })
    const seen = new Set(listed.map(candidate => candidate.its))
    return [...listed, ...own.filter(candidate => candidate.memberIts == null && !seen.has(candidate.its))]
  }

  routes.get(`/its/${ITS_PARAM}`, signedIn, async c => {
    const { mumin, error } = await lookup(c, Number(c.req.param('its')))
    return error ?? c.json({ mumin: publicLookup(mumin) })
  })

  routes.get('/candidates', signedIn, async c => {
    const query = c.req.query()
    const reviewStatus = query.status ? REVIEW_STATUSES.indexOf(query.status) : undefined
    if (reviewStatus === -1) return fail(c, 400, 'invalid_input', 'Unknown review status.')
    const gender = query.gender === undefined || query.gender === '' ? undefined : query.gender === '0' || query.gender === '1' ? Number(query.gender) : null
    const memberIts = query.memberIts === undefined || query.memberIts === '' ? undefined : isValidIts(Number(query.memberIts)) ? Number(query.memberIts) : null
    const mmStatus = query.mmStatus === undefined || query.mmStatus === '' ? undefined : ['Available', 'Not Available'].includes(query.mmStatus) ? query.mmStatus : null
    const watan = query.watan?.trim() || undefined
    if (gender === null || memberIts === null || mmStatus === null || (watan && watan.length > 50)) {
      return fail(c, 400, 'invalid_input', 'Check the candidate filters and try again.')
    }

    const member = c.get('member')
    const filter = { search: query.q?.trim(), reviewStatus, gender, mmStatus, watan }
    if (memberIts !== undefined && member.role !== 'counselor' && member.role !== 'mudaresat') filter.memberIts = memberIts
    const candidates = await listVisible(member, filter)
    return c.json({ candidates: candidates.map(candidate => publicCandidate(candidate, member)) })
  })

  routes.post('/candidates', signedIn, async c => {
    const member = c.get('member')
    const { its, ...fields } = (await readBody(c)) ?? {}
    const profile = isValidIts(its) && parseProfile(fields)
    if (!profile) return invalidProfile(c)

    const existing = await deps.findCandidate(its, {})
    if (existing) return alreadyRegistered(c)
    let mumin
    try {
      mumin = await deps.fetchMumin(its)
    } catch (error) {
      if (error.code !== 'its_unavailable') throw error
      return fail(c, 502, 'its_unavailable', 'Could not fetch ITS details. Please try again.')
    }
    if (!mumin) return fail(c, 404, 'not_found', 'ITS ID not found.')
    if (!await deps.createCandidate(mumin, { ...profile, registeredByIts: member.its })) return alreadyRegistered(c)
    return c.json({ candidate: publicCandidate(await deps.findCandidate(its, {}), member) }, 201)
  })

  const candidateWithWork = async (candidate, member) => {
    const canSeeContact = member.role !== 'counselor'
      || candidate.memberIts === member.its
      || (candidate.registeredByIts === member.its && candidate.memberIts == null)
    const profile = publicCandidate(candidate, member)
    if (!canSeeContact) {
      const safeProfile = { ...profile }
      for (const field of ['phone', 'email', 'whatsapp', 'address', 'memberIts', 'memberName', 'mmStatus']) delete safeProfile[field]
      return { ...safeProfile, contactVisible: false }
    }
    const updates = await deps.listProfileUpdates(candidate.its)
    const visible = {
      ...profile,
      contactVisible: true,
      followups: publicFollowups(await deps.listFollowups(candidate.its), member),
      returnReason: candidate.reviewStatus === REVIEW_STATUS.returned ? returnReasonOf(updates) : null,
    }
    if (member.role === 'mudaresat') return visible
    return {
      ...visible,
      matchmaking: await deps.listMatchmaking(candidate.its),
      activity: publicActivity(candidate, updates),
    }
  }

  const recordReview = async (candidate, member, reviewStatus, returnReason) => {
    if (candidate.reviewStatus === reviewStatus && !returnReason) return
    const changes = { review_status: { old: candidate.reviewStatus, new: reviewStatus } }
    if (returnReason) changes.return_reason = { old: null, new: returnReason }
    await deps.createProfileUpdate({
      candidateIts: candidate.its,
      memberIts: candidate.memberIts ?? null,
      editorIts: member.its,
      changes,
    })
  }

  routes.get(`/candidates/${ITS_PARAM}`, signedIn, async c => {
    const member = c.get('member')
    const candidate = await findAccessible(Number(c.req.param('its')), member, { preview: true })
    if (!candidate) return notFound(c)
    return c.json({ candidate: await candidateWithWork(candidate, member) })
  })

  routes.get('/match-candidates', signedIn, async c => {
    const member = c.get('member')
    if (!canMatch(member.role)) return fail(c, 403, 'forbidden', 'Only counselors and admins can do this.')
    return c.json({ candidates: await deps.listMatchCandidates(member.role === 'counselor' ? { memberIts: member.its } : {}) })
  })

  routes.get('/match-search', signedIn, async c => {
    const member = c.get('member')
    if (!canMatch(member.role)) return fail(c, 403, 'forbidden', 'Only counselors and admins can search candidates.')
    const query = c.req.query()
    const allowed = new Set(['its', 'name', 'jamaat', 'branch', 'ageMin', 'ageMax', 'darajahMin', 'darajahMax', 'gender', ...(member.role === 'counselor' ? [] : ['mmStatus'])])
    if (Object.keys(query).some(key => !allowed.has(key))) return fail(c, 400, 'invalid_input', 'Check the search filters and try again.')
    const integer = value => value === undefined || value === '' ? undefined : /^\d+$/.test(value) ? Number(value) : null
    const its = query.its === undefined || query.its === '' ? undefined : /^[1-9][0-9]{7}$/.test(query.its) ? Number(query.its) : null
    const ageMin = integer(query.ageMin)
    const ageMax = integer(query.ageMax)
    const darajahMin = integer(query.darajahMin)
    const darajahMax = integer(query.darajahMax)
    const gender = query.gender === undefined || query.gender === '' ? undefined : query.gender === '0' || query.gender === '1' ? Number(query.gender) : null
    const mmStatus = query.mmStatus === undefined || query.mmStatus === '' ? undefined : ['Available', 'Not Available'].includes(query.mmStatus) ? query.mmStatus : null
    if (its === null || ageMin === null || ageMax === null || darajahMin === null || darajahMax === null || gender === null || mmStatus === null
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
      branch: query.branch?.trim() || undefined, ageMin, ageMax, darajahMin, darajahMax, gender, mmStatus,
      availableOnly: member.role === 'counselor' && !mmStatus,
      excludeMemberIts: member.role === 'counselor' ? member.its : undefined,
    })
    return c.json({ candidates: candidates.map(candidate => publicSearch(candidate, member)) })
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
    if (Object.keys(body).some(key => key !== 'toIts' && key !== 'status') || !isValidIts(toIts) || toIts === fromIts || !isMatchStatus(status) || ![1, 2, 3, 5].includes(status)) {
      return fail(c, 400, 'invalid_input', 'Check the matchmaking details and try again.')
    }
    const to = await deps.findCandidate(toIts, {})
    if (!to) return fail(c, 400, 'invalid_input', 'Check the matchmaking details and try again.')
    if (member.role === 'counselor' && to.memberIts === member.its) return fail(c, 400, 'invalid_input', 'Choose a candidate who is not assigned to you.')
    if (from.gender == null || to.gender == null || Number(from.gender) === Number(to.gender)) {
      return fail(c, 400, 'invalid_input', 'Matchmaking requests must pair candidates of opposite genders.')
    }

    const previous = await latestPair(fromIts, toIts)
    if (status === 1 && ![3, 4, 5].includes(previous?.status)) {
      return matchConflict(c, 'invalid_match_transition', 'A meeting or completed Nisbat can be called off.')
    }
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
    if (!await findAccessible(its, member)) return notFound(c)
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
    const current = await findAccessible(its, member)
    if (!current) return notFound(c)
    const previousStatus = current.reviewStatus
    if (current.reviewStatus === REVIEW_STATUS.returned) profile.reviewStatus = REVIEW_STATUS.pending

    if (!await deps.updateCandidate(its, { its }, profile, member.its)) return notFound(c)
    if (profile.reviewStatus !== undefined) await recordReview({ ...current, reviewStatus: previousStatus }, member, profile.reviewStatus)
    return c.json({ candidate: await candidateWithWork(await deps.findCandidate(its, {}), member) })
  })

  const assignableCounselor = async (member, counselorIts) => {
    const counselor = isValidIts(counselorIts) && await deps.findMember(counselorIts)
    const assignable = counselor?.role === 'counselor' || (member.role === 'admin' && counselorIts === member.its)
    return assignable && counselor?.isActive ? counselor : null
  }

  const decide = async (c, changes, returnReason) => {
    const member = c.get('member')
    const its = Number(c.req.param('its'))
    const current = await deps.findCandidate(its, {})
    const previousStatus = current?.reviewStatus
    const updated = await deps.updateCandidate(its, { reviewStatus: REVIEW_STATUS.pending }, changes, member.its)
    const candidate = await deps.findCandidate(its, {})
    if (!candidate) return notFound(c)
    if (!updated) return fail(c, 409, 'not_pending', 'This candidate is not waiting for review.')
    if (current) await recordReview({ ...current, reviewStatus: previousStatus }, member, changes.reviewStatus, returnReason)
    return c.json({ candidate: await candidateWithWork(candidate, member) })
  }

  routes.post(`/candidates/${ITS_PARAM}/approve`, signedIn, requireAdmin, async c => {
    const { counselorIts } = (await readBody(c)) ?? {}
    const member = c.get('member')
    if (!await assignableCounselor(member, counselorIts)) {
      return fail(c, 400, 'invalid_input', 'Choose an active counselor.')
    }
    return decide(c, { reviewStatus: REVIEW_STATUS.approved, memberIts: counselorIts })
  })

  routes.post(`/candidates/${ITS_PARAM}/return`, signedIn, requireAdmin, async c => {
    const { reason } = (await readBody(c)) ?? {}
    const returnReason = typeof reason === 'string' ? reason.trim() : ''
    if (!returnReason || returnReason.length > 500) return fail(c, 400, 'invalid_input', 'Enter a reason for returning this registration.')
    return decide(c, { reviewStatus: REVIEW_STATUS.returned }, returnReason)
  })

  routes.post(`/candidates/${ITS_PARAM}/assign`, signedIn, requireAdmin, async c => {
    const member = c.get('member')
    const its = Number(c.req.param('its'))
    const { counselorIts } = (await readBody(c)) ?? {}
    if (!await assignableCounselor(member, counselorIts)) {
      return fail(c, 400, 'invalid_input', 'Choose an active counselor.')
    }
    const current = await deps.findCandidate(its, {})
    if (!current) return notFound(c)
    if (current.reviewStatus !== REVIEW_STATUS.approved) return fail(c, 409, 'not_pending', 'This candidate is not approved yet.')
    if (!await deps.updateCandidate(its, { reviewStatus: REVIEW_STATUS.approved }, { memberIts: counselorIts }, member.its)) {
      return fail(c, 409, 'not_pending', 'This candidate is not approved yet.')
    }
    return c.json({ candidate: await candidateWithWork(await deps.findCandidate(its, {}), member) })
  })

  routes.get('/counselors', signedIn, requireAdmin, async c => {
    const { its, name, role } = c.get('member')
    const counselors = await deps.listCounselors()
    return c.json({ counselors: role === 'admin' ? [{ its, name }, ...counselors] : counselors })
  })

  return routes
}
