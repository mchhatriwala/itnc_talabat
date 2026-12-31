import { useEffect, useState } from 'react'
import { candidateName, formatDateTime } from '../data/demoData'

export function FollowupDetail({ candidate, busy, followupDraft, setFollowupDraft, onBack, onSave }) {
  const [historyOpen, setHistoryOpen] = useState(false)
  useEffect(() => {
    if (!historyOpen) return
    const closeOnEscape = event => { if (event.key === 'Escape') setHistoryOpen(false) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [historyOpen])
  return <>
    <button className="back" onClick={onBack}>← Back to candidate profile</button>
    <div className="page-head detail-head"><div><p className="eyebrow">ITS {candidate.its} · {candidate.branch || 'No branch'}</p><h1>{candidateName(candidate)}</h1><p className="sub">Add a follow-up or view previous records.</p></div></div>
    <section className="section followup-page-section"><h2>Add follow-up</h2><div className="followup-form">
      <label className="field">Conversation<textarea rows="4" value={followupDraft.conversation} onChange={event => setFollowupDraft({ ...followupDraft, conversation: event.target.value })} placeholder="Summarize the conversation"/></label>
      <label className="field">Communication (up to 20 characters)<input maxLength="20" value={followupDraft.communication} onChange={event => setFollowupDraft({ ...followupDraft, communication: event.target.value })} placeholder="e.g. Phone call"/></label>
      <label className="field">New challenge<textarea rows="3" value={followupDraft.newChallenge} onChange={event => setFollowupDraft({ ...followupDraft, newChallenge: event.target.value })} placeholder="Describe any new challenge"/></label>
      <label className="field">Mindset<textarea rows="3" value={followupDraft.mindset} onChange={event => setFollowupDraft({ ...followupDraft, mindset: event.target.value })} placeholder="Record the candidate's mindset"/></label>
      <label className="field">Preferred ITS<input inputMode="numeric" pattern="[1-9][0-9]{7}" maxLength="8" value={followupDraft.preferredIts} onChange={event => setFollowupDraft({ ...followupDraft, preferredIts: event.target.value })} placeholder="Optional 8-digit ITS"/></label>
      <button className="primary" disabled={busy} onClick={onSave}>Save follow-up</button>
    </div>
    <div className="history-heading"><h3>Follow-up records</h3><button className="secondary" onClick={() => setHistoryOpen(true)}>View previous follow-up records</button></div>
    {historyOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setHistoryOpen(false) }}><section className="history-modal" role="dialog" aria-modal="true" aria-labelledby="followup-history-title"><div className="modal-head"><div><p className="eyebrow">ITS {candidate.its}</p><h2 id="followup-history-title">Follow-up history</h2></div><button className="modal-close" aria-label="Close follow-up history" onClick={() => setHistoryOpen(false)}>×</button></div>{candidate.followups?.length ? <ol className="question-history">{candidate.followups.map(item => <li key={item.id}><p>{item.conversation || 'No conversation summary'}</p>{item.communication && <p><strong>Communication:</strong> {item.communication}</p>}{item.newChallenge && <p><strong>New challenge:</strong> {item.newChallenge}</p>}{item.mindset && <p><strong>Mindset:</strong> {item.mindset}</p>}{item.preferredIts && <p><strong>Preferred ITS:</strong> {item.preferredIts}</p>}<small>{item.memberName || (item.memberIts != null && `Member ITS ${item.memberIts}`)}{(item.memberName || item.memberIts != null) && ' · '}{formatDateTime(item.dateCreated)}</small></li>)}</ol> : <p className="empty-inline">No previous follow-up records.</p>}</section></div>}
    </section>
  </>
}
