import { describe, expect, it } from 'vitest'
import { formatTokenCount } from '../formatTokenCount'

describe('formatTokenCount', () => {
  it('returns plain string for numbers below 1000', () => {
    expect(formatTokenCount(0)).toBe('0')
    expect(formatTokenCount(142)).toBe('142')
    expect(formatTokenCount(999)).toBe('999')
  })

  it('formats thousands with K suffix to 1 decimal place', () => {
    expect(formatTokenCount(1000)).toBe('1.0K')
    expect(formatTokenCount(2598)).toBe('2.6K')
    expect(formatTokenCount(123456)).toBe('123.5K')
    expect(formatTokenCount(999999)).toBe('1000.0K')
  })

  it('formats millions with M suffix to 1 decimal place', () => {
    expect(formatTokenCount(1000000)).toBe('1.0M')
    expect(formatTokenCount(1234567)).toBe('1.2M')
    expect(formatTokenCount(12000000)).toBe('12.0M')
  })
})
