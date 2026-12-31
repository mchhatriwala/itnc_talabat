import CandidateTable from '../components/CandidateTable'
import { isAdmin as isAdminRole } from '../data/demoData'

const byUpdated = (left, right) => new Date(right.lastUpdated || right.dateCreated || 0) - new Date(left.lastUpdated || left.dateCreated || 0)

export default function Dashboard({ role, memberIts, candidates, onNavigate, onOpen }) {
  const isAdmin = isAdminRole(role)
  const count = status => candidates.filter(candidate => candidate.reviewStatus === status).length
  const assigned = candidates.filter(candidate => candidate.memberIts === memberIts)
  const counselorWork = role === 'Counselor'
    ? candidates.filter(candidate => candidate.memberIts === memberIts || (candidate.registeredByIts === memberIts && candidate.memberIts == null))
    : candidates
  const attention = counselorWork.filter(candidate => candidate.reviewStatus === 'returned' || candidate.incomingMeeting)
  const recent = [...(role === 'Counselor' ? counselorWork : candidates)].sort(byUpdated).slice(0, 4)
  const actionPage = isAdmin ? 'approvals' : role === 'Counselor' ? 'candidates' : 'register'
  return <>
    <div className="page-head"><p className="eyebrow">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</p>
      <h1>{role === 'Mudaresat' ? 'Your registrations.' : role === 'Counselor' ? 'Your candidate work.' : 'Today’s work.'}</h1>
      <p className="sub">{role === 'Mudaresat' ? 'A quick view of the candidates you registered.' : role === 'Counselor' ? 'A focused view of candidates assigned to you.' : 'A clear view of registrations and candidate activity.'}</p>
    </div>
    <div className="dash-action"><div><strong>{role === 'Mudaresat' ? 'Have a new candidate to register?' : 'Ready for the next step?'}</strong>
      <p>{role === 'Mudaresat' ? 'Look up their ITS ID and start a registration.' : isAdmin ? 'Review new registrations waiting for approval.' : 'Open your assigned list to continue candidate work.'}</p>
    </div><div className="action-row"><button className="primary" onClick={() => onNavigate(actionPage)}>{isAdmin ? 'Review registrations' : role === 'Counselor' ? 'View assigned candidates' : 'Register candidate'} <span aria-hidden="true">→</span></button>
      {role === 'Counselor' && <button className="secondary" onClick={() => onNavigate('search')}>Search candidates</button>}
      {role === 'Super Admin' && <button className="secondary" onClick={() => onNavigate('reports')}>Open reports</button>}
    </div></div>
    <div className="summary-line"><div><strong>{role === 'Counselor' ? assigned.length : candidates.length}</strong><span>{role === 'Mudaresat' ? 'My registrations' : role === 'Counselor' ? 'Assigned candidates' : 'Candidates'}</span></div>
      <div><strong>{count('pending')}</strong><span>Waiting for review</span></div>
      {isAdmin && <div><strong>{candidates.filter(c => !c.memberIts).length}</strong><span>Not assigned</span></div>}
      {isAdmin && <div><strong>{candidates.filter(c => c.memberIts).length}</strong><span>Assigned to counselors</span></div>}
      {role === 'Mudaresat' && <div><strong>{count('returned')}</strong><span>Returned for correction</span></div>}
      {role === 'Counselor' && <div><strong>{attention.length}</strong><span>Needs my attention</span></div>}
      {role === 'Super Admin' && <div><strong>{candidates.filter(c => c.mmStatus === 'Available').length}</strong><span>Available</span></div>}
      {role === 'Super Admin' && <div><strong>{candidates.filter(c => c.mmStatus === 'Not Available').length}</strong><span>Not available</span></div>}
    </div>
    {role === 'Counselor' && <section className="list-section"><div className="section-head"><h2>Needs my attention</h2></div><CandidateTable candidates={attention} onOpen={onOpen}/></section>}
    {role === 'Counselor' && <section className="list-section"><div className="section-head"><h2>Recently updated</h2><button className="text-button" onClick={() => onNavigate('candidates')}>View list →</button></div><CandidateTable candidates={recent} onOpen={onOpen}/></section>}
    {isAdmin && <section className="list-section"><div className="section-head"><h2>Recent activity</h2><button className="text-button" onClick={() => onNavigate('all')}>All candidates →</button></div><CandidateTable candidates={recent} showCounselor onOpen={onOpen}/></section>}
    {!isAdmin && role !== 'Counselor' && <section className="list-section"><div className="section-head"><h2>Recent registrations</h2><button className="text-button" onClick={() => onNavigate('candidates')}>View list →</button></div><CandidateTable candidates={candidates.slice(0, 4)} onOpen={onOpen}/></section>}
  </>
}
