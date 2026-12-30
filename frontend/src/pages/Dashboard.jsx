import CandidateTable from '../components/CandidateTable'
import { isAdmin as isAdminRole } from '../data/demoData'

export default function Dashboard({ role, candidates, onNavigate, onOpen }) {
  const isAdmin = isAdminRole(role)
  const count = status => candidates.filter(candidate => candidate.reviewStatus === status).length
  const actionPage = isAdmin ? 'approvals' : role === 'Counselor' ? 'candidates' : 'register'
  return <>
    <div className="page-head"><p className="eyebrow">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</p>
      <h1>{role === 'Mudaresat' ? 'Your registrations.' : role === 'Counselor' ? 'Your candidate work.' : 'Today’s work.'}</h1>
      <p className="sub">{role === 'Mudaresat' ? 'A quick view of the candidates you registered.' : role === 'Counselor' ? 'A focused view of candidates assigned to you.' : 'A clear view of registrations and candidate activity.'}</p>
    </div>
    <div className="dash-action"><div><strong>{role === 'Mudaresat' ? 'Have a new candidate to register?' : 'Ready for the next step?'}</strong>
      <p>{role === 'Mudaresat' ? 'Look up their ITS ID and start a registration.' : isAdmin ? 'Review new registrations waiting for approval.' : 'Open your assigned list to continue candidate work.'}</p>
    </div><button className="primary" onClick={() => onNavigate(actionPage)}>{isAdmin ? 'Review registrations' : role === 'Counselor' ? 'View assigned candidates' : 'Register candidate'} <span aria-hidden="true">→</span></button></div>
    <div className="summary-line"><div><strong>{candidates.length}</strong><span>{role === 'Mudaresat' ? 'My registrations' : role === 'Counselor' ? 'Assigned candidates' : 'Candidates'}</span></div>
      <div><strong>{count('pending')}</strong><span>Waiting for review</span></div>
      {isAdmin && <div><strong>{candidates.filter(c => !c.memberIts).length}</strong><span>Not assigned</span></div>}
      {role === 'Mudaresat' && <div><strong>{count('returned')}</strong><span>Returned for correction</span></div>}
    </div>
    <section className="list-section"><div className="section-head"><h2>{role === 'Counselor' ? 'Assigned candidates' : 'Recent registrations'}</h2><button className="text-button" onClick={() => onNavigate(isAdmin ? 'approvals' : 'candidates')}>{isAdmin ? 'Review queue →' : 'View list →'}</button></div><CandidateTable candidates={candidates.slice(0, 4)} onOpen={onOpen}/></section>
  </>
}
