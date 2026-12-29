import Badge from '../components/Badge'

const rolesFor = role => role === 'Super Admin' ? ['Counselor', 'Mudaresat', 'Admin'] : ['Counselor', 'Mudaresat']
const canManage = (actor, item) => item.its !== actor.its && (actor.role === 'Super Admin' ? item.role !== 'Super Admin' : !['Admin', 'Super Admin'].includes(item.role))

export default function MemberManagement({ page, title, role, member, members, query, setQuery, draft, setDraft, lookup, busy, onLookup, onCancel, onAdd, onToggle }) {
  const visible = members.filter(item => `${item.name} ${item.its}`.toLowerCase().includes(query.trim().toLowerCase()))
  const manage = page === 'manage'
  return <><div className="page-head"><p className="eyebrow">{manage ? 'ADMINISTRATION' : 'ITNC MEMBERS'}</p><h1>{title}</h1>
    <p className="sub">{manage ? 'Manage active member access. Deactivation preserves assignment and audit history.' : 'Internal members and their current roles.'}</p>
  </div>
    <div className="toolbar"><label className="search"><span aria-hidden="true">⌕</span><input aria-label="Search members" placeholder="Search by name or ITS ID" value={query} onChange={e => setQuery(e.target.value)}/></label></div>
    <div className="table-wrap"><table><thead><tr><th>Member</th><th>Role</th><th>Contact</th><th>Status</th>{manage && <th>Action</th>}</tr></thead><tbody>
      {visible.map(item => <tr key={item.its}><td><strong>{item.name}</strong><small>ITS {item.its}</small></td><td>{item.role}</td><td>{item.phone || item.email || '—'}</td><td><Badge>{item.isActive ? 'Active' : 'Inactive'}</Badge></td>
        {manage && <td>{canManage(member, item) ? <button className="text-button" disabled={busy} onClick={() => onToggle(item)}>{item.isActive ? 'Deactivate' : 'Reactivate'}</button> : '—'}</td>}
      </tr>)}
    </tbody></table></div>
    {!visible.length && <p className="empty">No members found.</p>}
    {manage && <form className="form-section" onSubmit={event => { event.preventDefault(); lookup ? onAdd() : onLookup() }}>
      <h2>Add member</h2>
      <div className="lookup-row"><label className="field">ITS ID<input value={draft.its} inputMode="numeric" pattern="[1-9][0-9]{7}" maxLength="8" required disabled={Boolean(lookup)} onChange={e => setDraft({ ...draft, its: e.target.value })}/></label>
        {!lookup && <button className="primary" disabled={busy}>{busy ? 'Fetching…' : 'Fetch details'}</button>}</div>
      {lookup && <><p className="sub">{lookup.nameEn || lookup.nameAr || `ITS ${lookup.its}`}</p>
        <div className="form-grid"><label className="field">Role<select value={draft.role} onChange={e => setDraft({ ...draft, role: e.target.value })}>{rolesFor(role).map(item => <option key={item}>{item}</option>)}</select></label>
          <label className="field">Password<input type="password" value={draft.password} maxLength="128" required onChange={e => setDraft({ ...draft, password: e.target.value })}/></label></div>
        <div className="form-actions"><button className="secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Add member'}</button></div></>}
    </form>}
  </>
}
