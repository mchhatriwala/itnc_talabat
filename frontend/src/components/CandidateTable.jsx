import { candidateName, formatDate, reviewLabels } from '../data/demoData'
import Badge from './Badge'

const typeLabel = gender => gender == null ? '—' : Number(gender) === 0 ? 'Talabat' : 'Talebaat'

function PhotoThumb({ candidate }) {
  const photo = candidate.mainPhoto || candidate.itsPhoto
  return photo
    ? <img className="candidate-thumb" src={photo} alt="" />
    : <span className="candidate-thumb candidate-thumb-empty" aria-hidden="true">{candidateName(candidate).slice(0, 1).toUpperCase()}</span>
}

export default function CandidateTable({ candidates, showCounselor = false, onOpen }) {
  const showMm = candidates.some(candidate => candidate.mmStatus)
  return <div className="table-wrap"><table><thead><tr>
    <th>Candidate</th><th>Type</th><th>Branch</th><th>Location</th><th>Review state</th>{showMm && <th>Availability</th>}{showCounselor && <th>Counselor</th>}<th>Updated</th>
  </tr></thead><tbody>{candidates.map(candidate => <tr key={candidate.its}>
    <td data-label="Candidate"><button className="candidate-link" onClick={() => onOpen(candidate)}><PhotoThumb candidate={candidate}/><span><strong>{candidateName(candidate)}</strong><small>ITS {candidate.its}{candidate.age != null && ` · ${candidate.age} years`}</small></span></button></td>
    <td data-label="Type">{typeLabel(candidate.gender)}</td><td data-label="Branch">{candidate.branch || '—'}</td><td data-label="Location">{candidate.watan || 'Not provided'}</td><td data-label="Review state"><Badge>{reviewLabels[candidate.reviewStatus] ?? 'Unknown'}</Badge></td>{showMm && <td data-label="Availability">{candidate.mmStatus || '—'}</td>}{showCounselor && <td data-label="Counselor">{candidate.memberName || candidate.memberIts || 'Not assigned'}</td>}<td data-label="Updated">{formatDate(candidate.lastUpdated || candidate.dateCreated)}</td>
  </tr>)}</tbody></table>{!candidates.length && <p className="empty">No candidates found.</p>}</div>
}
