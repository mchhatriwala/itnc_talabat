import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateSignedCookie } from 'hono/cookie'
import { createApp } from '../src/app.js'

const members = {
  30000001: { its: 30000001, name: 'Mudaresat', role: 'mudaresat', isActive: true },
  30000002: { its: 30000002, name: 'Counselor', role: 'counselor', isActive: true },
  30000003: { its: 30000003, name: 'Admin', role: 'admin', isActive: true },
}

function setup() {
  const candidate = {
    its: 40000001, nameEn: 'Amina', registeredByIts: 30000001, memberIts: 30000002,
    reviewStatus: 2, mmStatus: 'Available', dateCreated: '2026-12-01T10:00:00.000Z',
  }
  const updates = [{
    id: 12, dateCreated: '2026-12-03T10:00:00.000Z', memberIts: 30000002, memberName: 'Counselor',
    changes: { about: { old: null, new: 'Ready' }, member_ITS: { old: null, new: 30000002 } },
  }]
  const app = createApp({
    sessionSecret: 'test-secret',
    findMember: async its => members[its] ?? null,
    findCandidate: async (its, scope) => (
      its === candidate.its
      && (scope.registeredByIts === undefined || candidate.registeredByIts === scope.registeredByIts)
      && (scope.memberIts === undefined || candidate.memberIts === scope.memberIts)
        ? candidate : null
    ),
    listFollowups: async () => [],
    listMatchmaking: async () => [],
    listProfileUpdates: async () => updates,
  })
  return async (member, path) => {
    const cookie = await generateSignedCookie('session', `${member}:${Date.now() + 60_000}`, 'test-secret')
    return app.request(`/api${path}`, { headers: { Cookie: cookie.split(';')[0] } })
  }
}

test('counselors and admins see candidate activity newest first', async () => {
  const call = setup()
  const activity = [
    {
      id: 12, type: 'updated', dateCreated: '2026-12-03T10:00:00.000Z', memberIts: 30000002, memberName: 'Counselor',
      changes: { about: { old: null, new: 'Ready' }, memberIts: { old: null, new: 30000002 } },
    },
    { id: 'registered-40000001', type: 'registered', dateCreated: '2026-12-01T10:00:00.000Z', memberIts: 30000001 },
  ]
  assert.deepEqual((await (await call(30000002, '/candidates/40000001')).json()).candidate.activity, activity)
  assert.deepEqual((await (await call(30000003, '/candidates/40000001')).json()).candidate.activity, activity)
})

test('mudaresat candidate detail omits activity history', async () => {
  const call = setup()
  const candidate = (await (await call(30000001, '/candidates/40000001')).json()).candidate
  assert.equal('activity' in candidate, false)
})

test('review changes are recorded in activity', async () => {
  const candidate = {
    its: 40000001, nameEn: 'Amina', registeredByIts: 30000001, memberIts: null,
    reviewStatus: 0, dateCreated: '2026-12-01T10:00:00.000Z',
  }
  const updates = []
  const members = {
    30000001: { its: 30000001, name: 'Mudaresat', role: 'mudaresat', isActive: true },
    30000003: { its: 30000003, name: 'Admin', role: 'admin', isActive: true },
  }
  const app = createApp({
    sessionSecret: 'test-secret',
    findMember: async its => members[its] ?? null,
    findCandidate: async () => candidate,
    listFollowups: async () => [],
    listMatchmaking: async () => [],
    listProfileUpdates: async () => updates,
    updateCandidate: async (_its, _scope, fields) => { Object.assign(candidate, fields); return true },
    createProfileUpdate: async update => {
      updates.unshift({
        id: updates.length + 1, dateCreated: '2026-12-04T10:00:00.000Z',
        memberIts: update.editorIts, memberName: 'Admin', changes: update.changes,
      })
    },
  })
  const cookie = await generateSignedCookie('session', `30000003:${Date.now() + 60_000}`, 'test-secret')
  const response = await app.request('/api/candidates/40000001/return', {
    method: 'POST',
    headers: { Cookie: cookie.split(';')[0], 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Add qualification' }),
  })
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).candidate.activity[0].changes, {
    reviewStatus: { old: 'pending', new: 'returned' },
    returnReason: { old: null, new: 'Add qualification' },
  })
})
