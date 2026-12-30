export const MATCH_STATUSES = {
  1: 'Available',
  2: 'Shortlisted',
  3: 'Pending Meeting Request',
  4: 'Meeting Request Accepted',
  5: 'Nisbat Done',
}

export const isMatchStatus = value => Number.isInteger(value) && Object.hasOwn(MATCH_STATUSES, value)
export const mmStatusFor = status => status == null || status <= 2 ? 'Available' : 'Not Available'
export const matchStatusName = status => MATCH_STATUSES[status] ?? null
