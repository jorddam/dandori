// Quick add: picks the date, repeat rule, time, priority, project, section and labels out of one typed line.
// The phrases follow Todoist's, so what works there works here.
import type { Due, Id, Priority, Rule } from './types'
import { INBOX } from './types'
import { addDays, addMonths, clampDay, iso, parts, weekday } from './dates'
import { firstOnOrAfter } from './recurrence'

export interface ParseContext {
  today: string
  now?: string                                  // "HH:MM"; lets a bare "8pm" roll to tomorrow once 8pm has passed
  projects?: { id: Id; name: string }[]
  sections?: { id: Id; name: string; projectId: Id }[]
  labels?: { id: Id; name: string }[]
}
export interface Span { start: number; end: number; kind: 'date' | 'priority' | 'project' | 'section' | 'label' }
export interface Parsed {
  content: string
  due?: Due | null                              // absent: no date phrase. null: the user typed "no date"
  priority?: Priority
  projectId?: Id
  sectionId?: Id
  labels: Id[]
  newLabels: string[]                           // typed @names that do not exist yet
  spans: Span[]
}

interface Word { t: string; start: number; end: number }
const pad = (n: number) => String(n).padStart(2, '0')
const WD: Record<string, number> = { sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6 }
const MO: Record<string, number> = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 }
const ORD: Record<string, number> = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5, '5th': 5, last: -1 }
const TIME_OF_DAY: Record<string, string> = { morning: '09:00', afternoon: '12:00', evening: '19:00', night: '22:00' }
type Unit = 'day' | 'week' | 'month' | 'year'
const UNITS: Record<string, Unit> = { day: 'day', days: 'day', week: 'week', weeks: 'week', wk: 'week', wks: 'week',
  month: 'month', months: 'month', mo: 'month', year: 'year', years: 'year', yr: 'year', yrs: 'year' }
const unit = (t?: string): Unit | undefined => (t ? UNITS[t] : undefined)
const addUnit = (d: string, n: number, u: Unit) => u === 'day' ? addDays(d, n) : u === 'week' ? addDays(d, 7 * n) : u === 'month' ? addMonths(d, n) : addMonths(d, 12 * n)
const has = (o: object, k?: string): k is string => !!k && Object.prototype.hasOwnProperty.call(o, k)

function words(text: string): Word[] {
  const out: Word[] = []
  for (const m of text.matchAll(/\S+/g)) out.push({ t: m[0].toLowerCase().replace(/,+$/, ''), start: m.index, end: m.index + m[0].length })
  return out
}
function dayTok(t?: string): { d: number; ord: boolean } | null {
  const m = /^(\d{1,2})(st|nd|rd|th)?$/.exec(t || '')
  return m && +m[1] >= 1 && +m[1] <= 31 ? { d: +m[1], ord: !!m[2] } : null
}

/** "8pm", "8:30 pm", "20:00", "at 9am", "noon". A bare number is never a time. */
function pTime(w: Word[], i: number): { n: number; time: string } | null {
  let k = i
  if (w[k]?.t === 'at') k++
  const a = w[k]?.t
  if (!a) return null
  if (a === 'noon') return { n: k - i + 1, time: '12:00' }
  if (a === 'midnight') return { n: k - i + 1, time: '00:00' }
  const m = /^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?$/.exec(a)
  if (!m) return null
  let h = +m[1], ap = m[3], used = k - i + 1
  const min = m[2] ? +m[2] : 0
  if (!ap && w[k + 1] && /^(am|pm)$/.test(w[k + 1].t)) { ap = w[k + 1].t; used++ }
  if ((!ap && !m[2]) || min > 59) return null
  if (ap) { if (h < 1 || h > 12) return null; h = (h % 12) + (ap[0] === 'p' ? 12 : 0) }
  else if (h > 23) return null
  return { n: used, time: `${pad(h)}:${pad(min)}` }
}

