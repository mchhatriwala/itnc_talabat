import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateSignedCookie } from 'hono/cookie'
import { createApp } from '../src/app.js'

const members = {
  30000001: { its: 30000001, name: 'Mudaresat', role: 'mudaresat', isActive: true },
  30000002: { its: 30000002, name: 'Counselor', role: 'counselor', isActive: true },
  30000003: { its: 30000003, name: 'Admin', role: 'admin', isActive: true },
  30000004: { its: 30000004, name: 'Super', role: 'super_admin', isActive: true },
  30000005: { its: 30000005, name: 'Other Counselor', role: 'counselor', isActive: true },
}

const matches = (candidate, scope) => Object.entries(scope).every(([key, value]) => candidate[key] === value)

function setup(seed = []) {
  const store = new Map(seed.map(({ returnReason, ...candidate }) => [candidate.its, { ...candidate }]))
  const updates = seed.filter(candidate => candidate.returnReason).map(candidate => ({
    candidateIts: candidate.its, changes: { return_reason: { old: null, new: candidate.returnReason } },
  }))
  const app = createApp({
    sessionSecret: 'test-secret',
    findMember: async its => members[its] ?? null,
    findCandidate: async (its, scope) => (store.has(its) && matches(store.get(its), scope) ? store.get(its) : null),
    listCandidates: async filter => [...store.values()].filter(candidate => matches(candidate, Object.fromEntries(
      Object.entries(filter).filter(([key, value]) => key !== 'search' && value !== undefined),
    ))),
    fetchMumin: async its => ({
      its, nameEn: 'New Person', nameAr: null, age: 24, gender: 1, height: 64, maritalStatus: 'Single',
      jamaat: 'Test Jamaat', watan: 'Surat', address: '1 Test Road', phone: '555', email: 'a@example.test', whatsapp: '555',
    }),
    listCounselors: async () => [{ its: 30000002, name: 'Counselor' }, { its: 30000005, name: 'Other Counselor' }],
    listFollowups: async () => [],
    listMatchmaking: async () => [],
    listProfileUpdates: async its => updates.filter(update => update.candidateIts === its).toReversed(),
    createProfileUpdate: async update => { updates.push(update) },
    updateCandidate: async (its, scope, fields) => {
      const candidate = store.get(its)
      if (!candidate || !matches(candidate, scope)) return false
      Object.assign(candidate, fields)
      return true
    },
    searchMatchCandidates: async () => [...store.values()].filter(candidate => candidate.memberIts),
    listMatchCandidates: async ({ memberIts } = {}) => [...store.values()]
      .filter(candidate => candidate.memberIts && (memberIts === undefined || candidate.memberIts === memberIts))
      .map(({ its, nameEn, nameAr, gender }) => ({ its, nameEn, nameAr: nameAr ?? null, gender })),
  })
  return async (member, method, path, body) => {
    const cookie = await generateSignedCookie('session', `${member}:${Date.now() + 60_000}`, 'test-secret')
    return app.request(`/api${path}`, {
      method,
      headers: { Cookie: cookie.split(';')[0], 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
  }
}

const pending = { its: 40000001, nameEn: 'Amina', registeredByIts: 30000001, memberIts: null, reviewStatus: 0, mmStatus: 'Available', gender: 1 }
const approved = { ...pending, memberIts: 30000002, reviewStatus: 2 }

test('a counselor can open and correct a registration they submitted', async () => {
  const call = setup([{ ...pending, registeredByIts: 30000002, reviewStatus: 1, returnReason: 'Add hobbies' }])
  const response = await call(30000002, 'GET', '/candidates/40000001')
  assert.equal(response.status, 200)
  const { candidate } = await response.json()
  assert.equal(candidate.contactVisible, true)
  assert.equal(candidate.returnReason, 'Add hobbies')

  const edited = await call(30000002, 'PATCH', '/candidates/40000001', { hobbies: 'Reading' })
  assert.equal(edited.status, 200)
  assert.equal((await edited.json()).candidate.reviewStatus, 'pending')
})

test('returning a registration stores a reason the registering member can read', async () => {
  const call = setup([pending])
  assert.equal((await call(30000003, 'POST', '/candidates/40000001/return', {})).status, 400)

  const response = await call(30000003, 'POST', '/candidates/40000001/return', { reason: 'Missing qualification' })
  assert.equal(response.status, 200)
  const { candidate } = await response.json()
  assert.equal(candidate.reviewStatus, 'returned')
  assert.equal(candidate.returnReason, 'Missing qualification')

  const seen = await call(30000001, 'GET', '/candidates/40000001')
  assert.equal((await seen.json()).candidate.returnReason, 'Missing qualification')
})

test('an admin can reassign an approved candidate', async () => {
  const call = setup([approved])
  assert.equal((await call(30000002, 'POST', '/candidates/40000001/assign', { counselorIts: 30000005 })).status, 403)
  assert.equal((await call(30000004, 'POST', '/candidates/40000001/assign', { counselorIts: 30000004 })).status, 400)

  const response = await call(30000003, 'POST', '/candidates/40000001/assign', { counselorIts: 30000003 })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).candidate.memberIts, 30000003)
})

test('a mudaresat edit of an approved candidate keeps it approved', async () => {
  const call = setup([approved])
  const response = await call(30000001, 'PATCH', '/candidates/40000001', { about: 'Updated' })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).candidate.reviewStatus, 'approved')
})

