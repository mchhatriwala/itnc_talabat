const ITS_URL = 'https://api2.attaiseerulburhani.com/its/'
const GENDERS = { M: 0, F: 1 }

const text = (value, max) => String(value ?? '').trim().slice(0, max) || null
const smallInt = value => {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 && number <= 65_535 ? number : null
}

function ageFrom(dateOfBirth) {
  const born = new Date(dateOfBirth)
  if (!dateOfBirth || Number.isNaN(born.getTime())) return null
  const [year, month, day] = String(dateOfBirth).slice(0, 10).split('-').map(Number)
  const now = new Date()
  const hadBirthday = now.getUTCMonth() + 1 > month || (now.getUTCMonth() + 1 === month && now.getUTCDate() >= day)
  return now.getUTCFullYear() - year - (hadBirthday ? 0 : 1)
}

const unavailable = () => Object.assign(new Error('ITS API unavailable'), { code: 'its_unavailable' })

export async function fetchMumin(its, key) {
  if (!key) throw unavailable()
  const url = `${ITS_URL}?${new URLSearchParams({ data: 'itsdata', id: its, key })}`
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) }).catch(() => { throw unavailable() })
  const body = await response.json().catch(() => null)
  if (body?.status === 'EMPTY_RESULT' || body?.status === 'MALFORMED_ITS_ID') return null
  if (!response.ok || body?.status !== 'OK' || !body.data) throw unavailable()

  const data = body.data
  return {
    its,
    nameEn: text(data.FullNameEN, 50),
    nameAr: text(data.FullNameAR, 50),
    age: ageFrom(data.DateOfBirth),
    gender: GENDERS[data.Gender] ?? null,
    height: smallInt(data.Height),
    maritalStatus: text(data.MaritalStatus, 20),
    jamaatId: smallInt(data.JamaatId),
    jamaat: text(data.Jamaat, 50),
    address: text(data.Address, 500),
    watan: text(data.Watan, 50),
    phone: text(data.Mobile, 20) ?? text(data.Landline, 20),
    email: text(data.Email, 50),
    whatsapp: text(data.WhatsApp, 20),
  }
}
