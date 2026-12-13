import { describe, expect, it } from 'vitest'
import { findDate, parseDue, parseQuickAdd, type ParseContext } from './parse'

// Sunday 13 December 2026, 11:00
const ctx: ParseContext = {
  today: '2026-12-13', now: '11:00',
  projects: [{ id: 'p-read', name: 'Reading' }, { id: 'p-home', name: 'Home' }, { id: 'p-hi', name: 'Home Improvement' }],
  sections: [{ id: 's-nov', name: 'Novels', projectId: 'p-read' }, { id: 's-rep', name: 'Repairs', projectId: 'p-hi' }],
  labels: [{ id: 'l-deep', name: 'deep' }],
}
const date = (s: string) => { const d = findDate(s, ctx); return d && d.due ? d.due.date + (d.due.time ? ' ' + d.due.time : '') : d ? 'none' : null }
const rule = (s: string) => findDate(s, ctx)?.due?.recur

describe('single dates', () => {
  it.each([
    ['today', '2026-12-13'], ['tomorrow', '2026-12-14'], ['tmr', '2026-12-14'],
    ['fri', '2026-12-18'], ['monday', '2026-12-14'], ['sunday', '2026-12-20'], ['this sunday', '2026-12-13'],
    ['next week', '2026-12-14'], ['next month', '2027-01-01'], ['next year', '2027-01-01'], ['next friday', '2026-12-18'],
    ['weekend', '2026-12-19'], ['next weekend', '2026-12-19'],
    ['in 3 days', '2026-12-16'], ['in 2 weeks', '2026-12-27'], ['in a month', '2027-01-13'],
    ['jan 3', '2027-01-03'], ['3 jan', '2027-01-03'], ['january 3rd', '2027-01-03'], ['dec 25', '2026-12-25'], ['dec 1', '2027-12-01'],
    ['jan 3 2028', '2028-01-03'], ['12/25', '2026-12-25'], ['1/15/27', '2027-01-15'], ['2027-02-10', '2027-02-10'],
    ['15th', '2026-12-15'], ['3rd', '2027-01-03'], ['end of month', '2026-12-31'],
  ])('%s', (text, want) => expect(date(text)).toBe(want))

  it('reads a time after or before the date', () => {
    expect(date('tomorrow 8pm')).toBe('2026-12-14 20:00')
    expect(date('tomorrow at 8:30am')).toBe('2026-12-14 08:30')
    expect(date('fri 14:00')).toBe('2026-12-18 14:00')
    expect(date('9 am friday')).toBe('2026-12-18 09:00')
    expect(date('jan 3 noon')).toBe('2027-01-03 12:00')
  })
  it('puts a bare time on today, or tomorrow once it has passed', () => {
    expect(date('8pm')).toBe('2026-12-13 20:00')
    expect(date('9am')).toBe('2026-12-14 09:00')
  })
  it('does not see dates in ordinary words and numbers', () => {
    for (const s of ['Buy milk', 'Chapter 8', 'march 5k training', 'call 555 1234', 'may need a new one', 'version 2', 'top 10 list'])
      expect(findDate(s, ctx)).toBeNull()
  })
  it('understands "no date"', () => expect(date('no date')).toBe('none'))
})

