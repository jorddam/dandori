import { describe, expect, it } from 'vitest'
import { Clock } from './hlc'
import { after, before, between } from './order'
import { applyOp, applyOps } from './merge'
import { block, inline, notes } from './markdown'
import { addDays, addMonths, formatDate, formatTime, weekday, weekNumber } from './dates'
import type { Entity, Op, Task } from './types'

describe('dates', () => {
  it('does day arithmetic across months, years and clock changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-14', 1)).toBe('2027-03-15')      // US clocks change on the 14th
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
    expect(weekday('2026-12-13')).toBe(0)
    expect(weekNumber('2026-12-14') - weekNumber('2026-12-13')).toBe(1)   // weeks start on Monday
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
  })
  it('formats for lists', () => {
    expect(formatDate('2026-12-13', '2026-12-13')).toBe('Today')
    expect(formatDate('2026-12-14', '2026-12-13')).toBe('Tomorrow')
    expect(formatDate('2026-12-18', '2026-12-13')).toBe('Friday')
    expect(formatDate('2026-12-25', '2026-12-13')).toBe('25 Dec')
    expect(formatDate('2027-01-03', '2026-12-13')).toBe('3 Jan 2027')
    expect(formatTime('20:00')).toBe('8pm')
    expect(formatTime('08:30')).toBe('8:30am')
    expect(formatTime('00:05')).toBe('12:05am')
  })
})

describe('clock', () => {
  it('never repeats and always moves forward, even when the device clock stands still or runs behind', () => {
    let t = 1000
    const c = new Clock('aa', () => t)
    const a = c.next(), b = c.next()
    expect(b > a).toBe(true)
    c.observe(new Clock('bb', () => 9000).next())
    expect(c.next() > a).toBe(true)
    t = 500
    const d = c.next()
    expect(parseInt(d.slice(0, 9), 36)).toBe(9000)
  })
})

describe('order', () => {
  it('always finds a position in between', () => {
    let lo: string | null = null, hi: string | null = null
    const a = between(null, null)
    expect(after(a) > a).toBe(true)
    expect(before(a) < a).toBe(true)
    lo = a; hi = after(a)
    for (let i = 0; i < 200; i++) { const m = between(lo, hi); expect(m > lo! && m < hi!).toBe(true); if (i % 2) lo = m; else hi = m }
  })
  it('keeps a long run of appends and prepends in order', () => {
    const keys: string[] = [between(null, null)]
    for (let i = 0; i < 300; i++) keys.push(after(keys[keys.length - 1]))
    for (let i = 0; i < 300; i++) keys.unshift(before(keys[0]))
    expect([...keys].sort()).toEqual(keys)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('merge', () => {
  const op = (id: string, f: Record<string, unknown>): Op => ({ id, e: 'task', k: 't1', f })
  it('keeps both edits when two devices change different fields', () => {
    const a = op('000000002-0000-ipad', { content: 'Renamed' }), b = op('000000003-0000-mac', { priority: 1 })
    const base = applyOp(undefined, op('000000001-0000-ipad', { content: 'First', priority: 4 })) as Task
    const one = applyOp(applyOp(base, a), b) as Task, two = applyOp(applyOp(base, b), a) as Task
    expect(one).toEqual(two)
    expect([one.content, one.priority]).toEqual(['Renamed', 1])
  })
  it('lets the later change win on the same field, whatever order they arrive in', () => {
    const early = op('000000002-0000-ipad', { content: 'early' }), late = op('000000002-0001-ipad', { content: 'late' })
    expect((applyOp(applyOp(undefined, early), late) as Task).content).toBe('late')
    expect((applyOp(applyOp(undefined, late), early) as Task).content).toBe('late')
  })
  it('breaks a tie between devices the same way everywhere', () => {
    const x = op('000000002-0000-ipad', { content: 'ipad' }), y = op('000000002-0000-mac', { content: 'mac' })
    expect((applyOp(applyOp(undefined, x), y) as Task).content).toBe((applyOp(applyOp(undefined, y), x) as Task).content)
  })
  it('is safe to apply twice and does not bring back a deleted task', () => {
    const map = new Map<string, Entity>()
    const ops = [op('000000001-0000-a', { content: 'x' }), op('000000005-0000-a', { deleted: true }), op('000000003-0000-b', { deleted: false, content: 'stale edit' })]
    applyOps(map, ops); applyOps(map, [...ops].reverse())
    const t = map.get('t1') as Task
    expect(t.deleted).toBe(true)
    expect(t.content).toBe('stale edit')
  })
  it('reports nothing touched when a change is old news', () => {
    const map = new Map<string, Entity>()
    applyOps(map, [op('000000005-0000-a', { content: 'new' })])
    expect(applyOps(map, [op('000000001-0000-a', { content: 'old' })]).size).toBe(0)
  })
})

describe('markdown', () => {
  it('formats links, bold, italic and code', () => {
    expect(inline('**Read** *ZOO* `ch 3`')).toBe('<strong>Read</strong> <em>ZOO</em> <code>ch 3</code>')
    expect(inline('[site](https://example.com/a)')).toBe('<a href="https://example.com/a" target="_blank" rel="noopener noreferrer">site</a>')
    expect(inline('see https://example.com/x.')).toBe('see <a href="https://example.com/x" target="_blank" rel="noopener noreferrer">example.com/x</a>.')
  })
  it('never lets typed text become HTML or a script link', () => {
    expect(inline('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;')
    expect(inline('[x](javascript:alert(1))')).toBe('[x](javascript:alert(1))')
    expect(block('a\n<b>')).toBe('a<br>&lt;b&gt;')
  })
  it('renders project notes with headings and lists, still escaped', () => {
    expect(notes('Planned · Static\n\n## Objective\nFind the **worst** spot\n- one\n- <two>\nafter'))
      .toBe('<p>Planned · Static</p><h4>Objective</h4><p>Find the <strong>worst</strong> spot</p><ul><li>one</li><li>&lt;two&gt;</li></ul><p>after</p>')
    expect(notes('# <script>x</script>')).toBe('<h4>&lt;script&gt;x&lt;/script&gt;</h4>')
  })
})
