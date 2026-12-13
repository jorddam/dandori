import { describe, expect, it } from 'vitest'
import { buildLabel } from './build'

describe('buildLabel', () => {
  it('shortens a build stamp to date and minute', () => {
    expect(buildLabel('2026-12-13T16:45:10.123Z')).toBe('2026-12-13 16:45 UTC')
  })
  it('leaves an unstamped build alone', () => {
    expect(buildLabel('dev')).toBe('dev')
  })
})
