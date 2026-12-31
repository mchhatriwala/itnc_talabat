import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connect, createCandidate, createFollowup, createMatchmaking, createMember, createProfileUpdate, findCandidate, findMember, listCandidates, listCounselors, listFollowups, listMatchCandidates, listMatchmaking, listMembers, listProfileUpdates, readMember, readReport, searchMatchCandidates, updateCandidate, updateMember } from '../src/db.js'

const url = process.env.DATABASE_URL

test('findMember reads a member from MySQL', { skip: !url }, async t => {
  const db = await connect(url)
  t.after(() => db.end())
  await db.beginTransaction()
  await db.execute(`INSERT INTO mumin (ITS, name_en) VALUES
    (99999901, 'Test Member'), (99999902, 'Unset Member'), (99999903, 'Inactive Member')`)
  await db.execute(`INSERT INTO member (ITS, role, is_active, password_hash) VALUES
    (99999901, 'counselor', 1, 'hash-1'), (99999902, 'admin', NULL, 'hash-2'), (99999903, 'admin', 0, 'hash-3')`)

  assert.deepEqual(await findMember(db, 99999901), {
    its: 99999901, name: 'Test Member', role: 'counselor', isActive: true, passwordHash: 'hash-1',
  })
  assert.equal((await findMember(db, 99999902)).isActive, false)
  assert.equal((await findMember(db, 99999903)).isActive, false)
  assert.equal(await findMember(db, 99999904), null)
})

test('candidates are read from MySQL within a scope', { skip: !url }, async t => {
  const db = await connect(url)
  t.after(() => db.end())
  await db.beginTransaction()
  await db.execute(`INSERT INTO _jamaat (jamaat_id, jamaat, jamiyat) VALUES (65000, 'Test Jamaat', 'Test Jamiyat')`)
  await db.execute(`INSERT INTO mumin (ITS, name_en, age, gender, jamaat_id, watan) VALUES
    (99999911, 'Registrar', NULL, NULL, NULL, NULL), (99999912, 'Counselor', NULL, NULL, NULL, NULL),
    (99999913, 'Zed Candidate', 24, 1, 65000, 'Testville'), (99999914, 'Yan Candidate', 27, 0, NULL, NULL)`)
  await db.execute(`INSERT INTO member (ITS, role, is_active, password_hash) VALUES
    (99999911, 'mudaresat', 1, 'hash'), (99999912, 'counselor', 1, 'hash')`)
  await db.execute(`INSERT INTO candidate (ITS, member_ITS, registered_byITS, reg_status, mm_status, branch, about) VALUES
    (99999913, 99999912, 99999911, 2, 'Available', 'North', 'About Zed'), (99999914, NULL, 99999912, 0, 'Available', NULL, NULL)`)

  const ids = async filter => (await listCandidates(db, filter)).map(candidate => candidate.its)
  assert.deepEqual(await ids({ registeredByIts: 99999911 }), [99999913])
  assert.deepEqual(await ids({ memberIts: 99999912 }), [99999913])
  assert.deepEqual(await ids({ registeredByIts: 99999912, reviewStatus: 0 }), [99999914])
  assert.deepEqual(await ids({ registeredByIts: 99999912, reviewStatus: 2 }), [])
  assert.deepEqual(await ids({ registeredByIts: 99999911, search: 'zed' }), [99999913])
  assert.deepEqual(await ids({ registeredByIts: 99999911, search: '99999913' }), [99999913])
  assert.deepEqual(await ids({ registeredByIts: 99999911, search: '%' }), [])

  const [summary] = await listCandidates(db, { registeredByIts: 99999911 })
  assert.deepEqual({ ...summary, dateCreated: undefined, lastUpdated: undefined }, {
    its: 99999913, nameEn: 'Zed Candidate', nameAr: null, age: 24, gender: 1, watan: 'Testville',
    branch: 'North', reviewStatus: 2, mmStatus: 'Available', memberIts: 99999912, registeredByIts: 99999911,
    dateCreated: undefined, lastUpdated: undefined, memberName: 'Counselor', incomingMeeting: false,
  })
  assert.ok(summary.dateCreated instanceof Date)
  assert.ok(summary.lastUpdated instanceof Date)

  const detail = await findCandidate(db, 99999913, { memberIts: 99999912 })
  assert.equal(detail.jamaat, 'Test Jamaat')
  assert.equal(detail.about, 'About Zed')
  assert.equal(detail.mmStatus, 'Available')
  assert.equal(detail.memberName, 'Counselor')

  const counselors = (await listCounselors(db)).filter(counselor => counselor.its > 99999900)
  assert.deepEqual(counselors, [{ its: 99999912, name: 'Counselor' }])
  assert.equal(await findCandidate(db, 99999914, { memberIts: 99999912 }), null)
})

