# Mathematical engine — milestone 1

## Opening-hand probability

Inputs: N = number of cards in the main deck, K = copies matching a condition, h = cards drawn, k = copies matching the condition drawn. Sampling is uniform and without replacement. N is limited to 60; smaller synthetic decks and empty hands are permitted. The deck data model will separately enforce deck legality when appropriate.

`combinations(n, k)` returns the number of unordered selections as a BigInt. `hypergeometric(N, K, h, k)` evaluates C(K,k) C(N-K,h-k) / C(N,h). Impossible integer k values return zero. `probabilityAtLeast(N,K,h,minimum)` sums favorable integer counts before division. `drawDistribution(N,K,h)` returns P(X=k) for k = 0 through h. Invalid deck parameters and non-integer values are rejected. Probability results are JavaScript numbers, with normal floating-point precision and no presentation rounding.

A card's copies must be counted once per condition. These functions alone do not model joint access across overlapping roles, combo success, disruption resistance or weighted utility. Those need separate metrics. A six-card hand includes the going-second draw; turn-zero disruption must use five cards.

## Verification

`npm test` executes the Vitest suite: known reference values, invalid inputs, edge cases, normalization and independent exhaustive enumeration of distinct physical-card hands in small decks. Enumeration does not use the formula under test.

Reference: a one-of in 40 cards has probability 5/40; both copies of a two-of in 60 cards have probability (5/60)(4/59). All display rounding belongs in the user interface.