/** One calendar day: "today", "fri", "next week", "in 3 days", "jan 3", "3rd", "12/25", "2027-02-10". */
function pDate(w: Word[], i: number, today: string): { n: number; date: string } | null {
  const a = w[i]?.t, b = w[i + 1]?.t, c = w[i + 2]?.t
  if (!a) return null
  if (a === 'today') return { n: 1, date: today }
  if (a === 'tomorrow' || a === 'tmr' || a === 'tmrw') return { n: 1, date: addDays(today, 1) }
  if (a === 'yesterday') return { n: 1, date: addDays(today, -1) }
  const wd0 = weekday(today), p = parts(today)
  const coming = (wd: number, sameDayCounts = false) => { const d = (wd - wd0 + 7) % 7; return addDays(today, d === 0 && !sameDayCounts ? 7 : d) }
  const nextMonday = addDays(today, ((8 - wd0) % 7) || 7)
  if (a === 'next' && b) {
    if (b === 'week') return { n: 2, date: nextMonday }
    if (b === 'month') return { n: 2, date: addMonths(iso(p.y, p.m, 1), 1) }
    if (b === 'year') return { n: 2, date: iso(p.y + 1, 1, 1) }
    if (b === 'weekend') return { n: 2, date: addDays(nextMonday, 5) }
    if (has(WD, b)) return { n: 2, date: addDays(nextMonday, (WD[b] + 6) % 7) }
  }
  if (a === 'this' && b) {
    if (b === 'weekend') return { n: 2, date: coming(6, true) }
    if (has(WD, b)) return { n: 2, date: coming(WD[b], true) }
  }
  if (a === 'weekend') return { n: 1, date: coming(6, true) }
  if (has(WD, a)) return { n: 1, date: coming(WD[a]) }
  if (a === 'in' && b && c) {
    const num = b === 'a' || b === 'an' ? 1 : /^\d{1,3}$/.test(b) ? +b : 0, u = unit(c)
    if (num && u) return { n: 3, date: addUnit(today, num, u) }
  }
  if (a === 'end' && b === 'of' && c === 'month') return { n: 3, date: clampDay(p.y, p.m, 'last') }
  const year = (t?: string) => (/^20\d{2}$/.test(t || '') ? +t! : 0)
  // without a year, a month and day mean the next time that day comes round
  const monthDay = (m: number, d: number, y: number) => { if (y) return clampDay(y, m, d); const x = clampDay(p.y, m, d); return x < today ? clampDay(p.y + 1, m, d) : x }
  if (has(MO, a)) { const d = dayTok(b); if (d) { const y = year(c); return { n: y ? 3 : 2, date: monthDay(MO[a], d.d, y) } } }
  const da = dayTok(a)
  if (da && has(MO, b)) { const y = year(c); return { n: y ? 3 : 2, date: monthDay(MO[b], da.d, y) } }
  if (da && da.ord) { const x = clampDay(p.y, p.m, da.d); return { n: 1, date: x < today ? addMonths(iso(p.y, p.m, 1), 1, da.d) : x } }
  let m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(a)          // month/day, as written in the US
  if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) return { n: 1, date: monthDay(+m[1], +m[2], m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : 0) }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a)
  if (m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) return { n: 1, date: clampDay(+m[1], +m[2], +m[3]) }
  return null
}

/** "mon", "mon, wed and fri", "tue thu". */
function weekdayList(w: Word[], i: number): { n: number; days: number[] } | null {
  const days: number[] = []
  let k = i
  for (; k < w.length; k++) {
    const t = w[k].t
    if (t === 'and' && days.length && w[k + 1] && t.length) { if (has(WD, w[k + 1].t.split(',')[0])) continue; break }
    const bits = t.split(',').filter(Boolean)
    if (!bits.length || !bits.every(x => has(WD, x))) break
    for (const x of bits) if (!days.includes(WD[x])) days.push(WD[x])
  }
  while (k > i && w[k - 1].t === 'and') k--
  return days.length ? { n: k - i, days: days.sort((x, y) => x - y) } : null
}