test('ITS lookup returns identity fields and a reference when the candidate is already registered', async () => {
  const call = setup([approved])
  const found = await call(30000001, 'GET', '/its/40000002')
  assert.equal(found.status, 200)
  assert.deepEqual(await found.json(), {
    mumin: {
      its: 40000002, nameEn: 'New Person', nameAr: null, age: 24, gender: 1, height: 64,
      maritalStatus: 'Single', jamaat: 'Test Jamaat', watan: 'Surat',
    },
  })

  const existing = await call(30000001, 'GET', '/its/40000001')
  assert.equal(existing.status, 409)
  const body = await existing.json()
  assert.equal(body.error.code, 'already_registered')
  assert.deepEqual(body.candidate, { its: 40000001, nameEn: 'Amina' })

  const hiddenCall = setup([pending])
  const hidden = await hiddenCall(30000002, 'GET', '/its/40000001')
  assert.equal(hidden.status, 409)
  assert.equal((await hidden.json()).candidate, undefined)
})

test('match search hides counselor identity and availability from counselors', async () => {
  const call = setup([{ ...approved, memberIts: 30000005, memberName: 'Other Counselor' }])
  const counselor = (await (await call(30000002, 'GET', '/match-search')).json()).candidates[0]
  assert.equal(counselor.memberIts, undefined)
  assert.equal(counselor.memberName, undefined)
  assert.equal(counselor.mmStatus, undefined)

  const admin = (await (await call(30000003, 'GET', '/match-search')).json()).candidates[0]
  assert.equal(admin.memberIts, 30000005)
  assert.equal(admin.mmStatus, 'Available')
})

test('match candidates lists only assigned candidates the member can use', async () => {
  const call = setup([
    approved,
    { ...approved, its: 40000002, nameEn: 'Yusuf', memberIts: 30000005, gender: 0 },
    { ...pending, its: 40000003, nameEn: 'Unassigned' },
  ])
  assert.deepEqual((await (await call(30000002, 'GET', '/match-candidates')).json()).candidates.map(item => item.its), [40000001])
  assert.deepEqual((await (await call(30000003, 'GET', '/match-candidates')).json()).candidates.map(item => item.its), [40000001, 40000002])
})

test('the candidate list accepts type, place, counselor, and availability filters', async () => {
  const call = setup([
    { ...approved, gender: 1, watan: 'Surat', mmStatus: 'Available' },
    { ...approved, its: 40000002, nameEn: 'Yusuf', gender: 0, watan: 'Mumbai', memberIts: 30000005, mmStatus: 'Not Available' },
  ])
  const listed = async query => (await (await call(30000003, 'GET', `/candidates${query}`)).json()).candidates.map(item => item.its)
  assert.deepEqual(await listed('?gender=0'), [40000002])
  assert.deepEqual(await listed('?watan=Surat'), [40000001])
  assert.deepEqual(await listed('?memberIts=30000005'), [40000002])
  assert.deepEqual(await listed('?mmStatus=Available'), [40000001])
  assert.equal((await call(30000003, 'GET', '/candidates?gender=2')).status, 400)
})

test('a counselor list includes unassigned registrations they submitted', async () => {
  const call = setup([
    approved,
    { ...pending, its: 40000002, nameEn: 'Returned', registeredByIts: 30000002, reviewStatus: 1 },
  ])
  const listed = (await (await call(30000002, 'GET', '/candidates')).json()).candidates.map(item => item.its)
  assert.deepEqual(listed, [40000001, 40000002])
})

test('counselors cannot filter match search by availability', async () => {
  const call = setup([{ ...approved, memberIts: 30000005 }])
  assert.equal((await call(30000002, 'GET', '/match-search?mmStatus=Available')).status, 400)
  assert.equal((await call(30000003, 'GET', '/match-search?mmStatus=Available')).status, 200)
})