test('match search in MySQL returns only candidates assigned to another member', { skip: !url }, async t => {
  const db = await connect(url)
  t.after(() => db.end())
  await db.beginTransaction()
  await db.execute(`INSERT INTO mumin (ITS, name_en) VALUES
    (99999941, 'Searcher'), (99999942, 'Other Counselor'),
    (99999943, 'Mine'), (99999944, 'Theirs'), (99999945, 'Unassigned')`)
  await db.execute(`INSERT INTO member (ITS, role, is_active, password_hash) VALUES
    (99999941, 'counselor', 1, 'hash'), (99999942, 'counselor', 1, 'hash')`)
  await db.execute(`INSERT INTO candidate (ITS, member_ITS, registered_byITS, reg_status, branch) VALUES
    (99999943, 99999941, 99999941, 2, 'SearchTestBranch'),
    (99999944, 99999942, 99999941, 2, 'SearchTestBranch'),
    (99999945, NULL, 99999941, 0, 'SearchTestBranch')`)

  const results = await searchMatchCandidates(db, { excludeMemberIts: 99999941, branch: 'SearchTestBranch' })
  assert.deepEqual(results.map(candidate => candidate.its), [99999944])
  const all = await searchMatchCandidates(db, { branch: 'SearchTestBranch' })
  assert.deepEqual(all.map(candidate => candidate.its), [99999943, 99999944])
})

test('candidates are created and updated in MySQL', { skip: !url }, async t => {
  const db = await connect(url)
  t.after(async () => {
    await db.execute('DELETE FROM candidate WHERE ITS = 99999922')
    await db.execute('DELETE FROM member WHERE ITS = 99999921')
    await db.execute('DELETE FROM mumin WHERE ITS IN (99999921, 99999922)')
    await db.execute('DELETE FROM _jamaat WHERE jamaat_id = 65001')
    await db.end()
  })
  await db.execute(`INSERT INTO mumin (ITS, name_en) VALUES (99999921, 'Registrar')`)
  await db.execute(`INSERT INTO member (ITS, role, is_active, password_hash) VALUES (99999921, 'admin', 1, 'hash')`)

  const mumin = {
    its: 99999922, nameEn: 'New Person', nameAr: null, age: 25, gender: 1, height: 64, maritalStatus: 'Single',
    jamaatId: 65001, jamaat: 'Test Jamaat', address: 'Road', watan: 'Surat', phone: null, email: null, whatsapp: null,
  }
  assert.equal(await createCandidate(db, mumin, { registeredByIts: 99999921, branch: 'North', darajah: 3 }), true)
  assert.equal(await createCandidate(db, mumin, { registeredByIts: 99999921 }), false)

  const created = await findCandidate(db, 99999922, {})
  assert.equal(created.jamaat, 'Test Jamaat')
  assert.equal(created.gender, 1)
  assert.equal(created.branch, 'North')
  assert.equal(created.reviewStatus, 0)
  assert.equal(created.mmStatus, 'Available')
  assert.equal(created.registeredByIts, 99999921)

  assert.equal(await updateCandidate(db, 99999922, { memberIts: 99999921 }, { about: 'No' }, 99999921), false)
  const scope = { registeredByIts: 99999921 }
  assert.equal(await updateCandidate(db, 99999922, scope, { about: 'Hello', spousePreferences: 'Kind' }, 99999921), true)
  assert.equal(await updateCandidate(db, 99999922, scope, { about: 'Hello' }, 99999921), true)

  const updated = await findCandidate(db, 99999922, {})
  assert.equal(updated.about, 'Hello')
  assert.equal(updated.spousePreferences, 'Kind')
  assert.equal(updated.branch, 'North')

  const approval = { reviewStatus: 2, memberIts: 99999921 }
  assert.equal(await updateCandidate(db, 99999922, { reviewStatus: 0 }, approval, 99999921), true)
  assert.equal(await updateCandidate(db, 99999922, { reviewStatus: 0 }, approval, 99999921), false)
  assert.equal((await findCandidate(db, 99999922, {})).memberIts, 99999921)

  const [history] = await db.execute('SELECT updated_byITS FROM profile_update WHERE candidate_ITS = 99999922')
  assert.deepEqual(history.map(row => row.updated_byITS), [99999921, 99999921])
})

