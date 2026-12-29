import { useEffect, useState } from 'react'
import { candidateName, candidatePlace, formatDateTime, isAdmin, matchLabels, reviewLabels } from '../data/demoData'
import Badge from '../components/Badge'
import SchemaFields from '../components/SchemaFields'

const activityLabels = {
  memberIts: 'Assigned counselor', reviewStatus: 'Review state', mmStatus: 'Matchmaking availability', branch: 'Branch', darajah: 'Darajah',
  motherName: 'Mother’s name', qualification: 'Qualification', about: 'About yourself', hobbies: 'Hobbies',
  spousePreferences: 'Spouse preferences', parentsView: 'Parents’ view',
}
const activityValue = (field, value) => value == null || value === '' ? '—' : field === 'reviewStatus' ? reviewLabels[value] ?? value : String(value)
const activityText = item => item.type === 'registered' ? 'Registered'
  : Object.entries(item.changes ?? {}).map(([field, change]) => `${activityLabels[field] ?? field}: ${activityValue(field, change.old)} → ${activityValue(field, change.new)}`).join(' · ')

export default function CandidateDetail({ candidate, candidates, counselors, busy, role, profile, setProfile, editing, setEditing, assignTo, setAssignTo, matchDraft, setMatchDraft, followupDraft, setFollowupDraft, onBack, onSaveProfile, onApprove, onReturn, onSaveMatch, onSaveFollowup }) {
  const [historyOpen, setHistoryOpen] = useState(false)
  useEffect(() => {
    if (!historyOpen) return
    const closeOnEscape = event => { if (event.key === 'Escape') setHistoryOpen(false) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [historyOpen])
  const canWork = role !== 'Mudaresat'
  return <>
    <button className="back" onClick={onBack}>← Back to {role === 'Mudaresat' ? 'my registrations' : 'candidates'}</button>
    <div className="page-head detail-head"><div><p className="eyebrow">ITS {candidate.its} · {candidate.branch || 'No branch'}</p><h1>{candidateName(candidate)}</h1><p className="sub">{candidate.age != null && `${candidate.age} years · `}{candidatePlace(candidate)}</p></div><Badge>{reviewLabels[candidate.reviewStatus] ?? 'Unknown'}</Badge></div>
    <div className="detail-grid"><section className="section"><h2>Candidate profile</h2><SchemaFields value={editing ? profile : candidate} onChange={setProfile} editing={editing} role={role}/>
      <div className="action-row">{editing ? <><button className="primary" disabled={busy} onClick={onSaveProfile}>Save profile</button><button className="secondary" disabled={busy} onClick={() => setEditing(false)}>Cancel</button></> : <button className="primary" onClick={() => { setProfile({ ...candidate }); setEditing(true) }}>Edit profile</button>}</div>
    </section>
    <section className="section"><h2>{canWork ? 'Candidate work' : 'Follow-up'}</h2>
      {canWork && <><p className="sub">Assigned counselor: {candidate.memberName || candidate.memberIts || 'Not assigned'} · {candidate.mmStatus || 'Available'}</p>
      {isAdmin(role) && candidate.reviewStatus === 'pending' && <><label className="field assignment">Assign counselor<select value={assignTo} onChange={e => setAssignTo(e.target.value)}><option value="">{counselors.length ? 'Choose a counselor' : 'No active counselors'}</option>{counselors.map(counselor => <option key={counselor.its} value={counselor.its}>{counselor.name || counselor.its}</option>)}</select></label><div className="action-row"><button className="primary" disabled={busy || editing} onClick={onApprove}>Approve &amp; assign</button><button className="secondary" disabled={busy || editing} onClick={onReturn}>Return for correction</button></div></>}
      <h3>Matchmaking history</h3>{candidate.matchmaking?.length ? <ol className="question-history">{candidate.matchmaking.map(item => <li key={item.id}><p>{item.fromCandidateIts} ↔ {item.toCandidateIts} · {matchLabels[item.status] ?? item.status}</p><small>From member ITS {item.fromMemberIts ?? '—'} · to member ITS {item.toMemberIts ?? '—'} · {formatDateTime(item.dateCreated)}</small></li>)}</ol> : <p className="empty-inline">No matchmaking history entries.</p>}
      <div className="question-form"><label className="field">Pair with candidate<select value={matchDraft.to} onChange={e => setMatchDraft({ ...matchDraft, to: e.target.value })}><option value="">Choose candidate</option>{candidates.filter(item => item.its !== candidate.its).map(item => <option key={item.its} value={item.its}>{candidateName(item)} · ITS {item.its}</option>)}</select></label><label className="field">Matchmaking status<select value={matchDraft.status} onChange={e => setMatchDraft({ ...matchDraft, status: e.target.value })}><option value="">Choose status</option>{Object.entries(matchLabels).map(([status, label]) => <option key={status} value={status}>{status} · {label}</option>)}</select></label><button className="secondary" disabled={busy} onClick={onSaveMatch}>＋ Add matchmaking record</button></div>
      <h3>Follow-up</h3></>}
      <div className="followup-form">
        <label className="field">Conversation<textarea rows="4" value={followupDraft.conversation} onChange={e => setFollowupDraft({ ...followupDraft, conversation: e.target.value })} placeholder="Summarize the conversation"/></label>
        <label className="field">Communication (up to 20 characters)<input maxLength="20" value={followupDraft.communication} onChange={e => setFollowupDraft({ ...followupDraft, communication: e.target.value })} placeholder="e.g. Phone call"/></label>
        <label className="field">New challenge<textarea rows="3" value={followupDraft.newChallenge} onChange={e => setFollowupDraft({ ...followupDraft, newChallenge: e.target.value })} placeholder="Describe any new challenge"/></label>
        <label className="field">Mindset<textarea rows="3" value={followupDraft.mindset} onChange={e => setFollowupDraft({ ...followupDraft, mindset: e.target.value })} placeholder="Record the candidate's mindset"/></label>
        <label className="field">Preferred ITS<input inputMode="numeric" pattern="[1-9][0-9]{7}" maxLength="8" value={followupDraft.preferredIts} onChange={e => setFollowupDraft({ ...followupDraft, preferredIts: e.target.value })} placeholder="Optional 8-digit ITS"/></label>
        <button className="primary" disabled={busy} onClick={onSaveFollowup}>Save follow-up</button>
      </div>
      <div className="history-heading"><h3>Follow-up records</h3><button className="secondary" onClick={() => setHistoryOpen(true)}>View previous follow-up records</button></div>
      {historyOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setHistoryOpen(false) }}><section className="history-modal" role="dialog" aria-modal="true" aria-labelledby="followup-history-title"><div className="modal-head"><div><p className="eyebrow">ITS {candidate.its}</p><h2 id="followup-history-title">Follow-up history</h2></div><button className="modal-close" aria-label="Close follow-up history" onClick={() => setHistoryOpen(false)}>×</button></div>{candidate.followups?.length ? <ol className="question-history">{candidate.followups.map(item => <li key={item.id}><p>{item.conversation || 'No conversation summary'}</p>{item.communication && <p><strong>Communication:</strong> {item.communication}</p>}{item.newChallenge && <p><strong>New challenge:</strong> {item.newChallenge}</p>}{item.mindset && <p><strong>Mindset:</strong> {item.mindset}</p>}{item.preferredIts && <p><strong>Preferred ITS:</strong> {item.preferredIts}</p>}<small>{item.memberIts != null && <>Member ITS {item.memberIts} · </>}{formatDateTime(item.dateCreated)}</small></li>)}</ol> : <p className="empty-inline">No previous follow-up records.</p>}</section></div>}
      {canWork && <><h3>Activity history</h3>{candidate.activity?.length ? <ol className="question-history">{candidate.activity.map(item => <li key={item.id}><p>{activityText(item)}</p><small>{item.memberName || (item.memberIts != null && `Member ITS ${item.memberIts}`) || 'Unknown member'}{item.memberName && item.memberIts != null ? ` · ITS ${item.memberIts}` : ''} · {formatDateTime(item.dateCreated)}</small></li>)}</ol> : <p className="empty-inline">No activity entries yet.</p>}</>}
    </section>
    </div>
  </>
}