/** A repeat: "every day", "every other tue", "every 15th", "every! 2 weeks", "daily", then optional time, start and end. */
function pRecur(w: Word[], i: number, today: string): { n: number; due: Due } | null {
  let k = i
  const head = w[k]?.t
  if (!head) return null
  let rule: Rule, time: string | undefined
  const fromCompletion = head[head.length - 1] === '!'
  const plain: Record<string, [Unit, number]> = { daily: ['day', 1], weekly: ['week', 1], monthly: ['month', 1], yearly: ['year', 1], annually: ['year', 1], quarterly: ['month', 3] }
  if (has(plain, head)) { rule = { freq: plain[head][0], interval: plain[head][1] }; k++ }
  else if (/^(every|ev)!?$/.test(head)) {
    k++
    let n = 1
    if (w[k]?.t === 'other') { n = 2; k++ }
    else if (/^\d{1,3}$/.test(w[k]?.t || '') && unit(w[k + 1]?.t)) { n = +w[k].t; k++ }
    const t = w[k]?.t, u = unit(t), next = w[k + 1]?.t
    if (!t || n < 1) return null
    if (u) {
      rule = { freq: u, interval: n }; k++
      if (u === 'week') { const j = w[k]?.t === 'on' ? k + 1 : k, d = weekdayList(w, j); if (d) { rule.days = d.days; k = j + d.n } }
      if (u === 'month' && w[k]?.t === 'on') {
        const j = w[k + 1]?.t === 'the' ? k + 2 : k + 1, d = dayTok(w[j]?.t)
        if (d) { rule.monthDay = d.d; k = j + 1 } else if (w[j]?.t === 'last' && w[j + 1]?.t === 'day') { rule.monthDay = 'last'; k = j + 2 }
      }
    }
    else if (t === 'quarter') { rule = { freq: 'month', interval: 3 }; k++ }
    else if (/^(weekday|workday)s?$/.test(t)) { rule = { freq: 'week', interval: 1, days: [1, 2, 3, 4, 5] }; k++ }
    else if (t === 'weekend') { rule = { freq: 'week', interval: 1, days: [6] }; k++ }
    else if (has(TIME_OF_DAY, t)) { rule = { freq: 'day', interval: 1 }; time = TIME_OF_DAY[t]; k++ }
    else if (t === 'last' && next === 'day') { rule = { freq: 'month', interval: n, monthDay: 'last' }; k += 2 }
    else if (has(ORD, t) && has(WD, next)) { rule = { freq: 'month', interval: n, nth: ORD[t], weekday: WD[next] }; k += 2 }
    else if (has(MO, t) && dayTok(next)) { rule = { freq: 'year', interval: n, month: MO[t], monthDay: dayTok(next)!.d }; k += 2 }
    else if (dayTok(t) && has(MO, next)) { rule = { freq: 'year', interval: n, month: MO[next], monthDay: dayTok(t)!.d }; k += 2 }
    else if (dayTok(t)?.ord) { rule = { freq: 'month', interval: n, monthDay: dayTok(t)!.d }; k++ }
    else { const d = weekdayList(w, k); if (!d) return null; rule = { freq: 'week', interval: n, days: d.days }; k += d.n }
    if (fromCompletion) rule.fromCompletion = true
  } else return null

  let start: string | undefined, until: string | undefined, span: { num: number; u: Unit } | undefined
  for (let guard = 0; guard < 4; guard++) {
    const t = w[k]?.t
    if (!t) break
    const tm = time ? null : pTime(w, k)
    if (tm) { time = tm.time; k += tm.n; continue }
    if (/^(starting|starts|from)$/.test(t)) { const d = pDate(w, k + 1, today); if (d) { start = d.date; k += 1 + d.n; continue } }
    if (/^(until|till|ending|ends)$/.test(t)) { const d = pDate(w, k + 1, today); if (d) { until = d.date; k += 1 + d.n; continue } }
    if (t === 'for' && /^\d{1,3}$/.test(w[k + 1]?.t || '') && unit(w[k + 2]?.t)) { span = { num: +w[k + 1].t, u: unit(w[k + 2].t)! }; k += 3; continue }
    break
  }
  const first = firstOnOrAfter(rule, start ?? today)
  // pin the day now, so "every month" started on the 31st does not drift to the 28th for good after one February
  if (rule.freq === 'month' && rule.monthDay == null && rule.nth == null) rule.monthDay = parts(first).d
  if (rule.freq === 'year' && rule.month == null) { rule.month = parts(first).m; rule.monthDay = parts(first).d }
  if (span) until = addDays(addUnit(first, span.num, span.u), -1)
  if (until) rule.until = until
  return { n: k - i, due: { date: first, ...(time ? { time } : {}), recur: rule } }
}

