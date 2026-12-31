import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateSignedCookie } from 'hono/cookie'
import { createApp } from '../src/app.js'

const members = [
  { its: 30000001, name: 'Mudaresat', role: 'mudaresat' },
  { its: 30000002, name: 'Counselor', role: 'counselor' },
  { its: 30000003, name: 'Admin', role: 'admin' },
  { its: 30000005, name: 'Super', role: 'super_admin' },
].map(member => ({ ...member, isActive: true }))

const candidates = [
  { its: 40000001, nameEn: 'Amina', registeredByIts: 30000001, memberIts: 30000002, reviewStatus: 2, mmStatus: 'Available' },
  { its: 40000002, nameEn: 'Yusuf', registeredByIts: 30000003, memberIts: null, reviewStatus: 0, mmStatus: 'Not Available' },
]

const matches = (candidate, { registeredByIts, memberIts, reviewStatus, search }) =>
  (registeredByIts === undefined || candidate.registeredByIts === registeredByIts)
  && (memberIts === undefined || candidate.memberIts === memberIts)
  && (reviewStatus === undefined || candidate.reviewStatus === reviewStatus)
  && (!search || candidate.nameEn.includes(search))

const app = createApp({
  sessionSecret: 'test-secret',
  findMember: async its => members.find(member => member.its === its) ?? null,
  listCandidates: async filter => candidates.filter(candidate => matches(candidate, filter)),
  findCandidate: async (its, scope) => candidates.find(candidate => candidate.its === its && matches(candidate, scope)) ?? null,
  listCounselors: async () => [{ its: 30000002, name: 'Counselor' }],
  searchMatchCandidates: async ({ excludeMemberIts }) => candidates.filter(candidate => candidate.memberIts && candidate.memberIts !== excludeMemberIts),
  listFollowups: async () => [],
  listMatchmaking: async () => [],
  listProfileUpdates: async () => [],
})

const request = async (its, path) => {
  const cookie = await generateSignedCookie('session', `${its}:${Date.now() + 60_000}`, 'test-secret')
  return app.request(`/api${path}`, { headers: { Cookie: cookie.split(';')[0] } })
}
const get = (its, path) => request(its, `/candidates${path}`)

const listed = async (its, query = '') => (await (await get(its, query)).json()).candidates.map(candidate => candidate.its)

test('each role lists only the candidates it can access', async () => {
  assert.deepEqual(await listed(30000001), [40000001])
  assert.deepEqual(await listed(30000002), [40000001])
  assert.deepEqual(await listed(30000003), [40000001, 40000002])
})

test('the candidate list filters by search and review status', async () => {
  assert.deepEqual(await listed(30000003, '?q=Yus'), [40000002])
  assert.deepEqual(await listed(30000003, '?status=approved'), [40000001])
  assert.deepEqual(await listed(30000002, '?status=pending'), [])
  assert.deepEqual(await listed(30000003, '?q=&status='), [40000001, 40000002])

  const response = await get(30000003, '?status=unknown')
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error.code, 'invalid_input')
})

test('a candidate is visible only within the member\'s access', async () => {
  const response = await get(30000002, '/40000001')
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).candidate, {
    its: 40000001, nameEn: 'Amina', registeredByIts: 30000001, memberIts: 30000002,
    reviewStatus: 'approved', mmStatus: 'Available', followups: [], matchmaking: [],
    contactVisible: true, returnReason: null,
    activity: [{ id: 'registered-40000001', type: 'registered', dateCreated: null, memberIts: 30000001 }],
  })

  for (const path of ['/40000002', '/40000009', '/abc', '/040000001']) {
    const missing = await get(30000002, path)
    assert.equal(missing.status, 404)
    assert.equal((await missing.json()).error.code, 'not_found')
  }
})

test('counselors can preview only candidates assigned to another counselor', async () => {
  candidates.push({ its: 40000003, nameEn: 'Fatema', registeredByIts: 30000001, memberIts: 30000004, reviewStatus: 2, phone: '555' })
  try {
    const preview = await get(30000002, '/40000003')
    assert.equal(preview.status, 200)
    const { candidate } = await preview.json()
    assert.equal(candidate.contactVisible, false)
    assert.equal(candidate.phone, undefined)
    assert.equal((await get(30000002, '/40000002')).status, 404)
    assert.equal((await get(30000003, '/40000002')).status, 200)
  } finally {
    candidates.pop()
  }
})

test('mudaresat cannot see internal candidate fields', async () => {
  const expected = { its: 40000001, nameEn: 'Amina', registeredByIts: 30000001, reviewStatus: 'approved' }
  assert.deepEqual((await (await get(30000001, '/40000001')).json()).candidate, { ...expected, followups: [], contactVisible: true, returnReason: null })
  assert.deepEqual((await (await get(30000001, '')).json()).candidates, [expected])
})

test('candidate routes require a session', async () => {
  assert.equal((await app.request('/api/candidates')).status, 401)
})

test('match search hides only a counselor\'s own candidates', async () => {
  candidates.push({ its: 40000003, nameEn: 'Fatema', registeredByIts: 30000001, memberIts: 30000003, reviewStatus: 2 })
  try {
    const found = async its => (await (await request(its, '/match-search')).json()).candidates.map(candidate => candidate.its)
    assert.deepEqual(await found(30000002), [40000003])
    assert.deepEqual(await found(30000003), [40000001, 40000003])
  } finally {
    candidates.pop()
  }
})

test('admins can list counselors and themselves', async () => {
  const response = await request(30000003, '/counselors')
  assert.deepEqual(await response.json(), { counselors: [{ its: 30000003, name: 'Admin' }, { its: 30000002, name: 'Counselor' }] })
  assert.deepEqual(await (await request(30000005, '/counselors')).json(), { counselors: [{ its: 30000002, name: 'Counselor' }] })
  assert.equal((await request(30000002, '/counselors')).status, 403)
})
