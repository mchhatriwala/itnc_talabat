import CandidateTable from '../components/CandidateTable'
import { isAdmin, reviewLabels } from '../data/demoData'

export default function CandidateList({ role, title, page, candidates, query, setQuery, statusFilter, setStatusFilter, filters, setFilters, onRegister, onSearch, onOpen, onClear }) {
  const subtitle = role === 'Mudaresat' ? 'Only candidates you registered are shown here.'
    : page === 'all' ? 'All candidate records you are allowed to manage.'
    : role === 'Counselor' ? 'Candidates assigned to you, plus unassigned registrations you submitted.' : 'Only candidates assigned to you are shown here.'
  const assignees = [...new Map(candidates.filter(candidate => candidate.memberIts).map(candidate => [candidate.memberIts, candidate.memberName || `ITS ${candidate.memberIts}`])).entries()]
  const setFilter = (key, value) => setFilters(current => ({ ...current, [key]: value }))
  return <><div className="page-head"><p className="eyebrow">{role === 'Mudaresat' ? 'PRIVATE TO YOUR ACCOUNT' : page === 'all' ? 'ADMIN WORKSPACE' : 'ASSIGNED TO YOU'}</p><h1>{title}</h1><p className="sub">{subtitle}</p></div>
    <div className="toolbar">
      <label className="search"><span aria-hidden="true">⌕</span><input aria-label="Search candidates" placeholder="Search by name, ITS ID, or watan" value={query} onChange={e => setQuery(e.target.value)}/></label>
      {role !== 'Mudaresat' && <>
        <label className="filter">Type <select value={filters.gender} onChange={e => setFilter('gender', e.target.value)}><option value="">All</option><option value="0">Talabat</option><option value="1">Talebaat</option></select></label>
        <label className="filter">Availability <select value={filters.mmStatus} onChange={e => setFilter('mmStatus', e.target.value)}><option value="">All</option><option>Available</option><option>Not Available</option></select></label>
        <label className="filter">Age from <input type="number" min="1" max="120" value={filters.ageMin} onChange={e => setFilter('ageMin', e.target.value)}/></label>
        <label className="filter">Age to <input type="number" min="1" max="120" value={filters.ageMax} onChange={e => setFilter('ageMax', e.target.value)}/></label>
        <label className="filter">Place <input value={filters.watan} onChange={e => setFilter('watan', e.target.value)} placeholder="Watan"/></label>
      </>}
      {isAdmin(role) && <label className="filter">Review state <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">All</option>{Object.entries(reviewLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}</select></label>}
      {page === 'all' && <label className="filter">Counselor <select value={filters.memberIts} onChange={e => setFilter('memberIts', e.target.value)}><option value="">All</option>{assignees.map(([its, name]) => <option key={its} value={its}>{name}</option>)}</select></label>}
      <button className="text-button" type="button" onClick={onClear}>Clear filters</button>
      {role !== 'Mudaresat' && <button className="secondary" onClick={onSearch}>Advanced search</button>}
      {role !== 'Mudaresat' && <button className="primary" onClick={onRegister}>＋ Register candidate</button>}
    </div>
    <p className="sub" role="status">{candidates.length} candidate{candidates.length === 1 ? '' : 's'}</p>
    <CandidateTable candidates={candidates} showCounselor={page === 'all'} onOpen={onOpen}/>
  </>
}
