import { useEffect, useMemo, useRef, useState } from 'react'
import * as api from './api'
import {
  candidateName, isAdmin, navFor, profileOf,
} from './data/demoData'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import RegisterCandidate from './pages/RegisterCandidate'
import CandidateDetail from './pages/CandidateDetail'
import { FollowupDetail } from './pages/Followups'
import CandidateSearch from './pages/CandidateSearch'
import CandidateList from './pages/CandidateList'
import ApprovalQueue from './pages/ApprovalQueue'
import MemberManagement from './pages/MemberManagement'
import Reports from './pages/Reports'

const blankDraft = { its: '' }
const blankFollowup = { conversation: '', communication: '', newChallenge: '', mindset: '', preferredIts: '' }
const blankMember = { its: '', role: 'Counselor', password: '' }
const roleValues = { Counselor: 'counselor', Mudaresat: 'mudaresat', Admin: 'admin' }
const blankReport = { from: '', to: '', gender: '', reviewStatus: '', matchStatus: '', watan: '', memberIts: '' }

export default function App() {
  const [member, setMember] = useState(null)
  const [restoring, setRestoring] = useState(true)
  const [sessionError, setSessionError] = useState('')
  const role = member?.role ?? ''
  const [page, setPage] = useState('dashboard')
  const [records, setRecords] = useState([])
  const [loadState, setLoadState] = useState('loading')
  const [localWork, setLocalWork] = useState({})
  const [counselors, setCounselors] = useState([])
  const [matchCandidates, setMatchCandidates] = useState([])
  const [members, setMembers] = useState([])
  const [memberQuery, setMemberQuery] = useState('')
  const [memberDraft, setMemberDraft] = useState(blankMember)
  const [memberLookup, setMemberLookup] = useState(null)
  const [memberLoad, setMemberLoad] = useState('loading')
  const [report, setReport] = useState(null)
  const [reportFilters, setReportFilters] = useState(blankReport)
  const [selectedRecord, setSelectedRecord] = useState(null)
  const [followupOpen, setFollowupOpen] = useState(false)
  const [profile, setProfile] = useState(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [registrationStep, setRegistrationStep] = useState(1)
  const [draft, setDraft] = useState(blankDraft)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [notice, setNotice] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [assignTo, setAssignTo] = useState('')
  const [followupDraft, setFollowupDraft] = useState(blankFollowup)
  const menuButton = useRef(null)
  const closeButton = useRef(null)
  const wasMenuOpen = useRef(false)
  const view = useRef(0)
  const inFlight = useRef(false)
  const sessionId = useRef(0)
  const session = sessionId.current

  useEffect(() => {
    api.currentMember()
      .then(setMember, error => setSessionError(error.message))
      .finally(() => setRestoring(false))
  }, [])

  useEffect(() => {
    if (menuOpen) closeButton.current?.focus()
    else if (wasMenuOpen.current) menuButton.current?.focus()
    wasMenuOpen.current = menuOpen
  }, [menuOpen])

  const resetSession = (message = '') => {
    sessionId.current++
    navigate('dashboard')
    setRecords([])
    setLocalWork({})
    setCounselors([])
    setMatchCandidates([])
    setMembers([])
    setMemberQuery('')
    setMemberDraft(blankMember)
    setMemberLookup(null)
    setMemberLoad('loading')
    setReport(null)
    setReportFilters(blankReport)
    setQuery('')
    setStatusFilter('')
    setMember(null)
    setSessionError(message)
  }

  const handleError = error => {
    if (error.status === 401) resetSession('Your session has expired. Please log in again.')
    else setNotice(error.message)
  }

  const run = async action => {
    if (inFlight.current) return
    inFlight.current = true
    const started = view.current
    setBusy(true)
    setNotice('')
    try {
      await action(() => started === view.current)
    } catch (error) {
      if (session === sessionId.current && (started === view.current || error.status === 401)) handleError(error)
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const loadCandidates = (quiet = false) => {
    if (!quiet) setLoadState('loading')
    api.listCandidates().then(
      list => { if (session === sessionId.current) { setRecords(list); setLoadState('ready') } },
      error => { if (session === sessionId.current) { if (!quiet) setLoadState('error'); if (error.status === 401) handleError(error) } },
    )
  }

  const loadMembers = (quiet = false) => {
    if (!quiet) setMemberLoad('loading')
    api.listMembers().then(
      list => { if (session === sessionId.current) { setMembers(list); setMemberLoad('ready') } },
      error => { if (session === sessionId.current) { if (!quiet) setMemberLoad('error'); if (error.status === 401) handleError(error) } },
    )
  }

  useEffect(() => {
    if (member) loadCandidates()
  }, [member])

  const candidates = useMemo(() => records.map(record => ({ ...record, ...localWork[record.its] })), [records, localWork])
  const selected = selectedRecord && { ...selectedRecord, ...localWork[selectedRecord.its] }
  const pending = candidates.filter(candidate => candidate.reviewStatus === 'pending')
  const navigation = navFor(role)
  const visible = useMemo(() => candidates
    .filter(candidate => role !== 'Admin' || candidate.memberIts === member.its)
    .filter(candidate => `${candidate.nameEn ?? ''} ${candidate.nameAr ?? ''} ${candidate.its} ${candidate.watan ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))
    .filter(candidate => !statusFilter || candidate.reviewStatus === statusFilter),
  [candidates, query, statusFilter, member])

  const storeCandidate = candidate => {
    if (sessionId.current !== session) return
    setRecords(current => current.some(record => record.its === candidate.its)
      ? current.map(record => record.its === candidate.its ? candidate : record)
      : [candidate, ...current])
    setSelectedRecord(current => current?.its === candidate.its ? candidate : current)
  }

  const saveLocalWork = (its, changes) => sessionId.current === session && setLocalWork(current => ({ ...current, [its]: { ...current[its], ...changes } }))
  const photosOf = ({ mainPhoto, fullPhoto }) => ({ mainPhoto, fullPhoto })

  const navigate = nextPage => {
    view.current++
    setPage(nextPage)
    setSelectedRecord(null)
    setFollowupOpen(false)
    setEditing(false)
    setMenuOpen(false)
    setNotice('')
    if (nextPage === 'register') {
      setRegistrationStep(1)
      setDraft(blankDraft)
    }
  }

  const openCandidate = ({ its }) => run(async isCurrent => {
    const candidate = await api.getCandidate(its)
    const [available, identities] = await Promise.all([
      isAdmin(role) ? api.listCounselors() : [],
      role === 'Mudaresat' || candidate.contactVisible === false ? [] : api.listMatchCandidates(),
    ])
    if (!isCurrent()) return
    if (candidate.contactVisible !== false) storeCandidate(candidate)
    setSelectedRecord(candidate)
    setCounselors(available)
    setMatchCandidates(identities)
    setAssignTo(available.some(counselor => counselor.its === candidate.memberIts) ? String(candidate.memberIts) : '')
    setFollowupDraft(blankFollowup)
    setEditing(false)
  })

  const openFollowup = ({ its }) => run(async isCurrent => {
    const candidate = await api.getCandidate(its)
    if (!isCurrent()) return
    view.current++
    setSelectedRecord(candidate)
    setFollowupDraft(blankFollowup)
    setEditing(false)
    setFollowupOpen(true)
    setMenuOpen(false)
    setNotice('')
  })

  const lookupCandidate = () => run(async isCurrent => {
    const mumin = await api.lookupIts(draft.its)
    if (!isCurrent()) return
    setDraft(current => ({ ...current, ...mumin }))
    setRegistrationStep(2)
  })

  const submitCandidate = () => run(async isCurrent => {
    const candidate = await api.createCandidate(draft.its, profileOf(draft))
    if (role !== 'Counselor') storeCandidate(candidate)
    saveLocalWork(candidate.its, photosOf(draft))
    if (!isCurrent()) return
    setDraft(blankDraft)
    setNotice('Candidate registration has been submitted for admin review.')
    setPage(role === 'Mudaresat' ? 'candidates' : 'dashboard')
  })

  const saveProfile = () => run(async isCurrent => {
    const before = profileOf(selected)
    const changes = Object.fromEntries(Object.entries(profileOf(profile)).filter(([field, value]) => value !== before[field]))
    const changed = Object.keys(changes).length > 0
    if (changed) storeCandidate(await api.updateCandidate(selected.its, changes))
    saveLocalWork(selected.its, photosOf(profile))
    if (!isCurrent()) return
    setEditing(false)
    const resubmitted = role === 'Mudaresat' || selected.reviewStatus === 'returned'
    setNotice(!changed ? 'No profile changes to save.' : resubmitted ? 'Profile changes submitted for review.' : 'Profile changes saved.')
  })

  const approveAndAssign = () => {
    if (!assignTo) {
      setNotice('Choose a counselor before approving this registration.')
      return
    }
    run(async () => {
      const candidate = await api.approveCandidate(selected.its, Number(assignTo))
      storeCandidate(candidate)
      setNotice(`Approved and assigned to ${candidate.memberName || candidate.memberIts}.`)
    })
  }

  const returnForCorrection = () => run(async () => {
    storeCandidate(await api.returnCandidate(selected.its))
    setNotice('Returned to registering member for correction.')
  })

  const updateMatchStatus = (toIts, status) => run(async isCurrent => {
    const record = await api.addMatchmaking(selected.its, { toIts, status })
    if (!isCurrent()) return
    storeCandidate({ ...selected, mmStatus: 'Not Available', matchmaking: [record, ...(selected.matchmaking || [])] })
    setNotice(status === 3 ? 'Meeting request sent.' : 'Nisbat marked done.')
  })

  const acceptMatchRequest = request => run(async isCurrent => {
    const record = await api.acceptMeetingRequest(request.fromCandidateIts, request.toCandidateIts)
    if (!isCurrent()) return
    storeCandidate({ ...selected, mmStatus: 'Not Available', matchmaking: [record, ...(selected.matchmaking || [])] })
    setNotice('Meeting request accepted.')
  })

  const saveFollowup = () => run(async isCurrent => {
    const preferredIts = followupDraft.preferredIts === '' ? null : Number(followupDraft.preferredIts)
    const followup = await api.addFollowup(selected.its, {
      conversation: followupDraft.conversation,
      communication: followupDraft.communication,
      newChallenge: followupDraft.newChallenge,
      mindset: followupDraft.mindset,
      preferredIts,
    })
    if (!isCurrent()) return
    setSelectedRecord(current => ({ ...current, followups: [followup, ...(current.followups || [])] }))
    setFollowupDraft(blankFollowup)
    setNotice('Follow-up saved.')
  })

  const signOut = async () => {
    try {
      await api.logout()
      resetSession()
    } catch (error) {
      setNotice(error.message)
    }
  }

  const lookupMember = () => run(async isCurrent => {
    const mumin = await api.lookupMember(memberDraft.its)
    if (!isCurrent()) return
    setMemberLookup(mumin)
  })

  const addMember = () => run(async isCurrent => {
    const created = await api.createMember({ its: Number(memberDraft.its), role: roleValues[memberDraft.role], password: memberDraft.password })
    if (!isCurrent()) return
    setMembers(current => [...current, created].sort((a, b) => a.name.localeCompare(b.name) || a.its - b.its))
    setMemberDraft(blankMember)
    setMemberLookup(null)
    setNotice(`${created.name} can now sign in.`)
  })

  const toggleMember = item => run(async isCurrent => {
    const updated = await api.updateMember(item.its, { isActive: !item.isActive })
    if (!isCurrent()) return
    setMembers(current => current.map(member => member.its === updated.its ? updated : member))
    setNotice(updated.isActive ? `${updated.name} is active again.` : `${updated.name} is inactive.`)
  })

  const generateReport = () => run(async isCurrent => {
    const next = await api.getReport(reportFilters)
    if (!isCurrent()) return
    setReport(next)
  })

  const goTo = nextPage => {
    navigate(nextPage)
    if (loadState === 'ready' && ['dashboard', 'candidates', 'search', 'approvals'].includes(nextPage)) loadCandidates(true)
    if (['members', 'manage', 'reports'].includes(nextPage)) loadMembers(memberLoad === 'ready')
  }

  if (restoring) return <main className="login-wrap"><p className="login sub" role="status">Loading information…</p></main>
  if (!member) return <Login onLogin={setMember} initialError={sessionError}/>

  const title = followupOpen ? 'Follow-ups' : selected ? candidateName(selected) : ({
    dashboard: 'Overview', register: 'Register a candidate',
    candidates: navigation.find(item => item.id === 'candidates')?.label || 'Candidates',
    search: 'Search candidates', approvals: 'Review registrations',
    members: 'Member directory', manage: 'Manage members', reports: 'Reports',
  }[page] || 'Overview')

  let content
  if (selected) {
    content = followupOpen
      ? <FollowupDetail candidate={selected} busy={busy} followupDraft={followupDraft} setFollowupDraft={setFollowupDraft}
        onBack={() => { view.current++; setFollowupOpen(false); setNotice('') }} onSave={saveFollowup}/>
      : <CandidateDetail candidate={selected} counselors={counselors} busy={busy} role={role} memberIts={member.its} profile={profile} setProfile={setProfile} backLabel={page === 'search' ? 'search results' : undefined}
      matchCandidates={matchCandidates} photoWork={localWork} onMatchAction={updateMatchStatus} onMatchAccept={acceptMatchRequest}
      editing={editing} setEditing={setEditing} assignTo={assignTo} setAssignTo={setAssignTo}
      onBack={() => { view.current++; setSelectedRecord(null); setEditing(false); setNotice('') }} onSaveProfile={saveProfile}
      onApprove={approveAndAssign} onReturn={returnForCorrection}
      onOpenFollowup={openFollowup}/>
  } else if (page === 'register') {
    content = <RegisterCandidate role={role} step={registrationStep} setStep={setRegistrationStep} draft={draft} setDraft={setDraft} busy={busy} onLookup={lookupCandidate} onSubmit={submitCandidate}/>
  } else if (page === 'members' || page === 'manage') {
    content = memberLoad === 'loading' ? <p className="sub" role="status">Loading information…</p>
      : memberLoad === 'error' ? <div role="alert"><p className="sub">Could not load members.</p><button className="secondary" onClick={() => loadMembers()}>Retry</button></div>
      : <MemberManagement page={page} title={title} role={role} member={member} members={members} query={memberQuery} setQuery={setMemberQuery}
        draft={memberDraft} setDraft={setMemberDraft} lookup={memberLookup} busy={busy}
        onLookup={lookupMember} onCancel={() => { setMemberDraft(blankMember); setMemberLookup(null) }} onAdd={addMember} onToggle={toggleMember}/>
  } else if (page === 'reports') {
    content = <Reports report={report} filters={reportFilters} setFilters={setReportFilters} members={members} busy={busy} onGenerate={generateReport}/>
  } else if (loadState === 'loading') {
    content = <p className="sub" role="status">Loading information…</p>
  } else if (loadState === 'error') {
    content = <div role="alert"><p className="sub">Could not load candidates.</p><button className="secondary" onClick={() => loadCandidates()}>Retry</button></div>
  } else if (page === 'dashboard') {
    content = <Dashboard role={role} candidates={candidates} onNavigate={goTo} onOpen={openCandidate}/>
  } else if (page === 'search') {
    content = null
  } else if (page === 'candidates') {
    content = <CandidateList role={role} title={title} candidates={visible} query={query} setQuery={setQuery}
      statusFilter={statusFilter} setStatusFilter={setStatusFilter} onRegister={() => navigate('register')} onSearch={() => goTo('search')} onOpen={openCandidate}/>
  } else if (page === 'approvals') {
    content = <ApprovalQueue candidates={pending} onOpen={openCandidate}/>
  } else {
    content = <Dashboard role={role} candidates={candidates} onNavigate={goTo} onOpen={openCandidate}/>
  }
  const search = page === 'search' && loadState === 'ready' && <div hidden={!!selected}>
    <CandidateSearch candidates={candidates} onUnauthorized={handleError} onOpenCandidate={openCandidate}/>
  </div>

  return <div className="app" onKeyDown={event => { if (event.key === 'Escape') setMenuOpen(false) }}>
    <aside id="main-navigation" className={'sidebar ' + (menuOpen ? 'open' : '')}>
      <button ref={closeButton} className="drawer-close" onClick={() => setMenuOpen(false)}>Close navigation <span aria-hidden="true">×</span></button>
      <a className="brand" href="#" onClick={event => { event.preventDefault(); goTo('dashboard') }}><span className="brand-mark">I</span><span>ITNC <small>MEMBER PORTAL</small></span></a>
      <div className="workspace-label">WORKSPACE</div>
      <nav aria-label="Main navigation">{navigation.map(item => <button key={item.id} className={page === item.id ? 'active' : ''} onClick={() => goTo(item.id)}><span className="nav-dot" aria-hidden="true"/>{item.label}{item.id === 'approvals' && <span className="nav-count">{pending.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><span className="online-dot"/> Internal workspace<br/><small>ITNC · {role}</small></div>
    </aside>
    <main className="main"><header className="topbar">
      <button ref={menuButton} className="menu-toggle" aria-label="Toggle navigation" aria-controls="main-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
      <div className="crumb">ITNC <span>/</span> {title}</div>
      <div className="user"><span className="avatar">{member.name.slice(0, 1)}</span><span>{member.name}<small>{role}</small></span><button className="logout" onClick={signOut}>Log out</button></div>
    </header><div className="content">{notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}{content}{search}</div></main>
  </div>
}
