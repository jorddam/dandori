// The arithmetic behind drag to reorder: where a row lands, how the others slide, and the order that is saved.
import { describe, expect, it } from 'vitest'
import { dropIndex, reordered, slide } from './sortable'

describe('drag to reorder', () => {
  it('lands below every row whose middle it has passed, but never among the completed rows', () => {
    expect(dropIndex([10, 30, 50], 5, 3)).toBe(0)
    expect(dropIndex([10, 30, 50], 35, 3)).toBe(2)
    expect(dropIndex([10, 30, 50], 99, 3)).toBe(3)
    expect(dropIndex([10, 30, 50], 99, 2)).toBe(2)          // the last row is completed: the drop stops above it
  })
  it('slides the rows between the old and the new place by the height of the dragged row', () => {
    // rows 0 1 2 3, row 1 dragged down to after row 3 (target 3 among the other three)
    expect([0, 2, 3].map(j => slide(j, 1, 3, 40))).toEqual([0, -40, -40])
    // row 3 dragged up to the top
    expect([0, 1, 2].map(j => slide(j, 3, 0, 40))).toEqual([40, 40, 40])
    // dropped back where it started: nothing moves
    expect([0, 2, 3].map(j => slide(j, 1, 1, 40))).toEqual([0, 0, 0])
  })
  it('saves the list in its new order', () => {
    expect(reordered(['a', 'b', 'c', 'd'], 1, 3)).toEqual(['a', 'c', 'd', 'b'])
    expect(reordered(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c'])
  })
})
