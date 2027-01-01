import { useState } from 'react'
import { candidateName, candidatePlace, formatDateTime, isAdmin, matchLabels, reviewLabels } from '../data/demoData'
import Badge from '../components/Badge'
import SchemaFields from '../components/SchemaFields'

const activityLabels = {
  memberIts: 'Assigned counselor', reviewStatus: 'Review state', returnReason: 'Return reason', mmStatus: 'Matchmaking availability', branch: 'Branch', darajah: 'Darajah',
  motherName: 'Mother’s name', qualification: 'Qualification', about: 'About yourself', hobbies: 'Hobbies',
  spousePreferences: 'Spouse preferences', parentsView: 'Parents’ view',
}
const activityValue = (field, value) => value == null || value === '' ? '—' : field === 'reviewStatus' ? reviewLabels[value] ?? value : String(value)
const activityText = item => item.type === 'registered' ? 'Registered'
  : Object.entries(item.changes ?? {}).map(([field, change]) => `${activityLabels[field] ?? field}: ${activityValue(field, change.old)} → ${activityValue(field, change.new)}`).join(' · ')

function latestPairs(candidate) {
  const latest = new Map()
  for (const item of candidate.matchmaking ?? []) {
    const otherIts = item.fromCandidateIts === candidate.its ? item.toCandidateIts
      : item.toCandidateIts === candidate.its ? item.fromCandidateIts : null
    if (otherIts != null && !latest.has(otherIts)) latest.set(otherIts, item)
  }
  return [...latest.entries()]
}

