/** Exact combinatorial counts; probabilities are returned as floating-point ratios. */
function assertInteger(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a nonnegative safe integer`)
  }
}

/** Number of unordered ways to choose k items from n. */
export function combinations(n: number, k: number): bigint {
  assertInteger('n', n)
  assertInteger('k', k)
  if (k > n) return 0n
  const m = Math.min(k, n - k)
  let result = 1n
  for (let i = 1; i <= m; i++) {
    result = (result * BigInt(n - m + i)) / BigInt(i)
  }
  return result
}

function validateDraw(N: number, K: number, h: number): void {
  assertInteger('Deck size', N)
  assertInteger('Relevant copies', K)
  assertInteger('Hand size', h)
  // DeckLab's supported main-deck range, including small synthetic test decks.
  if (N > 60 || K > N || h > N) {
    throw new RangeError('Require 0 <= K,h <= N <= 60')
  }
}

function ways(N: number, K: number, h: number, k: number): bigint {
  if (k < Math.max(0, h - (N - K)) || k > Math.min(K, h)) return 0n
  return combinations(K, k) * combinations(N - K, h - k)
}

/** P(X = k), sampling h cards without replacement from N, including K relevant copies. */
export function hypergeometric(N: number, K: number, h: number, k: number): number {
  validateDraw(N, K, h)
  if (!Number.isSafeInteger(k)) throw new RangeError('k must be an integer')
  return Number(ways(N, K, h, k)) / Number(combinations(N, h))
}

/** P(X >= minimum). Sum integer counts before dividing to avoid cancellation. */
export function probabilityAtLeast(N: number, K: number, h: number, minimum: number): number {
  validateDraw(N, K, h)
  assertInteger('Minimum draws', minimum)
  if (minimum === 0) return 1
  let favorable = 0n
  for (let k = Math.max(minimum, h - (N - K)); k <= Math.min(K, h); k++) {
    favorable += ways(N, K, h, k)
  }
  return Number(favorable) / Number(combinations(N, h))
}

/** Distribution indexed by the number of relevant copies drawn (0 through h). */
export function drawDistribution(N: number, K: number, h: number): number[] {
  validateDraw(N, K, h)
  return Array.from({ length: h + 1 }, (_, k) => hypergeometric(N, K, h, k))
}
