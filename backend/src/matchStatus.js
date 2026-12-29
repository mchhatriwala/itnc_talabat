export const MATCH_STATUSES = {
  1: 'Available',
  2: 'Shortlisted',
  3: 'Pending Meeting Request',
  4: 'Accepted Meeting Request',
  5: 'Nisbat Done',
}

export const isMatchStatus = value => Number.isInteger(value) && value >= 1 && value <= 5
export const mmStatusFor = status => status == null || status <= 2 ? 'Available' : 'Not Available'
export const matchStatusName = status => MATCH_STATUSES[status] ?? null
