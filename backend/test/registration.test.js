import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateSignedCookie } from 'hono/cookie'
import { createApp } from '../src/app.js'

const members = {
  30000001: { its: 30000001, name: 'Mudaresat', role: 'mudaresat', isActive: true },
  30000002: { its: 30000002, name: 'Counselor', role: 'counselor', isActive: true },
  30000003: { its: 30000003, name: 'Admin', role: 'admin', isActive: true },
  30000004: { its: 30000004, name: 'Super', role: 'super_admin', isActive: true },
  30000005: { its: 30000005, name: 'Other Admin', role: 'admin', isActive: true },
}

const matches = (candidate, scope) => Object.entries(scope).every(([key, value]) => candidate[key] === value)

function setup(seed = []) {
  const store = new Map(seed.map(candidate => [candidate.its, { ...candidate }]))
  const app = createApp({
    sessionSecret: 'test-secret',
    findMember: async its => members[its] ?? null,
    findCandidate: async (its, scope) => (store.has(its) && matches(store.get(its), scope) ? store.get(its) : null),
    fetchMumin: async its => {
      if (its === 49999999) throw Object.assign(new Error('down'), { code: 'its_unavailable' })
      return its === 40000009 ? null : { its, nameEn: 'New Person' }
    },
    createCandidate: async (mumin, fields) => {
      if (store.has(mumin.its)) return false
      store.set(mumin.its, { ...mumin, memberIts: null, mmStatus: 'Available', reviewStatus: 0, ...fields })
      return true
    },
    listFollowups: async () => [],
    listMatchmaking: async () => [],
    listProfileUpdates: async () => [],
    createProfileUpdate: async () => {},
    updateCandidate: async (its, scope, fields) => {
      const candidate = store.get(its)
      if (!candidate || !matches(candidate, scope)) return false
      Object.assign(candidate, fields)
      return true
    },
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

test('ITS lookup returns mumin details for a new candidate', async () => {
  const call = setup([{ its: 40000002 }])
  const found = await call(30000001, 'GET', '/its/40000001')
  assert.equal(found.status, 200)
  assert.deepEqual(await found.json(), {
    mumin: {
      its: 40000001, nameEn: 'New Person', nameAr: null, age: null, gender: null, height: null,
      maritalStatus: null, jamaat: null, watan: null,
    },
  })

  assert.equal((await call(30000001, 'GET', '/its/40000002')).status, 409)
  assert.equal((await call(30000001, 'GET', '/its/40000009')).status, 404)
  assert.equal((await call(30000001, 'GET', '/its/49999999')).status, 502)
})

test('a member registers a candidate using ITS details', async () => {
  const call = setup()
  const response = await call(30000001, 'POST', '/candidates', { its: 40000001, branch: ' North ', darajah: 4, about: '' })
  assert.equal(response.status, 201)
  assert.deepEqual((await response.json()).candidate, {
    its: 40000001, nameEn: 'New Person', registeredByIts: 30000001, reviewStatus: 'pending',
    branch: 'North', darajah: 4, about: null,
  })
  assert.equal((await call(30000003, 'POST', '/candidates', { its: 40000001 })).status, 409)
  assert.equal((await call(30000003, 'POST', '/candidates', { its: 40000009 })).status, 404)
})

test('registration rejects invalid or forbidden fields', async () => {
  const call = setup()
  const invalid = [
    {}, { its: 123 }, { its: 40000001, nameEn: 'Changed' }, { its: 40000001, branch: 'x'.repeat(21) },
    { its: 40000001, darajah: -1 }, { its: 40000001, about: 5 }, { its: 40000001, memberRemarks: 'No' },
  ]
  for (const body of invalid) assert.equal((await call(30000001, 'POST', '/candidates', body)).status, 400)
  assert.equal((await call(30000003, 'POST', '/candidates', { its: 40000001, memberRemarks: 'Fine' })).status, 400)
})

const approved = { its: 40000001, registeredByIts: 30000001, memberIts: 30000002, reviewStatus: 2, mmStatus: 'Available' }

test('profile edits keep the review status unless the candidate was returned', async () => {
  const call = setup([approved])
  const byCounselor = await call(30000002, 'PATCH', '/candidates/40000001', { hobbies: 'Chess', about: 'Good' })
  assert.equal(byCounselor.status, 200)
  const { candidate } = await byCounselor.json()
  assert.equal(candidate.hobbies, 'Chess')
  assert.equal(candidate.reviewStatus, 'approved')

  const byMudaresat = await call(30000001, 'PATCH', '/candidates/40000001', { hobbies: null })
  const edited = (await byMudaresat.json()).candidate
  assert.equal(edited.hobbies, null)
  assert.equal(edited.reviewStatus, 'approved')
})

test('editing a returned candidate resubmits it', async () => {
  const call = setup([{ ...pending, reviewStatus: 1 }])
  const response = await call(30000003, 'PATCH', '/candidates/40000001', { about: 'Fixed' })
  assert.equal((await response.json()).candidate.reviewStatus, 'pending')
})

test('profile edits are limited to accessible candidates and editable fields', async () => {
  const call = setup([{ ...approved, memberIts: null }])
  assert.equal((await call(30000002, 'PATCH', '/candidates/40000001', { about: 'Hi' })).status, 404)
  assert.equal((await call(30000003, 'PATCH', '/candidates/40000001', {})).status, 400)
  assert.equal((await call(30000003, 'PATCH', '/candidates/40000001', { reviewStatus: 'approved' })).status, 400)
  assert.equal((await call(30000001, 'PATCH', '/candidates/40000001', { memberRemarks: 'No' })).status, 400)
  assert.equal((await call(30000003, 'PATCH', '/candidates/40000001', { mmStatus: 'Not Available' })).status, 400)
})

const pending = { ...approved, memberIts: null, reviewStatus: 0 }

test('an admin approves a pending candidate and assigns a counselor', async () => {
  const call = setup([pending])
  const response = await call(30000003, 'POST', '/candidates/40000001/approve', { counselorIts: 30000002 })
  assert.equal(response.status, 200)
  const { candidate } = await response.json()
  assert.equal(candidate.reviewStatus, 'approved')
  assert.equal(candidate.memberIts, 30000002)
  assert.equal((await call(30000002, 'GET', '/candidates/40000001')).status, 200)
})

test('an admin can assign a candidate to themselves only', async () => {
  const call = setup([pending])
  const approve = (member, counselorIts) => call(member, 'POST', '/candidates/40000001/approve', { counselorIts })

  assert.equal((await approve(30000003, 30000005)).status, 400)
  assert.equal((await approve(30000004, 30000004)).status, 400)
  assert.equal((await approve(30000004, 30000003)).status, 400)

  const response = await approve(30000003, 30000003)
  assert.equal(response.status, 200)
  const { candidate } = await response.json()
  assert.equal(candidate.reviewStatus, 'approved')
  assert.equal(candidate.memberIts, 30000003)
})

test('an admin returns a pending candidate for correction', async () => {
  const call = setup([pending])
  const response = await call(30000003, 'POST', '/candidates/40000001/return', { reason: 'Please add hobbies' })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).candidate.reviewStatus, 'returned')
})

test('review actions are limited to admins and pending candidates', async () => {
  const call = setup([pending, { ...approved, its: 40000002 }])
  const approve = (member, its, counselorIts = 30000002) => call(member, 'POST', `/candidates/${its}/approve`, { counselorIts })

  assert.equal((await approve(30000002, 40000001)).status, 403)
  assert.equal((await call(30000001, 'POST', '/candidates/40000001/return', { reason: 'No' })).status, 403)
  assert.equal((await approve(30000003, 40000001, 30000001)).status, 400)
  assert.equal((await approve(30000003, 40000001, 39999999)).status, 400)
  assert.equal((await approve(30000003, 40000002)).status, 409)
  assert.equal((await call(30000003, 'POST', '/candidates/40000002/return', { reason: 'Fix details' })).status, 409)
  assert.equal((await approve(30000003, 40000009)).status, 404)
})
