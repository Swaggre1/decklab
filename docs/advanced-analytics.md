# Analytics 07 — exact hand distributions

Adds two workspaces to the existing UI: Engine & reliability and Hand quality. Existing workspace/deck schema v1 and browser storage key are unchanged. The last remaining build is reset in place on deletion rather than allocating a new ID; a pristine empty build cannot be deleted through the interface. Existing IDs stay internal, except same-name builds receive display-only ordinal suffixes. Snapshot/backup controls are grouped in a collapsible section.

## Counting method

Each name with q copies contributes C(q,k) ways to select k physical copies. Start with one way to draw zero cards at score zero. For each name, update the state indexed by total cards drawn and total score, multiplying by C(q,k). After all names, divide the integer counts for the requested hand size by C(N,h). Scores must be nonnegative integers; weights are represented in half-point units. This computes exact combinatorial counts, not Monte Carlo estimates. Displayed percentages are rounded, and weighted charts group half-point outcomes into adjacent one-point bins (exact half-point probabilities are shown in the expandable table). Chart heights are scaled to the largest displayed bin.

- Distinct starter names: one per drawn name tagged independent starter, regardless of quantity drawn.
- Starter copies: each drawn copy tagged independent starter.
- Brick count: each drawn copy with assigned severity greater than zero. This includes useful cards assigned positive brick severity, and is not a hard-brick-only definition.
- Brick burden: sum of drawn copies times assigned severity.
- Duplicate copies: sum over names of max(0, copies drawn - 1).
- Non-engine copies: each drawn copy assigned the non-engine utility category; not a timing-restricted measure.
- Total weighted utility: per-name first-copy utility plus (copies drawn - 1) times additional-copy utility; summed across names. This uses the same formula as the existing expectation metric.
- Balanced hand: both the selected distinct starter minimum and non-engine copy minimum are satisfied. Count using a joint DP with two capped counters, rather than multiplying marginal probabilities. A card assigned both classifications can satisfy both counters. Defaults: one distinct starter name and two non-engine copies.
- Engine group access: probability of at least one drawn card explicitly tagged to that group; not necessarily a starter or a playable combo. Cards with no group are not included.
- Garnet availability: uses existing analysis engine and declared copy requirements; not a model of alternate combo routes.

Unknown relevant metadata produces unavailable distributions instead of treating unknown as zero. Zero-copy candidate cards do not contribute to opening-hand score distributions. Five- and six-card selected-hand analyses remain separate from the five-card turn-zero utility metric in Overview.

Tests: exhaustive physical hand enumeration for seven distributions and all hand sizes in a six-card overlapping-role test deck, all joint threshold pairs for those hand sizes, comparison to existing expected-value metrics on the 40-card demo, missing-metadata handling, and repeat final-build deletion. Existing application tests remain in place. No new dependencies.

Limitations: balanced hand is a configurable structural event, not playability or win rate. No custom arbitrary joint conditions, optimizer, undo/redo, premium threshold, group-constraint editor, or split engine/non-engine utility distribution yet. No schema migration required.
