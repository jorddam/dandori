import { describe, expect, it } from 'vitest'
import { describe as words, firstOnOrAfter, nextAfter, nextDue } from './recurrence'
import type { Rule } from './types'

describe('nextDue', () => {
  it('moves a daily task to today when it was overdue, and to tomorrow when it was due today', () => {
    const r: Rule = { freq: 'day', interval: 1 }
    expect(nextDue(r, '2026-12-10', '2026-12-13')).toBe('2026-12-13')
    expect(nextDue(r, '2026-12-13', '2026-12-13')).toBe('2026-12-14')
  })
  it('keeps "every 3 days" on its own rhythm', () => expect(nextDue({ freq: 'day', interval: 3 }, '2026-12-01', '2026-12-13')).toBe('2026-12-13'))
  it('skips missed weeks', () => expect(nextDue({ freq: 'week', interval: 1, days: [1] }, '2026-12-07', '2026-12-16')).toBe('2026-12-21'))
  it('handles every other Tuesday', () => expect(nextDue({ freq: 'week', interval: 2, days: [2] }, '2026-12-15', '2026-12-15')).toBe('2026-12-29'))
  it('walks through several weekdays', () => {
    const r: Rule = { freq: 'week', interval: 1, days: [1, 3, 5] }
    expect(nextAfter(r, '2026-12-14')).toBe('2026-12-16')
    expect(nextAfter(r, '2026-12-18')).toBe('2026-12-21')
  })
  it('skips weekends for weekdays', () => expect(nextAfter({ freq: 'week', interval: 1, days: [1, 2, 3, 4, 5] }, '2026-12-18')).toBe('2026-12-21'))
  it('keeps the 31st through short months', () => {
    const r: Rule = { freq: 'month', interval: 1, monthDay: 31 }
    expect(nextAfter(r, '2027-01-31')).toBe('2027-02-28')
    expect(nextAfter(r, '2027-02-28')).toBe('2027-03-31')
  })
  it('finds the last day and the nth weekday', () => {
    expect(nextAfter({ freq: 'month', interval: 1, monthDay: 'last' }, '2027-01-31')).toBe('2027-02-28')
    expect(nextAfter({ freq: 'month', interval: 1, nth: 3, weekday: 5 }, '2026-12-18')).toBe('2027-01-15')
    expect(nextAfter({ freq: 'month', interval: 1, nth: -1, weekday: 5 }, '2026-12-25')).toBe('2027-01-29')
    expect(nextAfter({ freq: 'month', interval: 1, nth: 5, weekday: 5 }, '2027-01-29')).toBe('2027-04-30')
  })
  it('counts months and years by the interval', () => {
    expect(nextAfter({ freq: 'month', interval: 3, monthDay: 13 }, '2026-12-13')).toBe('2027-03-13')
    expect(nextAfter({ freq: 'year', interval: 1, month: 2, monthDay: 29 }, '2028-02-29')).toBe('2029-02-28')
  })
  it('counts "every!" from the day of completion', () => {
    expect(nextDue({ freq: 'week', interval: 2, fromCompletion: true }, '2026-12-01', '2026-12-13')).toBe('2026-12-27')
    expect(nextDue({ freq: 'month', interval: 1, fromCompletion: true }, '2026-12-01', '2027-01-31')).toBe('2027-02-28')
  })
  it('ends the series after its last day', () => {
    expect(nextDue({ freq: 'day', interval: 1, until: '2026-12-13' }, '2026-12-13', '2026-12-13')).toBeNull()
    expect(nextDue({ freq: 'day', interval: 1, until: '2026-12-14' }, '2026-12-13', '2026-12-13')).toBe('2026-12-14')
  })
})

describe('firstOnOrAfter', () => {
  it('starts on the day itself when it fits', () => {
    expect(firstOnOrAfter({ freq: 'week', interval: 1, days: [0] }, '2026-12-13')).toBe('2026-12-13')
    expect(firstOnOrAfter({ freq: 'month', interval: 1, monthDay: 13 }, '2026-12-13')).toBe('2026-12-13')
    expect(firstOnOrAfter({ freq: 'month', interval: 1, monthDay: 1 }, '2026-12-13')).toBe('2027-01-01')
  })
})

describe('describe', () => {
  it('puts a rule into words', () => {
    expect(words({ freq: 'week', interval: 2, days: [2] })).toBe('every other Tue')
    expect(words({ freq: 'week', interval: 1, days: [1, 2, 3, 4, 5] })).toBe('every weekday')
    expect(words({ freq: 'month', interval: 1, monthDay: 15 })).toBe('every month on the 15th')
    expect(words({ freq: 'day', interval: 3, fromCompletion: true })).toBe('every! 3 days')
  })
})