test('follow-ups are stored in MySQL as history', { skip: !url }, async t => {
  const db = await connect(url)
  t.after(async () => {
    await db.execute('DELETE FROM followup WHERE candidate_ITS = 99999932')
    await db.execute('DELETE FROM candidate WHERE ITS = 99999932')
    await db.execute('DELETE FROM member WHERE ITS = 99999931')
    await db.execute('DELETE FROM mumin WHERE ITS IN (99999931, 99999932)')
    await db.end()
  })
  await db.execute(`INSERT INTO mumin (ITS, name_en) VALUES (99999931, 'Counselor'), (99999932, 'Candidate')`)
  await db.execute(`INSERT INTO member (ITS, role, is_active, password_hash) VALUES (99999931, 'counselor', 1, 'hash')`)
  await db.execute(`INSERT INTO candidate (ITS, member_ITS, registered_byITS) VALUES (99999932, 99999931, 99999931)`)

  const first = await createFollowup(db, {
    candidateIts: 99999932, memberIts: 99999931, conversation: 'First', communication: 'Phone',
    newChallenge: null, mindset: null, preferredIts: null,
  })
  await createFollowup(db, {
    candidateIts: 99999932, memberIts: 99999931, conversation: 'Second', communication: null,
    newChallenge: null, mindset: 'Ready', preferredIts: 99999932,
  })

  const history = await listFollowups(db, 99999932)
  assert.equal(first.conversation, 'First')
  assert.equal(first.memberIts, 99999931)
  assert.deepEqual(history.map(item => item.conversation), ['Second', 'First'])
  assert.equal(history[0].preferredIts, 99999932)
})

test('matchmaking records are stored in MySQL as history', { skip: !url }, async t => {
  const db = await connect(url)
  t.after(async () => {
    await db.execute('DELETE FROM matchmaking WHERE from_candidate_ITS IN (99999962, 99999963) OR to_candidate_ITS IN (99999962, 99999963)')
    await db.execute('DELETE FROM candidate WHERE ITS IN (99999962, 99999963)')
    await db.execute('DELETE FROM member WHERE ITS = 99999961')
    await db.execute('DELETE FROM mumin WHERE ITS IN (99999961, 99999962, 99999963)')
    await db.end()
  })
  await db.execute(`INSERT INTO mumin (ITS, name_en, gender) VALUES (99999961, 'Counselor', 0), (99999962, 'Amina', 1), (99999963, 'Yusuf', 0)`)
  await db.execute(`INSERT INTO member (ITS, role, is_active, password_hash) VALUES (99999961, 'counselor', 1, 'hash')`)
  await db.execute(`INSERT INTO candidate (ITS, member_ITS, registered_byITS) VALUES (99999962, 99999961, 99999961), (99999963, 99999961, 99999961)`)

  const first = await createMatchmaking(db, {
    fromCandidateIts: 99999962, fromMemberIts: 99999961, toCandidateIts: 99999963, toMemberIts: 99999961, status: 2,
  })
  assert.equal((await findCandidate(db, 99999962, {})).mmStatus, 'Available')
  assert.equal((await findCandidate(db, 99999963, {})).mmStatus, 'Available')
  await createMatchmaking(db, {
    fromCandidateIts: 99999962, fromMemberIts: 99999961, toCandidateIts: 99999963, toMemberIts: 99999961, status: 3,
  })
  await createMatchmaking(db, {
    fromCandidateIts: 99999963, fromMemberIts: 99999961, toCandidateIts: 99999962, toMemberIts: 99999961, status: 4,
  })

  const history = await listMatchmaking(db, 99999963)
  const partners = (await listMatchCandidates(db)).filter(candidate => candidate.its > 99999960)
  assert.equal(first.status, 2)
  assert.equal(first.fromMemberIts, 99999961)
  assert.deepEqual(history.map(item => item.status), [4, 3, 2])
  assert.equal((await findCandidate(db, 99999962, {})).mmStatus, 'Not Available')
  assert.equal((await findCandidate(db, 99999963, {})).mmStatus, 'Not Available')
  assert.deepEqual(partners.map(item => item.its), [99999962, 99999963])
})

test('members are listed, created, and deactivated in MySQL', { skip: !url }, async t => {
  const db = await connect(url)
  t.after(async () => {
    await db.execute('DELETE FROM member WHERE ITS IN (99999971, 99999972)')
    await db.execute('DELETE FROM mumin WHERE ITS IN (99999971, 99999972)')
    await db.end()
  })
  const mumin = {
    its: 99999972, nameEn: 'New Member', nameAr: null, age: null, gender: null, height: null, maritalStatus: null,
    jamaatId: null, jamaat: null, address: null, watan: null, phone: '555', email: 'new@x', whatsapp: null,
  }
  await db.execute(`INSERT INTO mumin (ITS, name_en, phone, email) VALUES (99999971, 'Listed Member', '111', 'listed@x')`)
  await db.execute(`INSERT INTO member (ITS, role, is_active, password_hash) VALUES (99999971, 'counselor', 1, 'hash')`)

  assert.equal(await createMember(db, mumin, { role: 'mudaresat', passwordHash: 'hash-2' }), true)
  assert.equal(await createMember(db, mumin, { role: 'mudaresat', passwordHash: 'hash-2' }), false)
  assert.deepEqual(await readMember(db, 99999972), {
    its: 99999972, name: 'New Member', role: 'mudaresat', isActive: true, phone: '555', email: 'new@x',
  })

  const listed = (await listMembers(db, { search: 'Listed' })).filter(member => member.its > 99999970)
  assert.deepEqual(listed, [{ its: 99999971, name: 'Listed Member', role: 'counselor', isActive: true, phone: '111', email: 'listed@x' }])
  assert.equal(await updateMember(db, 99999971, { isActive: false }), true)
  assert.equal((await readMember(db, 99999971)).isActive, false)
  assert.equal((await findMember(db, 99999971)).isActive, false)
})

