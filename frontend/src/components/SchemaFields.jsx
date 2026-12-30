import { formatDate } from '../data/demoData'
import CandidatePhotos from './CandidatePhotos'

const genders = ['Male', 'Female']

export default function SchemaFields({ value, onChange, editing, role }) {
  const set = (key, next) => onChange({ ...value, [key]: next })
  const fixed = (label, shown) => <label className="field">{label}<input value={shown ?? ''} readOnly /></label>
  const input = (label, key, props) => <label className="field">{label}<input value={value[key] ?? ''} readOnly={!editing} onChange={e => set(key, e.target.value)} {...props} /></label>
  const area = (label, key) => <label className="field">{label}<textarea value={value[key] ?? ''} readOnly={!editing} maxLength="10000" onChange={e => set(key, e.target.value)} rows="2" /></label>

  return <>
    <CandidatePhotos value={value} onChange={onChange} editing={editing} />
    <div className="schema-groups">
      <details open><summary>ITS and personal details</summary><div className="form-grid">
        {fixed('ITS ID', value.its)}{fixed('English name', value.nameEn)}{fixed('Arabic name', value.nameAr)}{fixed('Age', value.age)}
        {fixed('Gender', genders[value.gender] ?? 'Not provided')}{fixed('Height', value.height)}{fixed('Marital status', value.maritalStatus)}
        {fixed('Jamaat', value.jamaat)}{fixed('Watan / location', value.watan)}{fixed('Address', value.address)}
      </div></details>
      <details><summary>Contact and record dates</summary><div className="form-grid">
        {value.contactVisible !== false && <>{fixed('Phone', value.phone)}{fixed('Email', value.email)}{fixed('WhatsApp', value.whatsapp)}</>}
        {value.contactVisible === false && <p className="contact-restricted">Contact details are available to the assigned counselor.</p>}
        {value.lastSyncedAt && fixed('Last synced from ITS', formatDate(value.lastSyncedAt))}
        {value.dateCreated && fixed('Candidate record created', formatDate(value.dateCreated))}
        {role !== 'Mudaresat' && value.registeredByIts && fixed('Registering member ITS ID', value.registeredByIts)}
      </div></details>
      <details open><summary>Candidate information</summary><div className="form-grid">
        {input('Branch', 'branch', { maxLength: 20 })}{input('Darajah', 'darajah', { type: 'number', min: 0, max: 65535, step: 1 })}
        {input('Mother’s name', 'motherName', { maxLength: 50 })}
        {area('Qualification', 'qualification')}{area('About yourself', 'about')}{area('Hobbies', 'hobbies')}
        {area('Spouse preferences', 'spousePreferences')}{area('Parents’ view', 'parentsView')}
      </div></details>
    </div>
  </>
}
