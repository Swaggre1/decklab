# Optimizer 08 — bounded exhaustive search

The optimizer uses the existing `analyzeDeck` function for all ten supported metrics. The analysis hand size is the selected five or six cards; turn-zero utility always uses five. No simulation or win-rate assumptions enter the search.

## Ratio sweeps
Each quantity from 0 through 3 is evaluated for the chosen card. Optional compensating card changes by the negative of that quantity delta, preserving deck size. Rows violating declared copy bounds, deck size (40–60), group minimums or required-in-deck minimums are labeled infeasible. Unsupported sizes/quantities are not evaluated. A feasible row can be saved as a separate build with the source as baseline. Sweeps do not enforce statistical thresholds; those belong to constrained search.

## Constrained search
Only selected names vary, each over its inclusive min/max copies. All others remain fixed at their existing quantities. Zero-copy names can be added if present in the card pool. The raw search space is the product of the number of permitted quantities per selected name. Searches exceeding 4096 raw configurations are rejected. All configurations are checked; structural failures are skipped before statistical calculation. All cards, including locked cards, must obey bounds. Group names match exactly. A declared required-in-deck count is a hard minimum included quantity, even for zero-copy names; actual availability remains a separate statistical metric. A group constraint may require total copies and distinct names.

Metric constraints compare unrounded values against the specified threshold, with absolute tolerance 1e-12 for floating-point boundary comparisons. Maintain/improve thresholds use the current build, not a saved baseline. Brick burden is minimized and all other supported objectives maximized. Equal numeric objective values prefer fewer total absolute copy changes; other ties retain the first enumerated candidate. Missing objective or required metric values make a structurally valid candidate unknown, not zero. Optimality is established within the declared finite search space and floating-point precision only if all candidates are checked and none are unknown. The UI reports counts of checked, known feasible and unknown candidates. No feasible result is not necessarily proof if unknowns exist.

The search runs in a browser Web Worker. Cancellation terminates the worker and discards partial results. Changes to deck, hand or active build unmount the search component and terminate the worker; group edits clear prior results. Saved proposals are separate builds with a source snapshot as baseline. Search settings themselves are session-only in this version. No new dependencies. Pareto, sensitivity, general conditional metrics and more scalable search remain future milestones.

## Verification
Seven test groups: independent analytic exhaustive reference, locked names and group minimums, statistical floors and ceilings, missing metadata, zero-copy additions, cap rejection, ratio and exchange sweeps. Local full Vitest, lint, Vite build, worker and browser behavior should be checked before publishing.
