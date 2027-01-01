import { createConnection } from 'mysql2/promise'
import { matchStatusName, mmStatusFor } from './matchStatus.js'

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '[::1]']

export const connect = url => {
  const isLocal = LOCAL_HOSTS.includes(new URL(url).hostname)
  return createConnection({
    uri: url,
    disableEval: true,
    allowPublicKeyRetrieval: isLocal,
    ssl: isLocal ? undefined : {},
  })
}

export async function findMember(db, its) {
  const [[member]] = await db.execute(
    `SELECT member.ITS AS its, COALESCE(name_en, name_ar) AS name, role,
            is_active + 0 AS isActive, password_hash AS passwordHash
     FROM member JOIN mumin USING (ITS)
     WHERE member.ITS = ?`,
    [its],
  )
  return member ? { ...member, isActive: Number(member.isActive) === 1 } : null
}

export async function listCounselors(db) {
  const [rows] = await db.execute(
    `SELECT member.ITS AS its, COALESCE(name_en, name_ar) AS name FROM member JOIN mumin USING (ITS)
     WHERE role = 'counselor' AND is_active = 1 ORDER BY name`,
  )
  return rows
}

const listedMember = row => ({ ...row, isActive: Number(row.isActive) === 1 })

const MEMBER_LIST = `SELECT member.ITS AS its, COALESCE(name_en, name_ar) AS name, role,
            is_active + 0 AS isActive, phone, email
     FROM member JOIN mumin USING (ITS)`

export async function readMember(db, its) {
  const [[member]] = await db.execute(`${MEMBER_LIST} WHERE member.ITS = ?`, [its])
  return member ? listedMember(member) : null
}

export async function listMembers(db, { search } = {}) {
  const params = []
  let where = ''
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`
    where = 'WHERE name_en LIKE ? OR name_ar LIKE ? OR member.ITS LIKE ?'
    params.push(pattern, pattern, pattern)
  }
  const [rows] = await db.execute(`${MEMBER_LIST} ${where} ORDER BY name, member.ITS`, params)
  return rows.map(listedMember)
}

export async function updateMember(db, its, { isActive }) {
  const [result] = await db.execute('UPDATE member SET is_active = ? WHERE ITS = ?', [isActive ? 1 : 0, its])
  return result.affectedRows > 0
}

const LAST_UPDATED = `GREATEST(
  c.date_created,
  COALESCE((SELECT MAX(p.date_created) FROM profile_update p WHERE p.candidate_ITS = c.ITS), c.date_created),
  COALESCE((SELECT MAX(f.date_created) FROM followup f WHERE f.candidate_ITS = c.ITS), c.date_created),
  COALESCE((SELECT MAX(mm.date_created) FROM matchmaking mm WHERE mm.from_candidate_ITS = c.ITS OR mm.to_candidate_ITS = c.ITS), c.date_created)
) AS lastUpdated`

const SUMMARY = `c.ITS AS its, m.name_en AS nameEn, m.name_ar AS nameAr, m.age, m.gender + 0 AS gender, m.watan,
  c.branch, c.reg_status AS reviewStatus, c.mm_status AS mmStatus, c.member_ITS AS memberIts, c.registered_byITS AS registeredByIts,
  c.date_created AS dateCreated, ${LAST_UPDATED}, COALESCE(a.name_en, a.name_ar) AS memberName,
  EXISTS (
    SELECT 1 FROM matchmaking mm
    LEFT JOIN matchmaking newer ON (
      (newer.from_candidate_ITS = mm.from_candidate_ITS AND newer.to_candidate_ITS = mm.to_candidate_ITS)
      OR (newer.from_candidate_ITS = mm.to_candidate_ITS AND newer.to_candidate_ITS = mm.from_candidate_ITS)
    ) AND (newer.date_created > mm.date_created OR (newer.date_created = mm.date_created AND newer.matchmaking_id > mm.matchmaking_id))
    WHERE mm.to_candidate_ITS = c.ITS AND mm.matchmaking_status + 0 = 3 AND newer.matchmaking_id IS NULL
  ) + 0 AS incomingMeeting`

const DETAIL = `${SUMMARY}, m.height, m.marital_status AS maritalStatus, m.jamaat_id AS jamaatId, j.jamaat, j.jamiyat,
  m.address, m.phone, m.email, m.whatsapp, m.last_synced_at AS lastSyncedAt, m.date_created AS muminDateCreated, c.darajah, c.mother_name AS motherName,
  c.qualification, c.about, c.hobbies, c.spouse_preferences AS spousePreferences, c.parents_view AS parentsView`

const FILTERS = {
  its: 'c.ITS', memberIts: 'c.member_ITS', registeredByIts: 'c.registered_byITS', reviewStatus: 'c.reg_status',
  gender: 'm.gender + 0', mmStatus: 'c.mm_status',
}

function filterClause(filter) {
  const entries = Object.entries(FILTERS).filter(([key]) => filter[key] !== undefined)
  return { where: entries.map(([, column]) => `${column} = ?`), params: entries.map(([key]) => filter[key]) }
}

async function selectCandidates(db, columns, { search, watan, ageMin, ageMax, ...filter }) {
  const { where, params } = filterClause(filter)
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`
    where.push('(m.name_en LIKE ? OR m.name_ar LIKE ? OR c.ITS LIKE ? OR m.watan LIKE ?)')
    params.push(pattern, pattern, pattern, pattern)
  }
  if (watan) { where.push('m.watan = ?'); params.push(watan) }
  if (ageMin !== undefined) { where.push('m.age >= ?'); params.push(ageMin) }
  if (ageMax !== undefined) { where.push('m.age <= ?'); params.push(ageMax) }
  const [rows] = await db.execute(
    `SELECT ${columns} FROM candidate c JOIN mumin m USING (ITS) LEFT JOIN _jamaat j USING (jamaat_id)
     LEFT JOIN mumin a ON a.ITS = c.member_ITS
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY c.date_created DESC, c.ITS`,
    params,
  )
  return rows.map(row => ({
    ...row,
    gender: row.gender === null ? null : Number(row.gender),
    incomingMeeting: row.incomingMeeting == null ? undefined : Number(row.incomingMeeting) === 1,
  }))
}

