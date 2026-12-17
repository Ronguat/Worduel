import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { drawWeighted, parseAnswers } from './words'

describe('answer lists', () => {
  it('reads optional weights and tolerates Windows line endings', () => {
    expect(parseAnswers('apple\r\nsaves 0.25\r\n\r\ncases 0.5')).toEqual([
      { word: 'apple', weight: 1 },
      { word: 'saves', weight: 0.25 },
      { word: 'cases', weight: 0.5 },
    ])
  })

  it('draws in proportion to weight, without repeats', () => {
    const list = parseAnswers('aaaaa\nbbbbb 0.25')
    let seq = 0
    const counts: Record<string, number> = { aaaaa: 0, bbbbb: 0 }
    for (let i = 0; i < 1000; i++) counts[drawWeighted(list, 1, () => ((seq = (seq + 0.6180339887) % 1)))[0]]++
    expect(counts.bbbbb / 1000).toBeCloseTo(0.2, 1)
    expect(drawWeighted(list, 2).sort()).toEqual(['aaaaa', 'bbbbb'])
  })

  it.each([4, 5, 6])('every %i-letter answer is a valid guess with a sane weight', (n) => {
    const valid = new Set(readFileSync(`src/words/valid${n}.txt`, 'utf8').split(/\r?\n/))
    for (const { word, weight } of parseAnswers(readFileSync(`src/words/answers${n}.txt`, 'utf8'))) {
      expect(word).toMatch(new RegExp(`^[a-z]{${n}}$`))
      expect(valid.has(word), word).toBe(true)
      expect(weight).toBeGreaterThan(0)
      expect(weight).toBeLessThanOrEqual(1)
    }
  })
})
