import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateSignedCookie } from 'hono/cookie'
import { createApp } from '../src/app.js'

const members = {
  30000001: { its: 30000001, name: 'Mudaresat', role: 'mudaresat', isActive: true },
  30000002: { its: 30000002, name: 'Counselor', role: 'counselor', isActive: true },
  30000003: { its: 30000003, name: 'Admin', role: 'admin', isActive: true },
  30000004: { its: 30000004, name: 'Other', role: 'counselor', isActive: true },
}

const matches = (candidate, scope) => Object.entries(scope).every(([key, value]) => candidate[key] === value)

function setup() {
  const candidates = [
    { its: 40000001, nameEn: 'Amina', gender: 1, registeredByIts: 30000001, memberIts: 30000002, reviewStatus: 2, mmStatus: 'Available' },
    { its: 40000002, nameEn: 'Yusuf', gender: 0, registeredByIts: 30000001, memberIts: 30000004, reviewStatus: 2, mmStatus: 'Available' },
  ]
  const records = []
  const app = createApp({
    sessionSecret: 'test-secret',
    findMember: async its => members[its] ?? null,
    findCandidate: async (its, scope) => candidates.find(candidate => candidate.its === its && matches(candidate, scope)) ?? null,
    listFollowups: async () => [],
    listMatchmaking: async its => records.filter(item => item.fromCandidateIts === its || item.toCandidateIts === its).toReversed(),
    listProfileUpdates: async () => [],
    createMatchmaking: async record => {
      const saved = { id: records.length + 1, dateCreated: '2026-12-29T10:00:00.000Z', ...record }
      records.push(saved)
      return saved
    },
    listMatchCandidates: async ({ memberIts } = {}) => candidates
      .filter(candidate => candidate.memberIts && (memberIts === undefined || candidate.memberIts === memberIts))
      .map(({ its, nameEn, gender }) => ({ its, nameEn, nameAr: null, gender })),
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

test('each matchmaking save adds a history entry on both candidates', async () => {
  const call = setup()
  const created = await call(30000002, 'POST', '/candidates/40000001/matchmaking', { toIts: 40000002, status: 2 })
  assert.equal(created.status, 201)
  assert.deepEqual((await created.json()).matchmaking, {
    id: 1, dateCreated: '2026-12-29T10:00:00.000Z', fromCandidateIts: 40000001, fromMemberIts: 30000002,
    toCandidateIts: 40000002, toMemberIts: 30000004, status: 2,
  })

  assert.equal((await call(30000002, 'POST', '/candidates/40000001/matchmaking', { toIts: 40000002, status: 3 })).status, 201)
  const fromHistory = (await (await call(30000002, 'GET', '/candidates/40000001')).json()).candidate.matchmaking
  const toHistory = (await (await call(30000004, 'GET', '/candidates/40000002')).json()).candidate.matchmaking
  assert.deepEqual(fromHistory.map(item => item.status), [3, 2])
  assert.deepEqual(toHistory.map(item => item.status), [3, 2])
})

test('matchmaking is limited to counselors, admins, and accessible candidates', async () => {
  const call = setup()
  assert.equal((await call(30000001, 'POST', '/candidates/40000001/matchmaking', { toIts: 40000002, status: 1 })).status, 403)
  assert.equal((await call(30000001, 'GET', '/match-candidates')).status, 403)
  assert.equal((await (await call(30000001, 'GET', '/candidates/40000001')).json()).candidate.matchmaking, undefined)
  assert.equal((await (await call(30000001, 'GET', '/candidates/40000001')).json()).candidate.mmStatus, undefined)
  assert.equal((await call(30000004, 'POST', '/candidates/40000001/matchmaking', { toIts: 40000002, status: 2 })).status, 404)
  assert.equal((await call(30000003, 'POST', '/candidates/40000001/matchmaking', { toIts: 40000002, status: 2 })).status, 201)
  assert.deepEqual((await (await call(30000002, 'GET', '/match-candidates')).json()).candidates.map(item => item.its), [40000001])
})

test('matchmaking fields are validated', async () => {
  const call = setup()
  const invalid = [
    {},
    { toIts: 40000002, status: 0 },
    { toIts: 40000002, status: 6 },
    { toIts: 40000002, status: '1' },
    { toIts: 40000001, status: 1 },
    { toIts: 40000009, status: 1 },
    { toIts: 40000002, status: 1, fromMemberIts: 30000001 },
  ]
  for (const body of invalid) {
    assert.equal((await call(30000002, 'POST', '/candidates/40000001/matchmaking', body)).status, 400)
  }
})