export const listCandidates = (db, filter) => selectCandidates(db, SUMMARY, filter)

export const findCandidate = async (db, its, scope) => (await selectCandidates(db, DETAIL, { ...scope, its }))[0] ?? null

const MUMIN_COLUMNS = {
  its: 'ITS', nameEn: 'name_en', nameAr: 'name_ar', age: 'age', gender: 'gender', height: 'height',
  maritalStatus: 'marital_status', jamaatId: 'jamaat_id', address: 'address', watan: 'watan',
  phone: 'phone', email: 'email', whatsapp: 'whatsapp',
}

const CANDIDATE_COLUMNS = {
  memberIts: 'member_ITS', registeredByIts: 'registered_byITS', reviewStatus: 'reg_status', mmStatus: 'mm_status', branch: 'branch', darajah: 'darajah',
  motherName: 'mother_name', qualification: 'qualification', about: 'about', hobbies: 'hobbies',
  spousePreferences: 'spouse_preferences', parentsView: 'parents_view',
}

const candidateEntries = fields => Object.entries(fields).map(([key, value]) => [CANDIDATE_COLUMNS[key], value])

async function saveMumin(db, mumin) {
  const muminColumns = Object.values(MUMIN_COLUMNS)
  if (mumin.jamaatId) {
    await db.execute(
      'INSERT INTO _jamaat (jamaat_id, jamaat) VALUES (?, ?) ON DUPLICATE KEY UPDATE jamaat = VALUES(jamaat)',
      [mumin.jamaatId, mumin.jamaat],
    )
  }
  await db.execute(
    `INSERT INTO mumin (${muminColumns}) VALUES (${muminColumns.map(() => '?')})
     ON DUPLICATE KEY UPDATE ${muminColumns.slice(1).map(column => `${column} = VALUES(${column})`)}, last_synced_at = NOW()`,
    Object.keys(MUMIN_COLUMNS).map(key => mumin[key]),
  )
}

export async function createCandidate(db, mumin, fields) {
  const entries = [['ITS', mumin.its], ...candidateEntries(fields)]
  await db.beginTransaction()
  try {
    await saveMumin(db, mumin)
    await db.execute(
      `INSERT INTO candidate (${entries.map(([column]) => column)}) VALUES (${entries.map(() => '?')})`,
      entries.map(([, value]) => value),
    )
    await db.commit()
    return true
  } catch (error) {
    await db.rollback()
    if (error.code === 'ER_DUP_ENTRY') return false
    throw error
  }
}