function ShortlistedCandidates({ candidate, matches, photoWork, busy, onAction, onAccept }) {
  const items = latestPairs(candidate)
  const slots = items.filter(([otherIts, item]) => item.status === 2 && item.fromCandidateIts === candidate.its).length
  return <section className="candidate-shortlist" aria-labelledby="shortlist-title">
    <div className="candidate-shortlist-head"><h3 id="shortlist-title">Shortlisted candidates</h3><span>{slots} / 3</span></div>
    {items.length ? <ul className="profile-shortlist-list">{items.map(([otherIts, item]) => {
      const named = matches.find(match => match.its === otherIts)
      const name = named ? candidateName(named) : (item.fromCandidateIts === otherIts ? item.fromName : item.toName) || `ITS ${otherIts}`
      const photo = photoWork[otherIts]?.mainPhoto || photoWork[otherIts]?.itsPhoto || photoWork[otherIts]?.fullPhoto
      const outgoing = item.fromCandidateIts === candidate.its
      return <li className="profile-shortlist-item" key={otherIts}>
        <div className="profile-shortlist-person"><div className="profile-shortlist-photo">{photo ? <img src={photo} alt={`${name} photo`}/> : <span aria-hidden="true">{name.trim().slice(0, 1).toUpperCase()}</span>}</div><div><strong>{name}</strong><small>ITS {otherIts}</small></div></div>
        <div className="profile-shortlist-action">
          {item.status === 2 && outgoing && <button className="primary" disabled={busy} onClick={() => onAction(otherIts, 3)}>Send meeting request</button>}
          {item.status === 2 && !outgoing && <span className="shortlist-state">Shortlisted by the other side</span>}
          {item.status === 3 && item.toCandidateIts === candidate.its && <button className="primary" disabled={busy} onClick={() => onAccept(item)}>Accept meeting request</button>}
          {item.status === 3 && item.fromCandidateIts === candidate.its && <span className="shortlist-state">Meeting request sent · waiting for response</span>}
          {item.status === 4 && <button className="secondary" disabled={busy} onClick={() => onAction(otherIts, 5)}>Mark Nisbat done</button>}
          {item.status === 5 && <span className="shortlist-state">Nisbat done</span>}
          {[3, 4, 5].includes(item.status) && <button className="secondary" disabled={busy} onClick={() => onAction(otherIts, 1)}>Call off</button>}
        </div>
      </li>
    })}</ul> : <p className="empty-inline">No candidates shortlisted yet.</p>}
  </section>
}
export default function CandidateDetail({ candidate, counselors, matchCandidates, photoWork = {}, busy, role, memberIts, profile, setProfile, editing, setEditing, assignTo, setAssignTo, returnReason, setReturnReason, onBack, backLabel, onSaveProfile, onApprove, onReturn, onReassign, onShortlist, onOpenFollowup, onMatchAction, onMatchAccept }) {
  const previewOnly = role === 'Counselor' && candidate.contactVisible === false
  const canWork = role !== 'Mudaresat' && !previewOnly
  const [reasonMissing, setReasonMissing] = useState(false)
  return <>
    <button className="back" onClick={onBack}>← Back to {backLabel || (role === 'Mudaresat' ? 'my registrations' : 'candidates')}</button>
    <div className="page-head detail-head"><div><p className="eyebrow">ITS {candidate.its} · {candidate.branch || 'No branch'}</p><h1>{candidateName(candidate)}</h1><p className="sub">{candidate.age != null && `${candidate.age} years · `}{candidatePlace(candidate)}</p>{previewOnly && <p className="sub">Contact details are hidden because this candidate is assigned to another counselor.</p>}{candidate.returnReason && <p className="field-error" role="status">Returned for correction: {candidate.returnReason}</p>}</div><div className="detail-head-actions">{previewOnly && candidate.reviewStatus === 'approved' && <button className="secondary" onClick={onShortlist}>Shortlist</button>}{!previewOnly && !editing && <button className="primary work-candidate-cta" onClick={() => onOpenFollowup(candidate)}>Work on the candidate</button>}<Badge>{reviewLabels[candidate.reviewStatus] ?? 'Unknown'}</Badge></div></div>
    <div className="detail-grid"><section className="section"><h2>Candidate profile</h2><SchemaFields value={editing ? profile : candidate} onChange={setProfile} editing={editing} role={role}/>
      {!previewOnly && <div className="action-row">{editing ? <><button className="primary" disabled={busy} onClick={onSaveProfile}>Save profile</button><button className="secondary" disabled={busy} onClick={() => setEditing(false)}>Cancel</button></> : <button className="primary" onClick={() => { setProfile({ ...candidate }); setEditing(true) }}>Edit profile</button>}</div>}
    </section>
    {canWork && <section className="section"><h2>Candidate work</h2>
      <p className="sub">Assigned counselor: {candidate.memberName || candidate.memberIts || 'Not assigned'} · {candidate.mmStatus || 'Available'}{candidate.lastUpdated && ` · Updated ${formatDateTime(candidate.lastUpdated)}`}</p>
      {isAdmin(role) && candidate.reviewStatus === 'pending' && <><label className="field assignment">Assign counselor<select value={assignTo} onChange={event => setAssignTo(event.target.value)}><option value="">{counselors.length ? 'Choose a counselor' : 'No active counselors'}</option>{counselors.map(counselor => <option key={counselor.its} value={counselor.its}>{counselor.name || counselor.its}{counselor.its === memberIts && ' (you)'}</option>)}</select></label><label className="field">Return reason<textarea rows="2" maxLength="500" value={returnReason} onChange={event => { setReturnReason(event.target.value); setReasonMissing(false) }} placeholder="Tell the registering member what to correct" aria-invalid={reasonMissing} aria-describedby={reasonMissing ? 'return-reason-error' : undefined}/></label>{reasonMissing && <p className="field-error" id="return-reason-error" role="alert">Enter a reason before returning this registration.</p>}<div className="action-row"><button className="primary" disabled={busy || editing} onClick={onApprove}>Approve &amp; assign</button><button className="secondary" disabled={busy || editing} onClick={() => { if (!returnReason.trim()) { setReasonMissing(true); return } onReturn() }}>Return for correction</button></div></>}
      {isAdmin(role) && candidate.reviewStatus === 'approved' && <><label className="field assignment">Reassign counselor<select value={assignTo} onChange={event => setAssignTo(event.target.value)}><option value="">{counselors.length ? 'Choose a counselor' : 'No active counselors'}</option>{counselors.map(counselor => <option key={counselor.its} value={counselor.its}>{counselor.name || counselor.its}{counselor.its === memberIts && ' (you)'}</option>)}</select></label><div className="action-row"><button className="secondary" disabled={busy || editing} onClick={onReassign}>Reassign</button></div></>}
      <ShortlistedCandidates candidate={candidate} matches={matchCandidates} photoWork={photoWork} busy={busy} onAction={onMatchAction} onAccept={onMatchAccept}/>
      <h3>Matchmaking history</h3>{candidate.matchmaking?.length ? <ol className="question-history">{candidate.matchmaking.map(item => <li key={item.id}><p>{item.fromName || item.fromCandidateIts} ↔ {item.toName || item.toCandidateIts} · {matchLabels[item.status] ?? item.status}</p><small>ITS {item.fromCandidateIts} and {item.toCandidateIts} · {formatDateTime(item.dateCreated)}</small></li>)}</ol> : <p className="empty-inline">No matchmaking history entries.</p>}
      <h3>Activity history</h3>{candidate.activity?.length ? <ol className="question-history">{candidate.activity.map(item => <li key={item.id}><p>{activityText(item)}</p><small>{item.memberName || (item.memberIts != null && `Member ITS ${item.memberIts}`) || 'Unknown member'}{item.memberName && item.memberIts != null ? ` · ITS ${item.memberIts}` : ''} · {formatDateTime(item.dateCreated)}</small></li>)}</ol> : <p className="empty-inline">No activity entries yet.</p>}
    </section>}
    </div>
  </>
}
