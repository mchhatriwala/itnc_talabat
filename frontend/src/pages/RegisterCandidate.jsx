import SchemaFields from '../components/SchemaFields'

export default function RegisterCandidate({ role, step, setStep, draft, setDraft, busy, onLookup, onSubmit, existingCandidate, submittedIts, onOpenExisting, onDone }) {
  if (step === 4) return <>
    <div className="page-head"><p className="eyebrow">REGISTRATION SUBMITTED</p><h1>Registration received</h1>
      <p className="sub">Candidate registration has been submitted for admin review.</p>
    </div>
    <section className="form-section"><p>Candidate ITS ID: <strong>{submittedIts}</strong></p>
      <div className="form-actions"><button className="primary" onClick={onDone}>Back to dashboard</button></div>
    </section>
  </>
  const title = step === 1 ? 'Find candidate' : step === 2 ? 'Complete details' : 'Review registration'
  const description = step === 1 ? 'Enter the ITS ID to load the candidate’s details.' : step === 2 ? 'Check the fetched ITS details and add candidate information.' : 'Review the details before submitting.'
  return <>
    <div className="page-head"><p className="eyebrow">NEW REGISTRATION · STEP {step} OF 3</p><h1>{title}</h1><p className="sub">{description}</p></div>
    <div className="step-line" aria-label={`Step ${step} of 3`}>{['ITS lookup', 'Details', 'Review'].map((label, index) => <span key={label} className={step >= index + 1 ? 'current' : ''}>{index + 1}. {label}</span>)}</div>
    {step === 1 ? <form className="form-section" onSubmit={event => { event.preventDefault(); onLookup() }}><h2>ITS ID lookup</h2>
      <div className="lookup-row"><label className="field">ITS ID<input value={draft.its} inputMode="numeric" pattern="[1-9][0-9]{7}" maxLength="8" title="Enter an 8-digit ITS ID" placeholder="e.g. 30100482" required aria-invalid={Boolean(existingCandidate)} aria-describedby={existingCandidate ? 'already-registered' : undefined} onChange={e => setDraft({ its: e.target.value })}/></label><button className="primary" disabled={busy}>{busy ? 'Fetching…' : 'Fetch details'}</button></div>
      {existingCandidate && <p className="field-error" id="already-registered" role="alert">This candidate is already registered.{existingCandidate.nameEn ? ` ${existingCandidate.nameEn}` : ''} {existingCandidate.its ? <button className="text-button" type="button" onClick={onOpenExisting}>Open the existing record</button> : ' Ask an admin if you need access.'}</p>}
    </form> : step === 2 ? <section className="form-section"><h2>Fetched ITS and candidate details</h2>
      <SchemaFields value={draft} onChange={setDraft} editing role={role}/><div className="form-actions"><button className="secondary" onClick={() => setStep(1)}>Back</button><button className="primary" onClick={() => setStep(3)}>Review details</button></div>
    </section> : <section className="form-section"><h2>Registration summary</h2><SchemaFields value={draft} onChange={setDraft} editing={false} role={role}/>
      <div className="form-actions"><button className="secondary" disabled={busy} onClick={() => setStep(2)}>Back to edit</button><button className="primary" disabled={busy} onClick={onSubmit}>{busy ? 'Submitting…' : 'Submit for review'}</button></div>
    </section>}
  </>
}