export async function createMember(db, mumin, { role, passwordHash }) {
  await db.beginTransaction()
  try {
    await saveMumin(db, mumin)
    await db.execute('INSERT INTO member (ITS, role, is_active, password_hash) VALUES (?, ?, 1, ?)', [mumin.its, role, passwordHash])
    await db.commit()
    return true
  } catch (error) {
    await db.rollback()
    if (error.code === 'ER_DUP_ENTRY') return false
    throw error
  }
}

export async function listFollowups(db, its) {
  const [rows] = await db.execute(
    `SELECT f.id, f.date_created AS dateCreated, f.candidate_ITS AS candidateIts, f.changes_madebyITS AS memberIts,
            COALESCE(m.name_en, m.name_ar) AS memberName,
            f.conversation, f.communication, f.new_challenge AS newChallenge, f.mindset, f.preferred_ITS AS preferredIts
     FROM followup f LEFT JOIN mumin m ON m.ITS = f.changes_madebyITS
     WHERE f.candidate_ITS = ? ORDER BY f.date_created DESC, f.id DESC`,
    [its],
  )
  return rows
}

export async function listMatchmaking(db, its) {
  const [rows] = await db.execute(
    `SELECT mm.matchmaking_id AS id, mm.date_created AS dateCreated,
            mm.from_candidate_ITS AS fromCandidateIts, mm.from_member_ITS AS fromMemberIts,
            mm.to_candidate_ITS AS toCandidateIts, mm.to_member_ITS AS toMemberIts,
            mm.matchmaking_status + 0 AS status,
            COALESCE(fm.name_en, fm.name_ar) AS fromName, COALESCE(tm.name_en, tm.name_ar) AS toName
     FROM matchmaking mm
     LEFT JOIN mumin fm ON fm.ITS = mm.from_candidate_ITS
     LEFT JOIN mumin tm ON tm.ITS = mm.to_candidate_ITS
     WHERE mm.from_candidate_ITS = ? OR mm.to_candidate_ITS = ?
     ORDER BY mm.date_created DESC, mm.matchmaking_id DESC`,
    [its, its],
  )
  return rows.map(row => ({ ...row, status: Number(row.status) }))
}

async function refreshMmStatus(db, its, editorIts) {
  const [[row]] = await db.execute(
    `SELECT matchmaking_status + 0 AS status FROM matchmaking
     WHERE from_candidate_ITS = ? OR to_candidate_ITS = ?
     ORDER BY date_created DESC, matchmaking_id DESC LIMIT 1`,
    [its, its],
  )
  const mmStatus = mmStatusFor(row ? Number(row.status) : null)
  await db.execute('SET @updated_byITS = ?', [editorIts])
  await db.execute('UPDATE candidate SET mm_status = ? WHERE ITS = ?', [mmStatus, its])
}

