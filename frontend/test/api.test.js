import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addFollowup, addMatchmaking, approveCandidate, assignCandidate, createCandidate, createMember, currentMember, getReport, listCandidates, listMatchCandidates, listMembers, login, logout, lookupMember, returnCandidate, updateCandidate, updateMember } from '../src/api.js'

const member = { its: 30471001, name: 'Sana Ali', role: 'super_admin' }
const error = (status, message) => Response.json({ error: { code: 'x', message } }, { status })

const serve = (t, handler) => t.mock.method(globalThis, 'fetch', async (path, init = {}) => handler(path, init))

test('login sends the ITS ID as a number and returns the member', async t => {
  serve(t, (path, { method, headers, body }) => {
    assert.equal(path, '/api/auth/login')
    assert.equal(method, 'POST')
    assert.equal(headers['Content-Type'], 'application/json')
    assert.deepEqual(JSON.parse(body), { its: 30471001, password: 'secret' })
    return Response.json({ member })
  })

  assert.deepEqual(await login('30471001', 'secret'), { its: 30471001, name: 'Sana Ali', role: 'Super Admin' })
})

test('login surfaces the API error message', async t => {
  serve(t, () => error(401, 'Your login details are incorrect.'))
  await assert.rejects(login('30471001', 'wrong'), { message: 'Your login details are incorrect.' })
})

test('an unreachable API gives a readable error', async t => {
  serve(t, () => { throw new TypeError('fetch failed') })
  await assert.rejects(login('30471001', 'secret'), { message: 'Cannot reach the server. Please try again.' })
})

test('currentMember returns the signed-in member or null', async t => {
  const fetch = serve(t, () => Response.json({ member }))
  assert.equal((await currentMember()).role, 'Super Admin')

  fetch.mock.mockImplementation(async () => error(401, 'Please log in again.'))
  assert.equal(await currentMember(), null)
})

test('logout posts to the API', async t => {
  serve(t, (path, { method, headers }) => {
    assert.equal(path, '/api/auth/logout')
    assert.equal(method, 'POST')
    assert.equal(headers['Content-Type'], 'application/json')
    return new Response(null, { status: 204 })
  })
  await logout()
})

test('candidate requests use the candidate API', async t => {
  const calls = []
  serve(t, (path, { method = 'GET', body } = {}) => {
    calls.push([method, path, body && JSON.parse(body)])
    return Response.json({ candidates: [{ its: 40000001 }], candidate: { its: 40000001 } })
  })

  assert.deepEqual(await listCandidates(), [{ its: 40000001 }])
  await createCandidate(40000001, { branch: 'North' })
  await updateCandidate(40000001, { about: 'Hi' })
  await approveCandidate(40000001, 30000002)
  await returnCandidate(40000001, 'Add hobbies')
  await assignCandidate(40000001, 30000005)

  assert.deepEqual(calls, [
    ['GET', '/api/candidates', undefined],
    ['POST', '/api/candidates', { its: 40000001, branch: 'North' }],
    ['PATCH', '/api/candidates/40000001', { about: 'Hi' }],
    ['POST', '/api/candidates/40000001/approve', { counselorIts: 30000002 }],
    ['POST', '/api/candidates/40000001/return', { reason: 'Add hobbies' }],
    ['POST', '/api/candidates/40000001/assign', { counselorIts: 30000005 }],
  ])
})

test('addFollowup posts a follow-up entry', async t => {
  serve(t, (path, { method, body }) => {
    assert.equal(path, '/api/candidates/40000001/followups')
    assert.equal(method, 'POST')
    assert.deepEqual(JSON.parse(body), { conversation: 'Spoke today' })
    return Response.json({ followup: { id: 1, conversation: 'Spoke today' } }, { status: 201 })
  })
  assert.deepEqual(await addFollowup(40000001, { conversation: 'Spoke today' }), { id: 1, conversation: 'Spoke today' })
})

test('matchmaking requests use the matchmaking API', async t => {
  const calls = []
  serve(t, (path, { method = 'GET', body } = {}) => {
    calls.push([method, path, body && JSON.parse(body)])
    return Response.json({ candidates: [{ its: 40000002 }], matchmaking: { id: 1, status: 1 } }, { status: method === 'POST' ? 201 : 200 })
  })
  assert.deepEqual(await listMatchCandidates(), [{ its: 40000002 }])
  assert.deepEqual(await addMatchmaking(40000001, { toIts: 40000002, status: 1 }), { id: 1, status: 1 })
  assert.deepEqual(calls, [
    ['GET', '/api/match-candidates', undefined],
    ['POST', '/api/candidates/40000001/matchmaking', { toIts: 40000002, status: 1 }],
  ])
})

test('member requests use the member API', async t => {
  const calls = []
  serve(t, (path, { method = 'GET', body } = {}) => {
    calls.push([method, path, body && JSON.parse(body)])
    return Response.json({
      members: [{ its: 30000002, role: 'counselor' }],
      mumin: { its: 40000001, nameEn: 'New Person' },
      member: { its: 40000001, role: 'counselor', isActive: method !== 'PATCH' },
    }, { status: method === 'POST' ? 201 : 200 })
  })
  assert.deepEqual(await listMembers(), [{ its: 30000002, role: 'Counselor' }])
  assert.deepEqual(await lookupMember(40000001), { its: 40000001, nameEn: 'New Person' })
  assert.deepEqual(await createMember({ its: 40000001, role: 'counselor', password: 'secret' }), { its: 40000001, role: 'Counselor', isActive: true })
  assert.deepEqual(await updateMember(40000001, { isActive: false }), { its: 40000001, role: 'Counselor', isActive: false })
  assert.deepEqual(calls, [
    ['GET', '/api/members', undefined],
    ['GET', '/api/members/lookup/40000001', undefined],
    ['POST', '/api/members', { its: 40000001, role: 'counselor', password: 'secret' }],
    ['PATCH', '/api/members/40000001', { isActive: false }],
  ])
})

test('getReport requests the reports API with filters', async t => {
  serve(t, (path, { method = 'GET' } = {}) => {
    assert.equal(path, '/api/reports?from=2026-01-01&gender=1')
    assert.equal(method, 'GET')
    return Response.json({ report: { totals: { candidates: 1 } } })
  })
  assert.deepEqual(await getReport({ from: '2026-01-01', gender: '1', to: '' }), { totals: { candidates: 1 } })
})
