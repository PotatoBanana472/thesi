// Victorian public holidays, Melbourne metro (Australia/Melbourne local dates).
// Weekend holidays list BOTH the actual day and the substitute day, matching business.vic.gov.au.
// ponytail: hardcoded list, update every year (check business.vic.gov.au). Replace with a table if it gets annoying.
export const VIC_PUBLIC_HOLIDAYS = new Set([
  // 2026
  '2026-01-01', '2026-01-26', '2026-03-09', '2026-04-03', '2026-04-04', '2026-04-05', '2026-04-06',
  '2026-04-25', '2026-06-08', '2026-09-25', '2026-11-03', '2026-12-25', '2026-12-26', '2026-12-28',
  // 2027 (Grand Final Friday 24 Sep is tentative until the AFL confirms)
  '2027-01-01', '2027-01-26', '2027-03-08', '2027-03-26', '2027-03-27', '2027-03-28', '2027-03-29',
  '2027-04-25', '2027-06-14', '2027-09-24', '2027-11-02', '2027-12-25', '2027-12-26', '2027-12-27',
  '2027-12-28',
])

// Queensland public holidays (qld.gov.au, checked 11 Dec 2026), plus the Gold Coast Show day (a local holiday on the Gold Coast).
// ponytail: whole days only, so the Christmas Eve 6pm-midnight part-day is left out; the Ekka (Brisbane only) is left out and Brisbane gets the Gold Coast
// Show day. Only matters for rules marked public-holidays-excepted (council imports never are); split QLD by city if drivers post those.
export const QLD_PUBLIC_HOLIDAYS = new Set([
  // 2026
  '2026-01-01', '2026-01-26', '2026-04-03', '2026-04-04', '2026-04-05', '2026-04-06', '2026-04-25',
  '2026-05-04', '2026-08-28', '2026-10-05', '2026-12-25', '2026-12-26', '2026-12-28',
  // 2027
  '2027-01-01', '2027-01-26', '2027-03-26', '2027-03-27', '2027-03-28', '2027-03-29', '2027-04-26',
  '2027-05-03', '2027-08-27', '2027-10-04', '2027-12-25', '2027-12-26', '2027-12-27', '2027-12-28',
])