export async function createMatchmaking(db, record) {
  await db.beginTransaction()
  try {
    await db.execute('SELECT ITS FROM candidate WHERE ITS IN (?, ?) ORDER BY ITS FOR UPDATE', [record.fromCandidateIts, record.toCandidateIts])
    const [[previous]] = await db.execute(
      `SELECT matchmaking_status + 0 AS status,
              from_candidate_ITS AS fromCandidateIts, to_candidate_ITS AS toCandidateIts
       FROM matchmaking
       WHERE (from_candidate_ITS = ? AND to_candidate_ITS = ?)
          OR (from_candidate_ITS = ? AND to_candidate_ITS = ?)
       ORDER BY date_created DESC, matchmaking_id DESC LIMIT 1`,
      [record.fromCandidateIts, record.toCandidateIts, record.toCandidateIts, record.fromCandidateIts],
    )
    const previousStatus = previous ? Number(previous.status) : null
    if (record.status === 1) {
      if (![3, 4, 5].includes(previousStatus)) throw Object.assign(new Error('A meeting or completed Nisbat can be called off.'), { code: 'invalid_match_transition' })
    } else if (record.status === 2) {
      if (previousStatus === 2) throw Object.assign(new Error('This candidate is already shortlisted.'), { code: 'already_shortlisted' })
      if ([3, 4, 5].includes(previousStatus)) throw Object.assign(new Error('This match has already moved past shortlisting.'), { code: 'invalid_match_transition' })
      const [[count]] = await db.execute(
        `SELECT COUNT(*) + 0 AS count FROM matchmaking mm
         LEFT JOIN matchmaking newer ON (
           (newer.from_candidate_ITS = mm.from_candidate_ITS AND newer.to_candidate_ITS = mm.to_candidate_ITS)
           OR (newer.from_candidate_ITS = mm.to_candidate_ITS AND newer.to_candidate_ITS = mm.from_candidate_ITS)
         )
           AND (newer.date_created > mm.date_created
             OR (newer.date_created = mm.date_created AND newer.matchmaking_id > mm.matchmaking_id))
         WHERE mm.from_candidate_ITS = ? AND mm.matchmaking_status + 0 = 2 AND newer.matchmaking_id IS NULL`,
        [record.fromCandidateIts],
      )
      if (Number(count.count) >= 3) throw Object.assign(new Error('A candidate can have no more than three shortlisted matches.'), { code: 'shortlist_full' })
    } else if (record.status === 3 && (previousStatus !== 2 || previous.fromCandidateIts !== record.fromCandidateIts || previous.toCandidateIts !== record.toCandidateIts)) {
      throw Object.assign(new Error('Only the counselor who shortlisted this candidate can send the meeting request.'), { code: 'invalid_match_transition' })
    } else if (record.status === 4 && (previousStatus !== 3 || previous.fromCandidateIts !== record.toCandidateIts || previous.toCandidateIts !== record.fromCandidateIts)) {
      throw Object.assign(new Error('A meeting request must be pending before it can be accepted.'), { code: 'invalid_match_transition' })
    } else if (record.status === 5 && previousStatus !== 4) {
      throw Object.assign(new Error('Nisbat can be marked done after the meeting request is accepted.'), { code: 'invalid_match_transition' })
    } else if (![2, 3, 4, 5].includes(record.status)) {
      throw Object.assign(new Error('This matchmaking status cannot be created.'), { code: 'invalid_match_transition' })
    }
    const [result] = await db.execute(
      `INSERT INTO matchmaking (from_candidate_ITS, from_member_ITS, to_candidate_ITS, to_member_ITS, matchmaking_status)
       VALUES (?, ?, ?, ?, ?)`,
      [record.fromCandidateIts, record.fromMemberIts, record.toCandidateIts, record.toMemberIts, record.status],
    )
    await refreshMmStatus(db, record.fromCandidateIts, record.fromMemberIts)
    await refreshMmStatus(db, record.toCandidateIts, record.fromMemberIts)
    await db.commit()
    return (await listMatchmaking(db, record.fromCandidateIts)).find(item => item.id === result.insertId)
  } catch (error) {
    await db.rollback()
    throw error
  }
}

export async function listMatchCandidates(db, { memberIts } = {}) {
  const where = ['c.member_ITS IS NOT NULL']
  const params = []
  if (memberIts !== undefined) { where.push('c.member_ITS = ?'); params.push(memberIts) }
  const [rows] = await db.execute(
    `SELECT c.ITS AS its, m.name_en AS nameEn, m.name_ar AS nameAr, m.gender + 0 AS gender
     FROM candidate c JOIN mumin m USING (ITS) WHERE ${where.join(' AND ')} ORDER BY m.name_en, c.ITS`,
    params,
  )
  return rows.map(row => ({ ...row, gender: row.gender === null ? null : Number(row.gender) }))
}

