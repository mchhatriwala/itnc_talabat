import CandidateTable from '../components/CandidateTable'
import { isAdmin, reviewLabels } from '../data/demoData'

export default function CandidateList({ role, title, candidates, query, setQuery, statusFilter, setStatusFilter, onRegister, onSearch, onOpen }) {
  const subtitle = role === 'Mudaresat' ? 'Only candidates you registered are shown here.' : role === 'Counselor' ? 'Only candidates assigned to you are shown here.' : 'Open a candidate to review their details and work.'
  return <><div className="page-head"><p className="eyebrow">{role === 'Mudaresat' ? 'PRIVATE TO YOUR ACCOUNT' : role === 'Counselor' ? 'ASSIGNED TO YOU' : 'CANDIDATE RECORDS'}</p><h1>{title}</h1><p className="sub">{subtitle}</p></div>
    <div className="toolbar"><label className="search"><span aria-hidden="true">⌕</span><input aria-label="Search candidates" placeholder="Search by name, ITS ID, or watan" value={query} onChange={e => setQuery(e.target.value)}/></label>
      {isAdmin(role) && <label className="filter">Review state <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">All</option>{Object.entries(reviewLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}</select></label>}
      {role !== 'Mudaresat' && <button className="secondary" onClick={onSearch}>Advanced search</button>}
      {role !== 'Mudaresat' && <button className="primary" onClick={onRegister}>＋ Register candidate</button>}
    </div><CandidateTable candidates={candidates} onOpen={onOpen}/>
  </>
}
