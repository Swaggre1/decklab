import { describe, expect, it } from 'vitest'
import { combinations, drawDistribution, hypergeometric, probabilityAtLeast } from './probability'

// Independent reference: enumerate subsets of distinct physical cards, rather
// than using combinations or the hypergeometric formula under test.
function enumerateHands(N: number, K: number, h: number): number[] {
  const counts = Array<number>(h + 1).fill(0)
  let total = 0
  function visit(next: number, left: number, hits: number): void {
    if (left === 0) {
      counts[hits]++
      total++
      return
    }
    for (let i = next; i <= N - left; i++) {
      visit(i + 1, left - 1, hits + Number(i < K))
    }
  }
  visit(0, h, 0)
  return counts.map(count => count / total)
}

describe('combinations', () => {
  it('counts unordered selections exactly', () => {
    expect(combinations(40, 5)).toBe(658008n)
    expect(combinations(60, 6)).toBe(50063860n)
    expect(combinations(0, 0)).toBe(1n)
    expect(combinations(2, 3)).toBe(0n)
  })
})

describe('opening-hand probabilities', () => {
  it('matches independently derived one-of and two-of probabilities', () => {
    expect(probabilityAtLeast(40, 1, 5, 1)).toBeCloseTo(5 / 40, 14)
    expect(probabilityAtLeast(60, 1, 5, 1)).toBeCloseTo(5 / 60, 14)
    expect(hypergeometric(60, 2, 5, 2)).toBeCloseTo((5 / 60) * (4 / 59), 14)
    expect(probabilityAtLeast(40, 1, 6, 1)).toBeCloseTo(6 / 40, 14)
  })
  it('handles empty, certain and impossible events', () => {
    expect(probabilityAtLeast(40, 0, 5, 1)).toBe(0)
    expect(probabilityAtLeast(40, 40, 5, 5)).toBe(1)
    expect(probabilityAtLeast(40, 3, 5, 4)).toBe(0)
    expect(probabilityAtLeast(40, 3, 5, 0)).toBe(1)
    expect(hypergeometric(40, 3, 0, 0)).toBe(1)
    expect(hypergeometric(40, 3, 5, -1)).toBe(0)
    expect(drawDistribution(0, 0, 0)).toEqual([1])
  })
  it('rejects invalid inputs', () => {
    expect(() => hypergeometric(40, 41, 5, 1)).toThrow(RangeError)
    expect(() => hypergeometric(40, 3, 41, 1)).toThrow(RangeError)
    expect(() => hypergeometric(40, 3, 5, 0.5)).toThrow(RangeError)
    expect(() => probabilityAtLeast(-1, 0, 0, 1)).toThrow(RangeError)
    expect(() => probabilityAtLeast(40, 3, 5, -1)).toThrow(RangeError)
    expect(() => drawDistribution(61, 3, 5)).toThrow(RangeError)
    expect(() => combinations(40, -1)).toThrow(RangeError)
  })
  it('normalizes distributions across all supported deck sizes and realistic hands', () => {
    for (let N = 0; N <= 60; N++) {
      for (let K = 0; K <= N; K++) {
        for (let h = 0; h <= Math.min(N, 6); h++) {
          const distribution = drawDistribution(N, K, h)
          expect(distribution.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)
        }
      }
    }
  })
  it('matches exhaustive physical-card enumeration for small decks', () => {
    for (let N = 0; N <= 10; N++) {
      for (let K = 0; K <= N; K++) {
        for (let h = 0; h <= N; h++) {
          const reference = enumerateHands(N, K, h)
          for (let k = 0; k <= h; k++) {
            expect(hypergeometric(N, K, h, k)).toBeCloseTo(reference[k], 13)
            expect(probabilityAtLeast(N, K, h, k)).toBeCloseTo(reference.slice(k).reduce((a,b) => a+b, 0), 13)
          }
        }
      }
    }
  })
})
