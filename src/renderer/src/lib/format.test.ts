import { describe, expect, it } from 'vitest'
import {
  displayVersion,
  formatBytes,
  formatCount,
  formatPercent,
  initials,
  placeholderHue,
  truncate
} from './format'

describe('formatBytes', () => {
  it('returns an em dash for unknown or non-positive values', () => {
    expect(formatBytes(null)).toBe('—')
    expect(formatBytes(undefined)).toBe('—')
    expect(formatBytes(0)).toBe('—')
    expect(formatBytes(-1)).toBe('—')
    expect(formatBytes(Number.NaN)).toBe('—')
  })

  it('formats raw bytes without a decimal point', () => {
    expect(formatBytes(500)).toBe('500 B')
  })

  it('scales to the largest fitting unit', () => {
    expect(formatBytes(1024 * 1024)).toBe('1.00 MB')
    expect(formatBytes(1536)).toBe('1.50 KB')
  })
})

describe('formatCount', () => {
  it('returns an em dash for unknown values', () => {
    expect(formatCount(null)).toBe('—')
    expect(formatCount(Number.NaN)).toBe('—')
  })

  it('keeps small values plain and compacts large ones', () => {
    expect(formatCount(999)).toBe('999')
    expect(formatCount(1500)).toBe('1.5K')
  })
})

describe('formatPercent', () => {
  it('rounds and appends a percent sign', () => {
    expect(formatPercent(42.4)).toBe('42 %')
    expect(formatPercent(null)).toBe('—')
  })
})

describe('displayVersion', () => {
  it('strips a leading v and falls back to an em dash', () => {
    expect(displayVersion('v1.2.3')).toBe('1.2.3')
    expect(displayVersion('1.2.3')).toBe('1.2.3')
    expect(displayVersion(null)).toBe('—')
  })
})

describe('initials', () => {
  it('uses the first letters of the first two words', () => {
    expect(initials('Adobe Photoshop')).toBe('AP')
  })

  it('uses two letters for a single word', () => {
    expect(initials('winrar')).toBe('WI')
  })

  it('falls back to a question mark when nothing usable remains', () => {
    expect(initials('')).toBe('?')
    expect(initials('   ')).toBe('?')
  })
})

describe('placeholderHue', () => {
  it('is deterministic and always inside the hue range', () => {
    const hue = placeholderHue('some-project')
    expect(hue).toBe(placeholderHue('some-project'))
    expect(hue).toBeGreaterThanOrEqual(0)
    expect(hue).toBeLessThan(360)
  })
})

describe('truncate', () => {
  it('leaves short strings untouched', () => {
    expect(truncate('abc', 5)).toBe('abc')
  })

  it('cuts long strings and appends an ellipsis', () => {
    expect(truncate('abcdefghij', 5)).toBe('abcde…')
  })
})
