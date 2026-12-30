import { createApp } from './app.js'
import { connect, createCandidate, createFollowup, createMatchmaking, createMember, createProfileUpdate, findCandidate, findMember, listCandidates, listCounselors, listFollowups, listMatchCandidates, listMatchmaking, listMembers, listProfileUpdates, readMember, readReport, searchMatchCandidates, updateCandidate, updateMember } from './db.js'
import { fetchMumin } from './its.js'

export default {
  async fetch(request, { DATABASE_URL, SESSION_SECRET, ITS_API_KEY }, ctx) {
    if (!DATABASE_URL || !SESSION_SECRET) throw new Error('DATABASE_URL and SESSION_SECRET are required')

    let connection
    const withDb = query => async (...args) => query(await (connection ??= connect(DATABASE_URL)), ...args)
    const app = createApp({
      findMember: withDb(findMember),
      listCandidates: withDb(listCandidates),
      findCandidate: withDb(findCandidate),
      createCandidate: withDb(createCandidate),
      updateCandidate: withDb(updateCandidate),
      listCounselors: withDb(listCounselors),
      listFollowups: withDb(listFollowups),
      listProfileUpdates: withDb(listProfileUpdates),
      createProfileUpdate: withDb(createProfileUpdate),
      createFollowup: withDb(createFollowup),
      listMatchmaking: withDb(listMatchmaking),
      createMatchmaking: withDb(createMatchmaking),
      listMatchCandidates: withDb(listMatchCandidates),
      searchMatchCandidates: withDb(searchMatchCandidates),
      listMembers: withDb(listMembers),
      readMember: withDb(readMember),
      createMember: withDb(createMember),
      updateMember: withDb(updateMember),
      readReport: withDb(readReport),
      fetchMumin: its => fetchMumin(its, ITS_API_KEY),
      sessionSecret: SESSION_SECRET,
    })
    const response = await app.fetch(request)
    if (connection) ctx.waitUntil(connection.then(db => db.end(), () => {}))
    return response
  },
}