test('reports count candidates and member activity in MySQL', { skip: !url }, async t => {
  const db = await connect(url)
  t.after(async () => {
    await db.execute('DELETE FROM followup WHERE candidate_ITS IN (99999982, 99999983)')
    await db.execute('DELETE FROM matchmaking WHERE from_candidate_ITS IN (99999982, 99999983) OR to_candidate_ITS IN (99999982, 99999983)')
    await db.execute('DELETE FROM candidate WHERE ITS IN (99999982, 99999983)')
    await db.execute('DELETE FROM member WHERE ITS = 99999981')
    await db.execute('DELETE FROM mumin WHERE ITS IN (99999981, 99999982, 99999983)')
    await db.end()
  })
  await db.execute(`INSERT INTO mumin (ITS, name_en, gender, watan) VALUES
    (99999981, 'Counselor', 0, NULL), (99999982, 'Yusuf', 0, 'Surat'), (99999983, 'Amina', 1, 'Surat')`)
  await db.execute(`INSERT INTO member (ITS, role, is_active, password_hash) VALUES (99999981, 'counselor', 1, 'hash')`)
  await db.execute(`INSERT INTO candidate (ITS, member_ITS, registered_byITS, reg_status) VALUES
    (99999982, 99999981, 99999981, 2), (99999983, 99999981, 99999981, 0)`)
  await db.execute(`INSERT INTO followup (candidate_ITS, changes_madebyITS, conversation) VALUES (99999982, 99999981, 'Called')`)
  await createMatchmaking(db, {
    fromCandidateIts: 99999982, fromMemberIts: 99999981, toCandidateIts: 99999983, toMemberIts: 99999981, status: 2,
  })

  const report = await readReport(db, { memberIts: 99999981, watan: 'Surat' })
  assert.deepEqual(report.totals, { candidates: 2, talabat: 1, talebaat: 1, unspecified: 0 })
  assert.deepEqual(report.review, { pending: 1, returned: 0, approved: 1 })
  assert.deepEqual(report.matchmaking, [{ status: 'Shortlisted', candidates: 2 }])
  assert.deepEqual(report.handled, [{ its: 99999981, name: 'Counselor', candidates: 2 }])
  const activity = report.activity.find(item => item.its === 99999981)
  assert.equal(activity.registrations, 2)
  assert.equal(activity.followups, 1)
  assert.equal(activity.matchmaking, 1)

  const talebaat = await readReport(db, { memberIts: 99999981, gender: 1 })
  assert.equal(talebaat.totals.candidates, 1)
  assert.equal(talebaat.totals.talebaat, 1)
})

test('profile updates are listed from MySQL as activity history', { skip: !url }, async t => {
  const db = await connect(url)
  t.after(async () => {
    await db.execute('DELETE FROM candidate WHERE ITS = 99999985')
    await db.execute('DELETE FROM member WHERE ITS = 99999984')
    await db.execute('DELETE FROM mumin WHERE ITS IN (99999984, 99999985)')
    await db.end()
  })
  await db.execute(`INSERT INTO mumin (ITS, name_en) VALUES (99999984, 'Editor'), (99999985, 'Amina')`)
  await db.execute(`INSERT INTO member (ITS, role, is_active, password_hash) VALUES (99999984, 'counselor', 1, 'hash')`)
  await db.execute(`INSERT INTO candidate (ITS, member_ITS, registered_byITS, about) VALUES (99999985, 99999984, 99999984, 'Old')`)
  assert.equal(await updateCandidate(db, 99999985, {}, { about: 'New' }, 99999984), true)
  await createProfileUpdate(db, {
    candidateIts: 99999985, memberIts: 99999984, editorIts: 99999984,
    changes: { review_status: { old: 0, new: 1 } },
  })

  const history = await listProfileUpdates(db, 99999985)
  assert.equal(history.length, 2)
  assert.deepEqual(history[0].changes, { review_status: { old: 0, new: 1 } })
  assert.deepEqual(history[1].changes.about, { old: 'Old', new: 'New' })
  assert.equal(history[0].memberIts, 99999984)
  assert.equal(history[0].memberName, 'Editor')
})
