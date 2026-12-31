const roleLabels = { mudaresat: 'Mudaresat', counselor: 'Counselor', admin: 'Admin', super_admin: 'Super Admin' }

async function request(path, body, method = 'POST') {
  const init = body && { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  const response = await fetch(`/api${path}`, init).catch(() => {
    throw new Error('Cannot reach the server. Please try again.')
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw Object.assign(new Error(data?.error?.message ?? 'Something went wrong. Please try again.'), {
      status: response.status, code: data?.error?.code, candidate: data?.candidate,
    })
  }
  return data
}

const toMember = ({ member }) => ({ ...member, name: member.name || String(member.its), role: roleLabels[member.role] })

export const login = async (its, password) => toMember(await request('/auth/login', { its: Number(its), password }))

export const currentMember = () => request('/auth/me').then(toMember, error => {
  if (error.status === 401) return null
  throw error
})

export const logout = () => request('/auth/logout', {})

const candidateFrom = async response => (await response).candidate

export const listCandidates = async () => (await request('/candidates')).candidates
export const getCandidate = its => candidateFrom(request(`/candidates/${its}`))
export const lookupIts = async its => (await request(`/its/${its}`)).mumin
export const createCandidate = (its, profile) => candidateFrom(request('/candidates', { its, ...profile }))
export const updateCandidate = (its, profile) => candidateFrom(request(`/candidates/${its}`, profile, 'PATCH'))
export const approveCandidate = (its, counselorIts) => candidateFrom(request(`/candidates/${its}/approve`, { counselorIts }))
export const returnCandidate = (its, reason) => candidateFrom(request(`/candidates/${its}/return`, { reason }))
export const assignCandidate = (its, counselorIts) => candidateFrom(request(`/candidates/${its}/assign`, { counselorIts }))
export const listCounselors = async () => (await request('/counselors')).counselors
export const addFollowup = async (its, followup) => (await request(`/candidates/${its}/followups`, followup)).followup
export const listMatchCandidates = async () => (await request('/match-candidates')).candidates
export const searchMatchCandidates = async filters => {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null))
  return (await request(`/match-search${query.size ? `?${query}` : ''}`)).candidates
}
export const addMatchmaking = async (its, matchmaking) => (await request(`/candidates/${its}/matchmaking`, matchmaking)).matchmaking
export const acceptMeetingRequest = async (requesterIts, recipientIts) => (await request(`/candidates/${requesterIts}/matchmaking/${recipientIts}/accept-meeting`, {})).matchmaking

const listedMember = member => ({ ...member, role: roleLabels[member.role] ?? member.role })
export const listMembers = async () => (await request('/members')).members.map(listedMember)
export const lookupMember = async its => (await request(`/members/lookup/${its}`)).mumin
export const createMember = async member => listedMember((await request('/members', member)).member)
export const updateMember = async (its, changes) => listedMember((await request(`/members/${its}`, changes, 'PATCH')).member)
export const getReport = async filters => {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null))
  return (await request(`/reports${query.size ? `?${query}` : ''}`)).report
}
