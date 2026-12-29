import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchMumin } from '../src/its.js'

const record = {
  MuminId: '40000001', FullNameEN: 'Amina Test', FullNameAR: 'أمينة', DateOfBirth: '2000-06-15T00:00:00+05:30',
  Gender: 'F', Height: '64', MaritalStatus: 'Single', Address: '1 Test Road', JamaatId: '1825', Jamaat: 'Test Jamaat',
  Watan: 'Surat', Mobile: '+910000000000', Landline: '', Email: 'amina@example.test', WhatsApp: '',
}

const serve = (t, status, body) => t.mock.method(globalThis, 'fetch', async url => {
  const { origin, pathname, searchParams } = new URL(url)
  assert.equal(origin + pathname, 'https://api2.attaiseerulburhani.com/its/')
  assert.deepEqual(Object.fromEntries(searchParams), { data: 'itsdata', id: '40000001', key: 'test-key' })
  return Response.json(body, { status })
})

test('fetchMumin maps an ITS record onto mumin fields', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-14T12:00:00Z') })
  serve(t, 200, { status: 'OK', data: record })

  assert.deepEqual(await fetchMumin(40000001, 'test-key'), {
    its: 40000001, nameEn: 'Amina Test', nameAr: 'أمينة', age: 25, gender: 1, height: 64, maritalStatus: 'Single',
    jamaatId: 1825, jamaat: 'Test Jamaat', address: '1 Test Road', watan: 'Surat', phone: '+910000000000',
    email: 'amina@example.test', whatsapp: null,
  })
})

test('fetchMumin returns null for unknown or invalid ITS IDs', async t => {
  const fetch = serve(t, 404, { status: 'EMPTY_RESULT', data: '40000001' })
  assert.equal(await fetchMumin(40000001, 'test-key'), null)

  fetch.mock.mockImplementation(async () => Response.json({ status: 'MALFORMED_ITS_ID', data: '40000001' }, { status: 422 }))
  assert.equal(await fetchMumin(40000001, 'test-key'), null)
})

test('fetchMumin fails when the ITS API is unavailable', async t => {
  serve(t, 403, { message: 'Forbidden' })
  await assert.rejects(fetchMumin(40000001, 'test-key'), { code: 'its_unavailable' })
})
