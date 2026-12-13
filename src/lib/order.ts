// Positions in a list are short strings that sort as text. A new position can always be made between two others,
// so moving one task never renumbers its neighbours (which would collide when two devices reorder at once).
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

/** A position after `a` and before `b`. Null means the start or the end of the list. */
export function between(a: string | null, b: string | null): string {
  if (a != null && b != null && a >= b) b = null
  let out = ''
  for (let i = 0; i < 64; i++) {
    const lo = a != null && i < a.length ? DIGITS.indexOf(a[i]) : 0
    const hi = b != null && i < b.length ? DIGITS.indexOf(b[i]) : 62
    if (hi - lo > 1) return out + DIGITS[(lo + hi) >> 1]
    out += DIGITS[lo]
    if (hi - lo === 1) b = null        // already below b: from here on only "after a" matters
  }
  return out + 'V'
}
export const after = (a: string | null) => between(a, null)
export const before = (b: string | null) => between(null, b)
