import { counselors, candidateName, canEditCandidate, canFillFollowupCandidate, canWorkCandidate } from '../data/demoData'
import Badge from '../components/Badge'
import SchemaFields from '../components/SchemaFields'

export default function CandidateDetail({ candidate, candidates, role, profile, setProfile, editing, setEditing, assignTo, setAssignTo, matchDraft, setMatchDraft, followupDraft, setFollowupDraft, question, setQuestion, questionOpen, setQuestionOpen, onBack, onSaveProfile, onApprove, onReturn, onSaveMatch, onSaveFollowup, onSaveQuestion }) {
  const canEdit = canEditCandidate(role, candidate)
  const canWork = canWorkCandidate(role, candidate)
  const canFillFollowup = canFillFollowupCandidate(role, candidate)
  return <>
    <button className="back" onClick={onBack}>← Back to {role === 'Mudaresat' ? 'my registrations' : 'candidates'}</button>
    <div className="page-head detail-head"><div><p className="eyebrow">ITS {candidate.its} · {candidate.branch || 'No branch'}</p><h1>{candidateName(candidate)}</h1><p className="sub">{candidate.age} years · {candidate.watan || candidate.address || 'Not provided'}</p></div><Badge>{candidate.status}</Badge></div>
    <div className="detail-grid"><section className="section"><h2>Candidate profile</h2><SchemaFields value={editing ? profile : candidate} onChange={setProfile} editing={editing} role={role}/>
      {canEdit && <div className="action-row">{editing ? <><button className="primary" onClick={onSaveProfile}>Save profile</button><button className="secondary" onClick={() => setEditing(false)}>Cancel</button></> : <button className="primary" onClick={() => setEditing(true)}>Edit profile</button>}</div>}
    </section>
    {(canWork || canFillFollowup) && <section className="section"><h2>{canFillFollowup && !canWork ? 'Follow-up questionnaire' : 'Candidate work'}</h2>
      {canWork && <><p className="sub">Assigned counselor: {candidate.counselor || 'Not assigned'}</p>
      {(role === 'Admin' || role === 'Super Admin') && candidate.status === 'Pending Review' && <><label className="field assignment">Assign counselor<select value={assignTo} onChange={e => setAssignTo(e.target.value)}><option value="">Choose a counselor</option>{counselors.map(name => <option key={name}>{name}</option>)}</select></label><div className="action-row"><button className="primary" onClick={onApprove}>Approve &amp; assign</button><button className="secondary" onClick={onReturn}>Return for correction</button></div></>}
      <h3>Matchmaking history</h3>{candidate.matchmaking?.length ? <ol className="question-history">{candidate.matchmaking.map(item => <li key={item.matchmaking_id}><p>{item.from_candidate_its} ↔ {item.to_candidate_its} · {item.matchmaking_status}</p><small>From member ITS {item.from_member_its ?? '—'} · to member ITS {item.to_member_its ?? '—'} · {item.date_created}</small></li>)}</ol> : <p className="empty-inline">No matchmaking history entries.</p>}
      <div className="question-form"><label className="field">Pair with candidate<select value={matchDraft.to} onChange={e => setMatchDraft({ ...matchDraft, to: e.target.value })}><option value="">Choose candidate</option>{candidates.filter(item => item.its !== candidate.its).map(item => <option key={item.its} value={item.its}>{candidateName(item)} · ITS {item.its}</option>)}</select></label><label className="field">Matchmaking status text (up to 20 characters)<input maxLength="20" value={matchDraft.status} onChange={e => setMatchDraft({ ...matchDraft, status: e.target.value })} placeholder="Enter status text"/></label><button className="secondary" onClick={onSaveMatch}>＋ Add matchmaking record</button></div>
      <h3>Follow-up</h3></>}
      {candidate.followup && <p className="form-help followup-meta">Created {candidate.followup.date_created} · Member ITS {candidate.followup.member_ITS ?? '—'} · Candidate ITS {candidate.followup.candidate_ITS}</p>}
      <div className="followup-form">
        <label className="field">Conversation<textarea rows="4" value={followupDraft.conversation} onChange={e => setFollowupDraft({ ...followupDraft, conversation: e.target.value })} placeholder="Summarize the conversation"/></label>
        <label className="field">Communication (up to 20 characters)<input maxLength="20" value={followupDraft.communication} onChange={e => setFollowupDraft({ ...followupDraft, communication: e.target.value })} placeholder="e.g. Phone call"/></label>
        <label className="field">New challenge<textarea rows="3" value={followupDraft.new_challenge} onChange={e => setFollowupDraft({ ...followupDraft, new_challenge: e.target.value })} placeholder="Describe any new challenge"/></label>
        <label className="field">Mindset<textarea rows="3" value={followupDraft.mindset} onChange={e => setFollowupDraft({ ...followupDraft, mindset: e.target.value })} placeholder="Record the candidate's mindset"/></label>
        <label className="field">Preferred ITS<input type="number" min="1" step="1" value={followupDraft.prefer_ITS} onChange={e => setFollowupDraft({ ...followupDraft, prefer_ITS: e.target.value })} placeholder="Optional preferred ITS"/></label>
        <button className="primary" onClick={onSaveFollowup}>{candidate.followup ? 'Update follow-up' : 'Save follow-up'}</button>
      </div>
      {canWork && <><h3>Questionnaire history</h3>{candidate.questionnaires?.length ? <ol className="question-history">{candidate.questionnaires.map(item => <li key={item.id}><p>{item.text}</p><small>{item.author} · {item.date}</small></li>)}</ol> : <p className="empty-inline">No questionnaire entries yet.</p>}
      {questionOpen ? <div className="question-form"><label className="field">Questionnaire note<textarea rows="3" value={question} onChange={e => setQuestion(e.target.value)} placeholder="Add the outcome or notes from this questionnaire"/></label><div className="action-row"><button className="primary" onClick={onSaveQuestion}>Save entry</button><button className="secondary" onClick={() => { setQuestionOpen(false); setQuestion('') }}>Cancel</button></div></div> : <button className="secondary" onClick={() => setQuestionOpen(true)}>＋ Add questionnaire entry</button>}</>}
    </section>}
    </div>
  </>
}
