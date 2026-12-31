import { matchLabels, reviewLabels } from '../data/demoData'

const bars = (rows, total) => rows.map(([label, count]) => <div key={label}><span>{label}</span><div className="bar"><i style={{ width: `${total ? count / total * 100 : 0}%` }}/></div><strong>{count}</strong></div>)

export default function Reports({ report, filters, setFilters, members, busy, onGenerate }) {
  const counselors = members.filter(member => member.role === 'Counselor' || member.role === 'Admin')
  return <><div className="page-head"><p className="eyebrow">ADMINISTRATION</p><h1>Reports</h1><p className="sub">Candidate totals, matchmaking, assignments, and member activity.</p></div>
    <form className="form-section" onSubmit={event => { event.preventDefault(); onGenerate() }}>
      <div className="form-grid">
        <label className="field">From<input type="date" value={filters.from} onChange={e => setFilters({ ...filters, from: e.target.value })}/></label>
        <label className="field">To<input type="date" value={filters.to} onChange={e => setFilters({ ...filters, to: e.target.value })}/></label>
        <label className="field">Candidate type<select value={filters.gender} onChange={e => setFilters({ ...filters, gender: e.target.value })}><option value="">All</option><option value="0">Talabat</option><option value="1">Talebaat</option></select></label>
        <label className="field">Review state<select value={filters.reviewStatus} onChange={e => setFilters({ ...filters, reviewStatus: e.target.value })}><option value="">All</option>{Object.entries(reviewLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}</select></label>
        <label className="field">Matchmaking status<select value={filters.matchStatus} onChange={e => setFilters({ ...filters, matchStatus: e.target.value })}><option value="">All</option><option value="None">None</option>{Object.entries(matchLabels).map(([status, label]) => <option key={status} value={status}>{status} · {label}</option>)}</select></label>
        <label className="field">Watan / location<input maxLength="50" value={filters.watan} onChange={e => setFilters({ ...filters, watan: e.target.value })}/></label>
        <label className="field">Assigned counselor<select value={filters.memberIts} onChange={e => setFilters({ ...filters, memberIts: e.target.value })}><option value="">All</option>{counselors.map(member => <option key={member.its} value={member.its}>{member.name}</option>)}</select></label>
      </div>
      <div className="form-actions"><button className="primary" disabled={busy}>{busy ? 'Generating…' : 'Generate report'}</button></div>
    </form>
    {report && <>
      <div className="summary-line"><div><strong>{report.totals.candidates}</strong><span>Candidates</span></div><div><strong>{report.totals.talabat}</strong><span>Talabat</span></div><div><strong>{report.totals.talebaat}</strong><span>Talebaat</span></div></div>
      <section className="list-section"><h2>Registration review states</h2><div className="report-list">{bars(Object.entries(reviewLabels).map(([status, label]) => [label, report.review[status]]), report.totals.candidates)}</div></section>
      <section className="list-section"><h2>Matchmaking status</h2>{report.matchmaking.length ? <div className="report-list">{bars(report.matchmaking.map(item => [item.status, item.candidates]), report.totals.candidates)}</div> : <p className="empty-inline">No candidates in this report.</p>}</section>
      <section className="list-section"><h2>Candidates handled by member</h2>{report.handled.length ? <div className="table-wrap"><table><thead><tr><th>Member</th><th>Candidates</th></tr></thead><tbody>{report.handled.map(item => <tr key={item.its}><td><strong>{item.name}</strong><small>ITS {item.its}</small></td><td>{item.candidates}</td></tr>)}</tbody></table></div> : <p className="empty-inline">No assigned candidates in this report.</p>}</section>
      <section className="list-section"><h2>Member activity</h2>{report.activity.length ? <div className="table-wrap"><table><thead><tr><th>Member</th><th>Registrations</th><th>Follow-ups</th><th>Matchmaking</th><th>Profile updates</th></tr></thead><tbody>{report.activity.map(item => <tr key={item.its}><td><strong>{item.name}</strong><small>ITS {item.its}</small></td><td>{item.registrations}</td><td>{item.followups}</td><td>{item.matchmaking}</td><td>{item.profileUpdates}</td></tr>)}</tbody></table></div> : <p className="empty-inline">No member activity in this period.</p>}</section>
    </>}
  </>
}
