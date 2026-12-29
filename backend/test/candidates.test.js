import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateSignedCookie } from 'hono/cookie'
import { createApp } from '../src/app.js'

const members = [
  { its: 30000001, name: 'Mudaresat', role: 'mudaresat' },
  { its: 30000002, name: 'Counselor', role: 'counselor' },
  { its: 30000003, name: 'Admin', role: 'admin' },
].map(member => ({ ...member, isActive: true }))

const candidates = [
  { its: 40000001, nameEn: 'Amina', registeredByIts: 30000001, memberIts: 30000002, reviewStatus: 2, memberRemarks: 'Internal' },
  { its: 40000002, nameEn: 'Yusuf', registeredByIts: 30000003, memberIts: null, reviewStatus: 0, memberRemarks: null },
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
    reviewStatus: 'approved', memberRemarks: 'Internal', followups: [], matchmaking: [],
    activity: [{ id: 'registered-40000001', type: 'registered', dateCreated: null, memberIts: 30000001 }],
  })

  for (const path of ['/40000002', '/40000009', '/abc', '/040000001']) {
    const missing = await get(30000002, path)
    assert.equal(missing.status, 404)
    assert.equal((await missing.json()).error.code, 'not_found')
  }
})

test('mudaresat cannot see internal candidate fields', async () => {
  const expected = { its: 40000001, nameEn: 'Amina', registeredByIts: 30000001, reviewStatus: 'approved' }
  assert.deepEqual((await (await get(30000001, '/40000001')).json()).candidate, { ...expected, followups: [] })
  assert.deepEqual((await (await get(30000001, '')).json()).candidates, [expected])
})

test('candidate routes require a session', async () => {
  assert.equal((await app.request('/api/candidates')).status, 401)
})

test('admins can list counselors', async () => {
  const response = await request(30000003, '/counselors')
  assert.deepEqual(await response.json(), { counselors: [{ its: 30000002, name: 'Counselor' }] })
  assert.equal((await request(30000002, '/counselors')).status, 403)
})
