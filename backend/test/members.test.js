import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateSignedCookie } from 'hono/cookie'
import { createApp } from '../src/app.js'

const members = {
  30000001: { its: 30000001, name: 'Mudaresat', role: 'mudaresat', isActive: true, phone: '111', email: 'm@x' },
  30000002: { its: 30000002, name: 'Counselor', role: 'counselor', isActive: true, phone: '222', email: 'c@x' },
  30000003: { its: 30000003, name: 'Admin', role: 'admin', isActive: true, phone: '333', email: 'a@x' },
  30000004: { its: 30000004, name: 'Super', role: 'super_admin', isActive: true, phone: null, email: null },
  30000005: { its: 30000005, name: 'Inactive', role: 'counselor', isActive: false, phone: null, email: null },
}

function setup() {
  const store = new Map(Object.values(members).map(member => [member.its, { ...member, passwordHash: 'hash' }]))
  const app = createApp({
    sessionSecret: 'test-secret',
    findMember: async its => store.get(its) ?? null,
    listMembers: async ({ search } = {}) => [...store.values()]
      .filter(member => !search || member.name.includes(search) || String(member.its).includes(search))
      .map(({ passwordHash, ...member }) => member),
    createMember: async (mumin, fields) => {
      if (store.has(mumin.its)) return false
      store.set(mumin.its, { its: mumin.its, name: mumin.nameEn, phone: mumin.phone ?? null, email: mumin.email ?? null, isActive: true, ...fields })
      return true
    },
    updateMember: async (its, fields) => {
      const member = store.get(its)
      if (!member) return false
      Object.assign(member, fields)
      return true
    },
    readMember: async its => {
      const member = store.get(its)
      if (!member) return null
      const { passwordHash, ...listed } = member
      return listed
    },
    fetchMumin: async its => {
      if (its === 49999999) throw Object.assign(new Error('down'), { code: 'its_unavailable' })
      return its === 40000009 ? null : { its, nameEn: 'New Person', phone: '444', email: 'n@x' }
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

test('counselors and admins can list members without passwords', async () => {
  const call = setup()
  const listed = await call(30000002, 'GET', '/members')
  assert.equal(listed.status, 200)
  const { members: rows } = await listed.json()
  assert.equal(rows.some(member => member.passwordHash), false)
  const everyone = (await (await call(30000004, 'GET', '/members')).json()).members
  assert.deepEqual(everyone.find(member => member.its === 30000002), {
    its: 30000002, name: 'Counselor', role: 'counselor', isActive: true, phone: '222', email: 'c@x',
  })
  assert.equal((await call(30000001, 'GET', '/members')).status, 403)
  assert.deepEqual((await (await call(30000003, 'GET', '/members?q=Inactive')).json()).members.map(member => member.its), [30000005])
})

test('each role sees only its permitted members in the directory', async () => {
  const call = setup()
  const listed = async (member, query = '') => (await (await call(member, 'GET', `/members${query}`)).json()).members.map(row => row.its)

  assert.deepEqual(await listed(30000002), [30000005])
  assert.deepEqual(await listed(30000002, '?q=Admin'), [])
  assert.deepEqual(await listed(30000003), [30000001, 30000002, 30000003, 30000005])
  assert.deepEqual(await listed(30000004), [30000001, 30000002, 30000003, 30000004, 30000005])
})

test('admins can add a member from ITS details', async () => {
  const call = setup()
  assert.equal((await call(30000002, 'GET', '/members/lookup/40000001')).status, 403)
  const lookup = await call(30000003, 'GET', '/members/lookup/40000001')
  assert.equal(lookup.status, 200)
  assert.equal((await lookup.json()).mumin.nameEn, 'New Person')

  const created = await call(30000003, 'POST', '/members', { its: 40000001, role: 'counselor', password: 'secret' })
  assert.equal(created.status, 201)
  assert.deepEqual((await created.json()).member, {
    its: 40000001, name: 'New Person', role: 'counselor', isActive: true, phone: '444', email: 'n@x',
  })
  assert.equal((await call(30000003, 'GET', '/members/lookup/40000001')).status, 409)
  assert.equal((await call(30000003, 'POST', '/members', { its: 40000001, role: 'counselor', password: 'secret' })).status, 409)
})

test('member creation respects role limits and ITS lookup errors', async () => {
  const call = setup()
  assert.equal((await call(30000002, 'POST', '/members', { its: 40000002, role: 'counselor', password: 'secret' })).status, 403)
  assert.equal((await call(30000003, 'POST', '/members', { its: 40000002, role: 'admin', password: 'secret' })).status, 403)
  assert.equal((await call(30000004, 'POST', '/members', { its: 40000002, role: 'admin', password: 'secret' })).status, 201)
  assert.equal((await call(30000004, 'POST', '/members', { its: 40000003, role: 'super_admin', password: 'secret' })).status, 403)
  assert.equal((await call(30000003, 'POST', '/members', { its: 40000009, role: 'counselor', password: 'secret' })).status, 404)
  assert.equal((await call(30000003, 'POST', '/members', { its: 49999999, role: 'counselor', password: 'secret' })).status, 502)
  assert.equal((await call(30000003, 'POST', '/members', { its: 40000004, role: 'counselor', password: '' })).status, 400)
})

test('admins can deactivate regular members and super admins can deactivate admins', async () => {
  const call = setup()
  assert.equal((await call(30000002, 'PATCH', '/members/30000005', { isActive: true })).status, 403)
  const deactivated = await call(30000003, 'PATCH', '/members/30000002', { isActive: false })
  assert.equal(deactivated.status, 200)
  assert.equal((await deactivated.json()).member.isActive, false)

  assert.equal((await call(30000003, 'PATCH', '/members/30000003', { isActive: false })).status, 403)
  assert.equal((await call(30000003, 'PATCH', '/members/30000004', { isActive: false })).status, 403)
  assert.equal((await call(30000004, 'PATCH', '/members/30000003', { isActive: false })).status, 200)
  assert.equal((await call(30000004, 'PATCH', '/members/30000004', { isActive: false })).status, 403)
  assert.equal((await call(30000004, 'PATCH', '/members/39999999', { isActive: false })).status, 404)
  assert.equal((await call(30000004, 'PATCH', '/members/30000002', { isActive: false, password: 'x' })).status, 400)
})
