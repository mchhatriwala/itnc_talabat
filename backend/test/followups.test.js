import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateSignedCookie } from 'hono/cookie'
import { createApp } from '../src/app.js'

const members = {
  30000001: { its: 30000001, name: 'Mudaresat', role: 'mudaresat', isActive: true },
  30000002: { its: 30000002, name: 'Counselor', role: 'counselor', isActive: true },
  30000004: { its: 30000004, name: 'Other', role: 'counselor', isActive: true },
}

const matches = (candidate, scope) => Object.entries(scope).every(([key, value]) => candidate[key] === value)

function setup() {
  const candidates = [
    { its: 40000001, nameEn: 'Amina', registeredByIts: 30000001, memberIts: 30000002, reviewStatus: 2 },
    { its: 40000002, nameEn: 'Yusuf', registeredByIts: 30000001, memberIts: null, reviewStatus: 0 },
  ]
  const followups = []
  const app = createApp({
    sessionSecret: 'test-secret',
    findMember: async its => members[its] ?? null,
    findCandidate: async (its, scope) => candidates.find(candidate => candidate.its === its && matches(candidate, scope)) ?? null,
    listFollowups: async its => followups.filter(item => item.candidateIts === its).toReversed(),
    listMatchmaking: async () => [],
    listProfileUpdates: async () => [],
    createFollowup: async followup => {
      const saved = { id: followups.length + 1, dateCreated: '2026-12-29T10:00:00.000Z', ...followup }
      followups.push(saved)
      return saved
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

const entry = { conversation: 'Spoke today', communication: 'Phone call', newChallenge: 'Needs time', mindset: 'Open', preferredIts: 40000002 }

test('each follow-up save adds a new history entry', async () => {
  const call = setup()
  const first = await call(30000002, 'POST', '/candidates/40000001/followups', entry)
  assert.equal(first.status, 201)
  assert.deepEqual((await first.json()).followup, {
    id: 1, dateCreated: '2026-12-29T10:00:00.000Z', candidateIts: 40000001, memberIts: 30000002, ...entry,
  })

  assert.equal((await call(30000001, 'POST', '/candidates/40000001/followups', { ...entry, conversation: 'Second call' })).status, 201)
  const history = (await (await call(30000002, 'GET', '/candidates/40000001')).json()).candidate.followups
  assert.deepEqual(history.map(item => item.conversation), ['Second call', 'Spoke today'])
})

test('follow-ups are limited to candidates the member can access', async () => {
  const call = setup()
  const preview = await call(30000004, 'GET', '/candidates/40000001')
  assert.equal(preview.status, 200)
  assert.equal((await preview.json()).candidate.followups, undefined)
  assert.equal((await call(30000004, 'POST', '/candidates/40000001/followups', entry)).status, 404)
  assert.equal((await call(30000004, 'POST', '/candidates/40000001/followups', {})).status, 404)
  assert.equal((await call(30000001, 'POST', '/candidates/40000002/followups', entry)).status, 201)
})

test('mudaresat follow-up history omits the author ITS', async () => {
  const call = setup()
  assert.equal((await call(30000002, 'POST', '/candidates/40000001/followups', entry)).status, 201)
  const history = (await (await call(30000001, 'GET', '/candidates/40000001')).json()).candidate.followups
  assert.equal(history.length, 1)
  assert.equal(history[0].conversation, 'Spoke today')
  assert.equal('memberIts' in history[0], false)
})

test('follow-up fields are validated', async () => {
  const call = setup()
  const invalid = [
    {},
    { ...entry, conversation: '' , communication: '', newChallenge: '', mindset: '', preferredIts: null },
    { ...entry, communication: 'x'.repeat(21) },
    { ...entry, preferredIts: 123 },
    { ...entry, memberIts: 30000001 },
  ]
  for (const body of invalid) assert.equal((await call(30000002, 'POST', '/candidates/40000001/followups', body)).status, 400)
})
