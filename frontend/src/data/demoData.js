export const navFor = role => [
  { id: 'dashboard', label: 'Overview' },
  { id: 'register', label: 'Register candidate' },
  ...(role === 'Mudaresat' ? [{ id: 'candidates', label: 'My registrations' }] : []),
  ...(role === 'Counselor' ? [
    { id: 'candidates', label: 'My assigned candidates' },
    { id: 'search', label: 'Search candidates' },
    { id: 'members', label: 'Member directory' },
  ] : []),
  ...(role === 'Admin' ? [{ id: 'candidates', label: 'My assigned candidates' }] : []),
  ...(role === 'Admin' || role === 'Super Admin' ? [
    { id: 'all', label: 'All candidates' },
    { id: 'search', label: 'Search candidates' },
    { id: 'approvals', label: 'Review registrations' },
    { id: 'members', label: 'Member directory' },
    { id: 'manage', label: 'Manage members' },
    { id: 'reports', label: 'Reports' },
  ] : []),
]

export const reviewLabels = { pending: 'Pending Review', returned: 'Returned for Correction', approved: 'Approved' }
export const matchLabels = { 1: 'Available', 2: 'Shortlisted', 3: 'Pending Meeting Request', 4: 'Meeting Request Accepted', 5: 'Nisbat Done' }
export const isAdmin = role => role === 'Admin' || role === 'Super Admin'
export const candidateName = candidate => candidate.nameEn || candidate.nameAr || 'Unnamed candidate'
export const candidatePlace = candidate => candidate.watan || candidate.address || 'Not provided'
export const formatDate = value => value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
export const formatDateTime = value => value ? new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''

const profileFields = ['branch', 'darajah', 'motherName', 'qualification', 'about', 'hobbies', 'spousePreferences', 'parentsView']

export const profileOf = candidate => Object.fromEntries(profileFields.map(field => {
  const value = String(candidate[field] ?? '').trim()
  return [field, value === '' ? null : field === 'darajah' ? Number(value) : value]
}))