export async function searchMatchCandidates(db, filter) {
  const where = ['c.member_ITS IS NOT NULL']
  const params = []
  if (filter.excludeMemberIts !== undefined) { where.push('c.member_ITS <> ?'); params.push(filter.excludeMemberIts) }
  const like = value => `%${String(value).replace(/[\\%_]/g, '\\$&')}%`
  if (filter.its !== undefined) { where.push('c.ITS = ?'); params.push(filter.its) }
  if (filter.name) {
    const pattern = like(filter.name)
    where.push('(m.name_en LIKE ? OR m.name_ar LIKE ?)')
    params.push(pattern, pattern)
  }
  if (filter.jamaat) { where.push('j.jamaat LIKE ?'); params.push(like(filter.jamaat)) }
  if (filter.branch) { where.push('c.branch LIKE ?'); params.push(like(filter.branch)) }
  if (filter.ageMin !== undefined) { where.push('m.age >= ?'); params.push(filter.ageMin) }
  if (filter.ageMax !== undefined) { where.push('m.age <= ?'); params.push(filter.ageMax) }
  if (filter.darajahMin !== undefined) { where.push('c.darajah >= ?'); params.push(filter.darajahMin) }
  if (filter.darajahMax !== undefined) { where.push('c.darajah <= ?'); params.push(filter.darajahMax) }
  if (filter.gender !== undefined) { where.push('m.gender = ?'); params.push(filter.gender) }
  if (filter.mmStatus) { where.push('c.mm_status = ?'); params.push(filter.mmStatus) }
  else if (filter.availableOnly) { where.push("c.mm_status = 'Available'") }
  const [rows] = await db.execute(
    `SELECT ${SUMMARY}, c.darajah AS darajah, j.jamaat AS jamaat FROM candidate c JOIN mumin m USING (ITS)
     LEFT JOIN _jamaat j USING (jamaat_id) LEFT JOIN mumin a ON a.ITS = c.member_ITS
     WHERE ${where.join(' AND ')} ORDER BY m.name_en, m.name_ar, c.ITS LIMIT 200`,
    params,
  )
  return rows.map(row => ({
    ...row,
    gender: row.gender === null ? null : Number(row.gender),
    incomingMeeting: row.incomingMeeting == null ? undefined : Number(row.incomingMeeting) === 1,
  }))
}

export async function listProfileUpdates(db, its) {
  const [rows] = await db.execute(
    `SELECT p.id, p.date_created AS dateCreated, p.updated_byITS AS memberIts,
            COALESCE(m.name_en, m.name_ar) AS memberName, p.changes_made AS changes
     FROM profile_update p LEFT JOIN mumin m ON m.ITS = p.updated_byITS
     WHERE p.candidate_ITS = ? ORDER BY p.date_created DESC, p.id DESC`,
    [its],
  )
  return rows.map(row => ({ ...row, changes: typeof row.changes === 'string' ? JSON.parse(row.changes) : row.changes }))
}

export async function createProfileUpdate(db, update) {
  await db.execute(
    'INSERT INTO profile_update (candidate_ITS, member_ITS, updated_byITS, changes_made) VALUES (?, ?, ?, ?)',
    [update.candidateIts, update.memberIts, update.editorIts, JSON.stringify(update.changes)],
  )
}