describe('repeats', () => {
  it.each([
    ['every day', '2026-12-13', { freq: 'day', interval: 1 }],
    ['daily', '2026-12-13', { freq: 'day', interval: 1 }],
    ['every 3 days', '2026-12-13', { freq: 'day', interval: 3 }],
    ['every other day', '2026-12-13', { freq: 'day', interval: 2 }],
    ['every weekday', '2026-12-14', { freq: 'week', interval: 1, days: [1, 2, 3, 4, 5] }],
    ['every week', '2026-12-13', { freq: 'week', interval: 1 }],
    ['every tue', '2026-12-15', { freq: 'week', interval: 1, days: [2] }],
    ['every other tue', '2026-12-15', { freq: 'week', interval: 2, days: [2] }],
    ['every mon, wed and fri', '2026-12-14', { freq: 'week', interval: 1, days: [1, 3, 5] }],
    ['every 2 weeks on thu', '2026-12-17', { freq: 'week', interval: 2, days: [4] }],
    ['every month', '2026-12-13', { freq: 'month', interval: 1, monthDay: 13 }],
    ['every 15th', '2026-12-15', { freq: 'month', interval: 1, monthDay: 15 }],
    ['every last day', '2026-12-31', { freq: 'month', interval: 1, monthDay: 'last' }],
    ['every 3rd friday', '2026-12-18', { freq: 'month', interval: 1, nth: 3, weekday: 5 }],
    ['every last friday', '2026-12-25', { freq: 'month', interval: 1, nth: -1, weekday: 5 }],
    ['every 3 months', '2026-12-13', { freq: 'month', interval: 3, monthDay: 13 }],
    ['every quarter', '2026-12-13', { freq: 'month', interval: 3, monthDay: 13 }],
    ['every jan 3', '2027-01-03', { freq: 'year', interval: 1, month: 1, monthDay: 3 }],
    ['every year', '2026-12-13', { freq: 'year', interval: 1, month: 12, monthDay: 13 }],
    ['every! 2 weeks', '2026-12-13', { freq: 'week', interval: 2, fromCompletion: true }],
    ['ev! 3 days', '2026-12-13', { freq: 'day', interval: 3, fromCompletion: true }],
  ])('%s', (text, first, want) => {
    const d = findDate(text, ctx)
    expect(d?.due?.date).toBe(first)
    expect(d?.due?.recur).toEqual(want)
    expect(d?.due?.text).toBe(text)
  })
  it('takes a time, a start and an end', () => {
    expect(date('every mon, wed and fri at 9am')).toBe('2026-12-14 09:00')
    expect(date('every morning')).toBe('2026-12-13 09:00')
    expect(date('every day starting jan 5')).toBe('2027-01-05')
    expect(date('every tue starting jan 1')).toBe('2027-01-05')
    expect(rule('every day until dec 20')?.until).toBe('2026-12-20')
    expect(rule('every day for 3 weeks')?.until).toBe('2027-01-02')
    expect(date('every weekday 8am until jan 31')).toBe('2026-12-14 08:00')
  })
  it('does not accept repeats it cannot keep', () => {
    expect(findDate('every 2 hours', ctx)).toBeNull()
    expect(findDate('every', ctx)).toBeNull()
  })
})

describe('quick add', () => {
  it('reads the whole line from the spec', () => {
    const p = parseQuickAdd('Read ZOO tomorrow 8pm p2 #Reading @deep', ctx)
    expect(p.content).toBe('Read ZOO')
    expect(p.due).toEqual({ date: '2026-12-14', time: '20:00' })
    expect(p.priority).toBe(2)
    expect(p.projectId).toBe('p-read')
    expect(p.labels).toEqual(['l-deep'])
  })
  it('matches the longest project name and a section in it', () => {
    const p = parseQuickAdd('Fix tap #Home Improvement /Repairs sat', ctx)
    expect(p.projectId).toBe('p-hi')
    expect(p.sectionId).toBe('s-rep')
    expect(p.content).toBe('Fix tap')
    expect(p.due?.date).toBe('2026-12-19')
  })
  it('lets a section pick its project', () => expect(parseQuickAdd('ZOO /Novels', ctx).projectId).toBe('p-read'))
  it('sends #inbox to the Inbox', () => expect(parseQuickAdd('note #inbox', ctx).projectId).toBe('inbox'))
  it('keeps an unknown #word as text and collects new labels', () => {
    const p = parseQuickAdd('Tidy #garage @chores @deep', ctx)
    expect(p.content).toBe('Tidy #garage')
    expect(p.newLabels).toEqual(['chores'])
    expect(p.labels).toEqual(['l-deep'])
  })
  it('prefers the last of two equal date phrases', () => {
    const p = parseQuickAdd('Review friday notes tomorrow', ctx)
    expect(p.content).toBe('Review friday notes')
    expect(p.due?.date).toBe('2026-12-14')
  })
  it('prefers the longer phrase', () => {
    const p = parseQuickAdd('Pay rent every month starting jan 1 p1', ctx)
    expect(p.content).toBe('Pay rent')
    expect(p.due?.date).toBe('2027-01-01')
    expect(p.due?.recur).toEqual({ freq: 'month', interval: 1, monthDay: 1 })
    expect(p.priority).toBe(1)
  })
  it('can leave the date alone', () => expect(parseQuickAdd('Call mom tomorrow', ctx, { skipDate: true }).content).toBe('Call mom tomorrow'))
  it('reports where each piece was found', () => {
    const p = parseQuickAdd('Water plants every 3 days p3', ctx)
    expect(p.spans).toEqual([{ start: 13, end: 25, kind: 'date' }, { start: 26, end: 28, kind: 'priority' }])
  })
})

describe('date field', () => {
  it('needs the whole text to be a date', () => {
    expect(parseDue('every other tue 9am', ctx)?.date).toBe('2026-12-15')
    expect(parseDue('soon tomorrow', ctx)).toBeUndefined()
    expect(parseDue('no date', ctx)).toBeNull()
  })
})
