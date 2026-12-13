// Dates are local calendar days written "YYYY-MM-DD"; times are "HH:MM". All arithmetic runs on UTC midnights,
// so a daylight-saving change can never shift a day.
const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
export const parts = (s: string) => ({ y: +s.slice(0, 4), m: +s.slice(5, 7), d: +s.slice(8, 10) })
const DAY = 86400000
/** Days since 1970-01-01. */
export const dayNumber = (s: string) => { const p = parts(s); return Math.round(Date.UTC(p.y, p.m - 1, p.d) / DAY) }
export const fromDayNumber = (n: number) => { const t = new Date(n * DAY); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()) }
export const addDays = (s: string, n: number) => fromDayNumber(dayNumber(s) + n)
export const diffDays = (a: string, b: string) => dayNumber(a) - dayNumber(b)
/** 0 = Sunday. */
export const weekday = (s: string) => (((dayNumber(s) + 4) % 7) + 7) % 7
/** Counts weeks that start on Monday. */
export const weekNumber = (s: string) => Math.floor((dayNumber(s) + 3) / 7)
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
/** A day in a month, pulled back to the month's last day when the month is shorter (31 -> 30, 28). */
export const clampDay = (y: number, m: number, d: number | 'last') => { const n = daysInMonth(y, m); return iso(y, m, d === 'last' ? n : Math.min(d, n)) }
/** Moves by whole months, keeping the day where the month allows it. */
export function addMonths(s: string, n: number, day?: number | 'last'): string {
  const p = parts(s), t = p.y * 12 + (p.m - 1) + n
  return clampDay(Math.floor(t / 12), (t % 12 + 12) % 12 + 1, day ?? p.d)
}
export const today = (now: Date = new Date()) => iso(now.getFullYear(), now.getMonth() + 1, now.getDate())
export const nowTime = (now: Date = new Date()) => `${pad(now.getHours())}:${pad(now.getMinutes())}`

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "20:00" -> "8pm", "08:30" -> "8:30am". */
export function formatTime(t: string): string {
  const h = +t.slice(0, 2), m = t.slice(3, 5)
  return `${h % 12 || 12}${m === '00' ? '' : ':' + m}${h < 12 ? 'am' : 'pm'}`
}
/** How a date reads in a list: Today, Tomorrow, a weekday name for the coming week, otherwise "14 Dec". */
export function formatDate(s: string, ref: string = today()): string {
  const n = diffDays(s, ref)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  if (n > 1 && n < 7) return WEEKDAYS[weekday(s)]
  const p = parts(s)
  return `${p.d} ${MONTHS[p.m - 1].slice(0, 3)}${p.y === parts(ref).y ? '' : ' ' + p.y}`
}
export function formatLong(s: string): string { const p = parts(s); return `${WEEKDAYS[weekday(s)].slice(0, 3)} ${p.d} ${MONTHS[p.m - 1].slice(0, 3)}` }
