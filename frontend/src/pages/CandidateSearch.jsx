import { useEffect, useMemo, useState } from 'react'
import * as api from '../api'
import { candidateName, matchLabels, reviewLabels } from '../data/demoData'

const blankFilters = { ageMin: '', ageMax: '', its: '', name: '', jamaat: '', branch: '', darajahMin: '', darajahMax: '', gender: '', mmStatus: '' }
const latestPairs = candidate => {
  const latest = new Map()
  for (const item of candidate.matchmaking ?? []) {
    const otherIts = item.fromCandidateIts === candidate.its ? item.toCandidateIts
      : item.toCandidateIts === candidate.its ? item.fromCandidateIts : null
    if (otherIts != null && !latest.has(otherIts)) latest.set(otherIts, item)
  }
  return latest
}

export default function CandidateSearch({ role, candidates: myCandidates, initialTarget, onTargetOpened, onUnauthorized, onOpenCandidate }) {
  const [filters, setFilters] = useState(blankFilters)
  const [results, setResults] = useState([])
  const [allCandidates, setAllCandidates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTarget, setActiveTarget] = useState(null)
  const [sourceCandidate, setSourceCandidate] = useState(null)
  const [sourceDetail, setSourceDetail] = useState(null)
  const [modalLoading, setModalLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState('')

  const search = async (nextFilters = filters) => {
    setLoading(true)
    setError('')
    try {
      setResults(await api.searchMatchCandidates(nextFilters))
    } catch (requestError) {
      if (requestError.status === 401) onUnauthorized?.(requestError)
      else setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    search(blankFilters)
    api.listMatchCandidates().then(setAllCandidates, requestError => {
      if (requestError.status === 401) onUnauthorized?.(requestError)
    })
  }, [])

  useEffect(() => {
    if (!initialTarget) return
    openShortlist(initialTarget)
    onTargetOpened?.()
  }, [initialTarget])

  useEffect(() => {
    if (!activeTarget) return
    const closeOnEscape = event => { if (event.key === 'Escape') closeModal() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [activeTarget])

  const canSource = candidate => candidate.reviewStatus === 'approved' && candidate.gender != null
    && (role !== 'Counselor' || candidate.memberIts != null)
  const eligibleSources = useMemo(() => myCandidates.filter(candidate =>
    canSource(candidate) && activeTarget?.gender != null
      && Number(candidate.gender) !== Number(activeTarget.gender)), [myCandidates, activeTarget, role])
  const sourceGenders = useMemo(() => new Set(myCandidates
    .filter(canSource)
    .map(candidate => Number(candidate.gender))), [myCandidates, role])
  const hasOppositeSource = target => target.gender != null && sourceGenders.has(1 - Number(target.gender))

  const currentPairs = useMemo(() => sourceDetail ? latestPairs(sourceDetail) : new Map(), [sourceDetail])
  const shortlists = useMemo(() => [...currentPairs.values()].filter(item => [2, 3, 4].includes(item.status) && item.fromCandidateIts === sourceCandidate?.its), [currentPairs, sourceCandidate])
  const selectedPair = activeTarget ? currentPairs.get(activeTarget.its) : null
  const activeSelectedPair = selectedPair?.status === 1 ? null : selectedPair

  const openShortlist = target => {
    setActiveTarget(target)
    setSourceCandidate(null)
    setSourceDetail(null)
    setModalError('')
  }

  const closeModal = () => {
    setActiveTarget(null)
    setSourceCandidate(null)
    setSourceDetail(null)
    setModalError('')
  }

  const selectSource = async candidate => {
    setSourceCandidate(candidate)
    setModalLoading(true)
    setModalError('')
    try {
      setSourceDetail(await api.getCandidate(candidate.its))
    } catch (requestError) {
      if (requestError.status === 401) onUnauthorized?.(requestError)
      else setModalError(requestError.message)
    } finally {
      setModalLoading(false)
    }
  }

  const savePairStatus = async (status, target = activeTarget) => {
    if (!sourceCandidate || !target) return
    setSaving(true)
    setModalError('')
    try {
      const record = await api.addMatchmaking(sourceCandidate.its, { toIts: target.its, status })
      setSourceDetail(current => ({ ...current, matchmaking: [record, ...(current.matchmaking ?? [])] }))
    } catch (requestError) {
      if (requestError.status === 401) onUnauthorized?.(requestError)
      else setModalError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const updateFilter = (key, value) => setFilters(current => ({ ...current, [key]: value }))

  return <>
    <div className="page-head"><p className="eyebrow">CANDIDATE MATCHING</p><h1>Search candidates</h1><p className="sub">Find a candidate, then choose one of your opposite-gender candidates to shortlist them.</p></div>
    <form className="search-filters" onSubmit={event => { event.preventDefault(); search() }}>
      <label className="field">Age from<input type="number" min="1" max="120" step="1" value={filters.ageMin} onChange={event => updateFilter('ageMin', event.target.value)}/></label>
      <label className="field">Age to<input type="number" min="1" max="120" step="1" value={filters.ageMax} onChange={event => updateFilter('ageMax', event.target.value)}/></label>
      <label className="field">ITS<input type="text" inputMode="numeric" pattern="[1-9][0-9]{7}" maxLength="8" value={filters.its} onChange={event => updateFilter('its', event.target.value)} placeholder="8-digit ITS"/></label>
      <label className="field">Name<input maxLength="100" value={filters.name} onChange={event => updateFilter('name', event.target.value)} placeholder="Candidate name"/></label>
      <label className="field">Jamaat<input maxLength="50" value={filters.jamaat} onChange={event => updateFilter('jamaat', event.target.value)} placeholder="Jamaat name"/></label>
      <label className="field">Jamea branch<input maxLength="20" value={filters.branch} onChange={event => updateFilter('branch', event.target.value)} placeholder="Branch"/></label>
      <label className="field">Darajah from<input type="number" min="0" max="65535" step="1" value={filters.darajahMin} onChange={event => updateFilter('darajahMin', event.target.value)}/></label>
      <label className="field">Darajah to<input type="number" min="0" max="65535" step="1" value={filters.darajahMax} onChange={event => updateFilter('darajahMax', event.target.value)}/></label>
      <label className="field">Type<select value={filters.gender} onChange={event => updateFilter('gender', event.target.value)}><option value="">All</option><option value="0">Talabat</option><option value="1">Talebaat</option></select></label>
      {role !== 'Counselor' && <label className="field">Availability<select value={filters.mmStatus} onChange={event => updateFilter('mmStatus', event.target.value)}><option value="">All</option><option>Available</option><option>Not Available</option></select></label>}
      <div className="search-actions"><button className="primary" disabled={loading}>Search</button><button className="text-button" type="button" onClick={() => { setFilters(blankFilters); search(blankFilters) }}>Clear filters</button></div>
    </form>
    <section className="search-results" aria-live="polite">
      <div className="search-results-head"><h2>Results</h2>{!loading && <span>{results.length} candidates</span>}</div>
      {loading ? <p className="sub" role="status">Searching candidates…</p> : error ? <div role="alert"><p className="sub">{error}</p><button className="secondary" onClick={() => search()}>Try again</button></div>
        : results.length ? <div className="search-result-list">{results.map(candidate => <article className="search-result-card" key={candidate.its}>
          <div className="search-result-main"><div className="search-result-title"><h3>{candidateName(candidate)}</h3><span>ITS {candidate.its}</span></div><p>{[candidate.gender == null ? null : Number(candidate.gender) === 0 ? 'Talabat' : 'Talebaat', candidate.age ? `${candidate.age} years` : null, candidate.jamaat, candidate.branch, candidate.darajah != null ? `Darajah ${candidate.darajah}` : null].filter(Boolean).join(' · ') || 'Details not provided'}</p></div>
          <div className="search-result-meta"><span className="badge">{reviewLabels[candidate.reviewStatus] ?? 'Unknown'}</span><button className="secondary" onClick={() => onOpenCandidate(candidate)}>View profile</button><button className="secondary" disabled={!hasOppositeSource(candidate)} title={!hasOppositeSource(candidate) ? 'An approved opposite-gender candidate must be assigned to you.' : undefined} onClick={() => openShortlist(candidate)}>Shortlist</button></div>
        </article>)}</div> : <p className="empty">No candidates match these filters.</p>}
    </section>
    {activeTarget && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeModal() }}><section className="shortlist-modal" role="dialog" aria-modal="true" aria-labelledby="shortlist-dialog-title">
      <div className="modal-head"><div><p className="eyebrow">SHORTLIST</p><h2 id="shortlist-dialog-title">{candidateName(activeTarget)}</h2><p className="sub">Choose one of your opposite-gender candidates.</p></div><button className="modal-close" aria-label="Close shortlist" onClick={closeModal}>×</button></div>
      {!sourceCandidate ? eligibleSources.length ? <div className="source-candidate-list">{eligibleSources.map(candidate => <button className="source-candidate" type="button" key={candidate.its} onClick={() => selectSource(candidate)}><span><strong>{candidateName(candidate)}</strong><small>ITS {candidate.its}{candidate.watan ? ` · ${candidate.watan}` : ''}</small></span><span aria-hidden="true">→</span></button>)}</div> : <p className="empty-inline">No approved opposite-gender candidates are assigned to you.</p>
        : <><button className="back source-back" onClick={() => { setSourceCandidate(null); setSourceDetail(null); setModalError('') }}>← Choose another candidate</button><div className="source-shortlist-head"><div><h3>{candidateName(sourceCandidate)}</h3><p>Shortlist <strong>{shortlists.filter(item => item.status === 2).length} / 3</strong></p></div></div>
          {modalLoading ? <p className="sub" role="status">Loading shortlist…</p> : sourceDetail && <>
            {activeSelectedPair?.status === 2 && activeSelectedPair.fromCandidateIts === sourceCandidate.its ? <button className="primary shortlist-add" disabled={saving} onClick={() => savePairStatus(3)}>{saving ? 'Sending…' : 'Send meeting request'}</button> : activeSelectedPair?.status === 2 ? <p className="match-note">This candidate is shortlisted by the other side.</p> : activeSelectedPair?.status === 3 && activeSelectedPair.fromCandidateIts === sourceCandidate.its ? <p className="match-note">Meeting request sent · Waiting for a response.</p> : activeSelectedPair?.status === 3 ? <p className="match-note">Incoming meeting request · Review it from the candidate profile.</p> : activeSelectedPair?.status === 4 ? <p className="match-note">Meeting request accepted. Either counselor can mark Nisbat done from the candidate profile.</p> : activeSelectedPair ? <p className="match-note">{matchLabels[activeSelectedPair.status] ?? 'Match in progress'}</p> : <button className="primary shortlist-add" disabled={saving || shortlists.filter(item => item.status === 2).length >= 3} onClick={() => savePairStatus(2)}>{saving ? 'Saving…' : shortlists.filter(item => item.status === 2).length >= 3 ? 'Shortlist full · 3 / 3' : 'Add to shortlist'}</button>}
            <h4>Current shortlist</h4>{shortlists.length ? <ul className="active-shortlists">{shortlists.map(item => { const otherIts = item.fromCandidateIts === sourceCandidate.its ? item.toCandidateIts : item.fromCandidateIts; const candidate = allCandidates.find(match => match.its === otherIts); const target = candidate || { its: otherIts, nameEn: `ITS ${otherIts}` }; return <li key={otherIts}><span><strong>{candidateName(target)}</strong><small>ITS {otherIts}</small></span><div className="shortlist-actions">{item.status === 2 && item.fromCandidateIts === sourceCandidate.its && <button className="secondary" disabled={saving} onClick={() => { setActiveTarget(target); savePairStatus(3, target) }}>Send meeting request</button>}{item.status === 3 && <span className="match-note">Meeting request pending</span>}{item.status === 4 && <span className="match-note">Meeting request accepted</span>}</div></li> })}</ul> : <p className="empty-inline">No candidates shortlisted yet.</p>}
          </>}
        </>}
      {modalError && <p className="modal-error" role="alert">{modalError}</p>}
    </section></div>}
  </>
}