/** Finds the date phrase in a line. The longest phrase wins; between equals, the one typed last. */
export function findDate(text: string, ctx: ParseContext): { start: number; end: number; due: Due | null } | null {
  const w = words(text)
  let best: { i: number; n: number; due: Due | null } | null = null
  for (let i = 0; i < w.length; i++) {
    let hit: { n: number; due: Due | null } | null = null
    if (w[i].t === 'no' && (w[i + 1]?.t === 'date' || w[i + 1]?.t === 'due')) hit = { n: 2, due: null }
    if (!hit) hit = pRecur(w, i, ctx.today)
    if (!hit) {
      const d = pDate(w, i, ctx.today)
      if (d) { const t = pTime(w, i + d.n); hit = { n: d.n + (t ? t.n : 0), due: { date: d.date, ...(t ? { time: t.time } : {}) } } }
    }
    if (!hit) {
      const t = pTime(w, i)
      if (t) {
        const d = pDate(w, i + t.n, ctx.today)
        const date = d ? d.date : ctx.now && t.time <= ctx.now ? addDays(ctx.today, 1) : ctx.today
        hit = { n: t.n + (d ? d.n : 0), due: { date, time: t.time } }
      }
    }
    if (hit && (!best || hit.n >= best.n)) best = { i, ...hit }
  }
  if (!best) return null
  const start = w[best.i].start, end = w[best.i + best.n - 1].end
  if (best.due && best.due.recur) best.due.text = text.slice(start, end).toLowerCase().replace(/\s+/g, ' ')
  return { start, end, due: best.due }
}

/** Parses a date field on its own ("every other tue 9am"); the whole text must be the date. */
export function parseDue(text: string, ctx: ParseContext): Due | null | undefined {
  const hit = findDate(text, ctx)
  return hit && !text.slice(0, hit.start).trim() && !text.slice(hit.end).trim() ? hit.due : undefined
}

export function parseQuickAdd(text: string, ctx: ParseContext, opts: { skipDate?: boolean } = {}): Parsed {
  const out: Parsed = { content: '', labels: [], newLabels: [], spans: [] }
  let masked = text
  const take = (start: number, end: number, kind: Span['kind']) => {
    out.spans.push({ start, end, kind }); masked = masked.slice(0, start) + ' '.repeat(end - start) + masked.slice(end)
  }
  const boundary = (s: string, i: number) => i >= s.length || /\s/.test(s[i])
  for (const m of [...masked.matchAll(/(^|\s)(p[1-4])(?=\s|$)/gi)]) {
    out.priority = +m[2][1] as Priority; take(m.index + m[1].length, m.index + m[0].length, 'priority')
  }
  for (const m of [...masked.matchAll(/(^|\s)@([^\s@#]+)/g)]) {
    const name = m[2], found = (ctx.labels || []).find(l => l.name.toLowerCase() === name.toLowerCase())
    if (found) { if (!out.labels.includes(found.id)) out.labels.push(found.id) } else if (!out.newLabels.some(n => n.toLowerCase() === name.toLowerCase())) out.newLabels.push(name)
    take(m.index + m[1].length, m.index + m[0].length, 'label')
  }
  // "#" and "/" are followed by the longest project or section name that matches, so names with spaces work
  const longest = <T extends { name: string }>(list: T[], at: number): T | undefined => {
    const rest = masked.slice(at).toLowerCase()
    return list.filter(x => x.name && rest.startsWith(x.name.toLowerCase()) && boundary(rest, x.name.length)).sort((a, b) => b.name.length - a.name.length)[0]
  }
  const projects = [{ id: INBOX, name: 'Inbox' }, ...(ctx.projects || [])]
  for (const m of [...masked.matchAll(/(^|\s)#/g)]) {
    const at = m.index + m[0].length, p = longest(projects, at)
    if (p) { out.projectId = p.id; take(at - 1, at + p.name.length, 'project') }
  }
  for (const m of [...masked.matchAll(/(^|\s)\//g)]) {
    const at = m.index + m[0].length, pool = (ctx.sections || []).filter(s => !out.projectId || s.projectId === out.projectId), s = longest(pool, at)
    if (s) { out.sectionId = s.id; out.projectId = s.projectId; take(at - 1, at + s.name.length, 'section') }
  }
  if (!opts.skipDate) {
    const d = findDate(masked, ctx)
    if (d) { out.due = d.due; take(d.start, d.end, 'date') }
  }
  out.content = masked.replace(/\s+/g, ' ').trim()
  out.spans.sort((a, b) => a.start - b.start)
  return out
}
