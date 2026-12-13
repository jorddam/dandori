// The repeat engine: given a rule and a date, when does the task fall next.
import type { Rule } from './types'
import { addDays, addMonths, clampDay, dayNumber, daysInMonth, iso, parts, weekNumber, weekday } from './dates'

/** The nth given weekday of a month; nth = -1 is the last one. Null when the month has no such day (a 5th Friday). */
function nthWeekday(y: number, m: number, nth: number, wd: number): string | null {
  const dim = daysInMonth(y, m)
  if (nth === -1) { for (let d = dim; d > dim - 7; d--) if (weekday(iso(y, m, d)) === wd) return iso(y, m, d); return null }
  const first = weekday(iso(y, m, 1)), d = 1 + ((wd - first + 7) % 7) + (nth - 1) * 7
  return d <= dim ? iso(y, m, d) : null
}
const monthIndex = (s: string) => { const p = parts(s); return p.y * 12 + p.m - 1 }
const fromMonthIndex = (t: number) => ({ y: Math.floor(t / 12), m: (t % 12 + 12) % 12 + 1 })

/** The day a monthly or yearly rule lands on in one month, or null. */
function inMonth(rule: Rule, y: number, m: number, fallbackDay: number): string | null {
  if (rule.nth != null && rule.weekday != null) return nthWeekday(y, m, rule.nth, rule.weekday)
  return clampDay(y, m, rule.monthDay ?? fallbackDay)
}

/** The next date strictly after `date`. `date` is taken as an occurrence, so "every 3 days" and "every other week" count from it. */
export function nextAfter(rule: Rule, date: string): string {
  const n = Math.max(1, rule.interval || 1)
  if (rule.freq === 'day') return addDays(date, n)
  if (rule.freq === 'week') {
    if (!rule.days || !rule.days.length) return addDays(date, 7 * n)
    const base = weekNumber(date)
    for (let i = 1; i <= 7 * n + 7; i++) {
      const d = addDays(date, i)
      if (rule.days.includes(weekday(d)) && (weekNumber(d) - base) % n === 0) return d
    }
    return addDays(date, 7 * n)
  }
  const p = parts(date)
  if (rule.freq === 'month') {
    for (let k = 0; k < 240; k++) {
      const t = fromMonthIndex(monthIndex(date) + k * n), c = inMonth(rule, t.y, t.m, p.d)
      if (c && c > date) return c
    }
    return addMonths(date, n)
  }
  const month = rule.month ?? p.m
  for (let k = 0; k < 40; k++) {
    const c = inMonth(rule, p.y + k * n, month, p.d)
    if (c && c > date) return c
  }
  return iso(p.y + n, month, 1)
}

/** The first date on or after `from` that fits the rule: where a new repeating task starts. */
export function firstOnOrAfter(rule: Rule, from: string): string {
  if (rule.freq === 'day') return from
  if (rule.freq === 'week') {
    if (!rule.days || !rule.days.length) return from
    for (let i = 0; i < 7; i++) { const d = addDays(from, i); if (rule.days.includes(weekday(d))) return d }
    return from
  }
  const p = parts(from)
  if (rule.freq === 'month') {
    if (rule.monthDay == null && rule.nth == null) return from
    for (let k = 0; k < 24; k++) { const t = fromMonthIndex(monthIndex(from) + k), c = inMonth(rule, t.y, t.m, p.d); if (c && c >= from) return c }
    return from
  }
  if (rule.month == null) return from
  for (let k = 0; k < 8; k++) { const c = inMonth(rule, p.y + k, rule.month, p.d); if (c && c >= from) return c }
  return from
}

/**
 * Where a repeating task goes when it is completed. Missed dates are skipped: the answer is never before `today`.
 * Null means the series is over (past its `until` date).
 */
export function nextDue(rule: Rule, due: string, today: string): string | null {
  const n = Math.max(1, rule.interval || 1)
  let next: string
  if (rule.fromCompletion) {
    next = rule.freq === 'day' ? addDays(today, n) : rule.freq === 'week' ? addDays(today, 7 * n)
      : rule.freq === 'month' ? addMonths(today, n) : addMonths(today, 12 * n)
  } else {
    next = nextAfter(rule, due)
    for (let guard = 0; next < today && guard < 5000; guard++) next = nextAfter(rule, next)
  }
  return rule.until && next > rule.until ? null : next
}

/** A rule in words, for when the text the user typed is not at hand. */
export function describe(rule: Rule): string {
  const n = rule.interval || 1, W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], bang = rule.fromCompletion ? '!' : ''
  const every = (unit: string) => n === 1 ? `every${bang} ${unit}` : n === 2 ? `every${bang} other ${unit}` : `every${bang} ${n} ${unit}s`
  const ord = (d: number) => d + (d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th')
  let s: string
  if (rule.freq === 'day') s = every('day')
  else if (rule.freq === 'week') {
    const d = rule.days || []
    s = d.length === 5 && [1, 2, 3, 4, 5].every(x => d.includes(x)) && n === 1 ? 'every weekday'
      : d.length ? `${n === 1 ? 'every' : n === 2 ? 'every other' : `every ${n} weeks on`} ${d.map(x => W[x]).join(', ')}` : every('week')
  } else if (rule.freq === 'month') {
    s = rule.nth != null && rule.weekday != null ? `${every('month')} on the ${rule.nth === -1 ? 'last' : ord(rule.nth)} ${W[rule.weekday]}`
      : rule.monthDay === 'last' ? `${every('month')} on the last day` : rule.monthDay ? `${every('month')} on the ${ord(rule.monthDay)}` : every('month')
  } else s = every('year')
  return rule.until ? `${s} until ${rule.until}` : s
}
export { dayNumber }
