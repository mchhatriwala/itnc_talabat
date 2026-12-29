import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateSignedCookie } from 'hono/cookie'
import { createApp } from '../src/app.js'

const members = {
  30000002: { its: 30000002, name: 'Counselor', role: 'counselor', isActive: true },
  30000003: { its: 30000003, name: 'Admin', role: 'admin', isActive: true },
  30000004: { its: 30000004, name: 'Super', role: 'super_admin', isActive: true },
}

const report = {
  from: null, to: null,
  totals: { candidates: 2, talabat: 1, talebaat: 1, unspecified: 0 },
  review: { pending: 1, returned: 0, approved: 1 },
  matchmaking: [{ status: 'Available', candidates: 1 }, { status: 'None', candidates: 1 }],
  handled: [{ its: 30000002, name: 'Counselor', candidates: 1 }],
  activity: [{ its: 30000002, name: 'Counselor', registrations: 1, followups: 2, matchmaking: 1, profileUpdates: 0 }],
}

function setup() {
  const calls = []
  const app = createApp({
    sessionSecret: 'test-secret',
    findMember: async its => members[its] ?? null,
    readReport: async filter => {
      calls.push(filter)
      return { ...report, from: filter.from ?? null, to: filter.to ?? null }
    },
  })
  return {
    calls,
    call: async (member, path) => {
      const cookie = await generateSignedCookie('session', `${member}:${Date.now() + 60_000}`, 'test-secret')
      return app.request(`/api${path}`, { headers: { Cookie: cookie.split(';')[0] } })
    },
  }
}

test('super admin can generate a report', async () => {
  const { call, calls } = setup()
  const response = await call(30000004, '/reports?from=2026-01-01&to=2026-12-31&gender=1&reviewStatus=approved&matchStatus=1&watan=Surat&memberIts=30000002')
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).report, { ...report, from: '2026-01-01', to: '2026-12-31' })
  assert.deepEqual(calls, [{
    from: '2026-01-01', to: '2026-12-31', gender: 1, reviewStatus: 2,
    matchStatus: 1, watan: 'Surat', memberIts: 30000002,
  }])
})

test('reports are limited to super admins and valid filters', async () => {
  const { call } = setup()
  assert.equal((await call(30000002, '/reports')).status, 403)
  assert.equal((await call(30000003, '/reports')).status, 403)
  assert.equal((await call(30000004, '/reports?from=2026-13-01')).status, 400)
  assert.equal((await call(30000004, '/reports?gender=2')).status, 400)
  assert.equal((await call(30000004, '/reports?reviewStatus=unknown')).status, 400)
  assert.equal((await call(30000004, '/reports?matchStatus=Introduced')).status, 400)
  assert.equal((await call(30000004, '/reports?matchStatus=6')).status, 400)
  assert.equal((await call(30000004, '/reports?memberIts=12')).status, 400)
  assert.equal((await call(30000004, '/reports')).status, 200)
})