export async function createFollowup(db, followup) {
  const [result] = await db.execute(
    `INSERT INTO followup (candidate_ITS, changes_madebyITS, conversation, communication, new_challenge, mindset, preferred_ITS)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [followup.candidateIts, followup.memberIts, followup.conversation, followup.communication, followup.newChallenge, followup.mindset, followup.preferredIts],
  )
  return (await listFollowups(db, followup.candidateIts)).find(item => item.id === result.insertId)
}

export async function updateCandidate(db, its, scope, fields, editorIts) {
  const entries = candidateEntries(fields)
  const { where, params } = filterClause({ ...scope, its })
  await db.execute('SET @updated_byITS = ?', [editorIts])
  const [result] = await db.execute(
    `UPDATE candidate c SET ${entries.map(([column]) => `c.${column} = ?`)} WHERE ${where.join(' AND ')}`,
    [...entries.map(([, value]) => value), ...params],
  )
  return result.affectedRows > 0
}

const inRange = (column, filter, params) => {
  const where = []
  if (filter.from) { where.push(`${column} >= ?`); params.push(filter.from) }
  if (filter.to) { where.push(`${column} < DATE_ADD(?, INTERVAL 1 DAY)`); params.push(filter.to) }
  return where
}

export async function readReport(db, filter) {
  const params = []
  const where = inRange('c.date_created', filter, params)
  if (filter.gender !== undefined) { where.push('m.gender = ?'); params.push(filter.gender) }
  if (filter.reviewStatus !== undefined) { where.push('c.reg_status = ?'); params.push(filter.reviewStatus) }
  if (filter.watan) { where.push('m.watan = ?'); params.push(filter.watan) }
  if (filter.memberIts) { where.push('c.member_ITS = ?'); params.push(filter.memberIts) }

  const [rows] = await db.execute(
    `SELECT c.ITS AS its, m.gender + 0 AS gender, c.reg_status AS reviewStatus, c.member_ITS AS memberIts,
            COALESCE(a.name_en, a.name_ar) AS memberName,
            (SELECT matchmaking_status FROM matchmaking mm
             WHERE mm.from_candidate_ITS = c.ITS OR mm.to_candidate_ITS = c.ITS
             ORDER BY mm.date_created DESC, mm.matchmaking_id DESC LIMIT 1) AS matchStatus
     FROM candidate c JOIN mumin m USING (ITS)
     LEFT JOIN mumin a ON a.ITS = c.member_ITS
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`,
    params,
  )
  const candidates = rows
    .map(row => ({
      ...row,
      gender: row.gender === null ? null : Number(row.gender),
      matchStatus: row.matchStatus == null ? 'None' : matchStatusName(Number(row.matchStatus)),
      matchStatusId: row.matchStatus == null ? null : Number(row.matchStatus),
    }))
    .filter(row => !filter.matchStatus || (filter.matchStatus === 'None' ? row.matchStatusId == null : row.matchStatusId === filter.matchStatus))

  const countBy = (list, key) => Object.entries(list.reduce((counts, item) => {
    counts[item[key]] = (counts[item[key]] ?? 0) + 1
    return counts
  }, {}))

  const handled = countBy(candidates.filter(item => item.memberIts), 'memberIts').map(([its, count]) => ({
    its: Number(its), name: candidates.find(item => item.memberIts === Number(its)).memberName, candidates: count,
  })).sort((a, b) => a.name.localeCompare(b.name) || a.its - b.its)

  const activityParams = []
  const activityWhere = column => {
    const clause = inRange(column, filter, activityParams)
    return clause.length ? `WHERE ${clause.join(' AND ')}` : ''
  }
  const [registrations] = await db.execute(`SELECT registered_byITS AS its, COUNT(*) + 0 AS n FROM candidate ${activityWhere('date_created')} GROUP BY registered_byITS`, activityParams.splice(0))
  const [followups] = await db.execute(`SELECT changes_madebyITS AS its, COUNT(*) + 0 AS n FROM followup ${activityWhere('date_created')} GROUP BY changes_madebyITS`, activityParams.splice(0))
  const [matches] = await db.execute(`SELECT from_member_ITS AS its, COUNT(*) + 0 AS n FROM matchmaking ${activityWhere('date_created')} GROUP BY from_member_ITS`, activityParams.splice(0))
  const [updates] = await db.execute(`SELECT updated_byITS AS its, COUNT(*) + 0 AS n FROM profile_update ${activityWhere('date_created')} GROUP BY updated_byITS`, activityParams.splice(0))

  const names = Object.fromEntries((await listMembers(db)).map(member => [member.its, member.name]))
  const activity = {}
  const add = (rows, key) => {
    for (const row of rows) {
      if (!row.its) continue
      activity[row.its] ??= { its: row.its, name: names[row.its] || String(row.its), registrations: 0, followups: 0, matchmaking: 0, profileUpdates: 0 }
      activity[row.its][key] = Number(row.n)
    }
  }
  add(registrations, 'registrations')
  add(followups, 'followups')
  add(matches, 'matchmaking')
  add(updates, 'profileUpdates')

  return {
    from: filter.from ?? null,
    to: filter.to ?? null,
    totals: {
      candidates: candidates.length,
      talabat: candidates.filter(item => item.gender === 0).length,
      talebaat: candidates.filter(item => item.gender === 1).length,
      unspecified: candidates.filter(item => item.gender === null).length,
    },
    review: {
      pending: candidates.filter(item => item.reviewStatus === 0).length,
      returned: candidates.filter(item => item.reviewStatus === 1).length,
      approved: candidates.filter(item => item.reviewStatus === 2).length,
    },
    matchmaking: countBy(candidates, 'matchStatus').map(([status, count]) => ({ status, candidates: count }))
      .sort((a, b) => a.status.localeCompare(b.status)),
    handled,
    activity: Object.values(activity).sort((a, b) => a.name.localeCompare(b.name) || a.its - b.its),
  }
}
