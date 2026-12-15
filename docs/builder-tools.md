# Builder tools — combined release 14

Requires Visual 12 (Extra Deck support). Includes the Visual 13 interaction and artwork-cache changes so Visual 13 need not be installed separately. No new npm dependencies and no saved-workspace schema change.

## Test hands
Open Deck builder → Test hands. A new hand draws five uniformly sampled physical Main Deck copies without replacement. The sixth card is sampled from the remaining pool, not the Extra Deck. Locked slots keep their exact physical copies while other slots are sampled from the remaining deck; previously unlocked cards may be drawn again. Conditioned draws are not representative random opening hands. Locking alone does not change the current sample. New hand resets locks. Hand audits use assigned roles, first/additional copy utility, timing and garnet requirements; they do not simulate combos. Unknown assignments are explicitly indicated. Notes and outcomes are session-only and are exported as JSON alongside the deck; export before leaving the hand tool. Repeated ratings of the same hand are possible and are not a win-rate statistic.

## Compare builds
Choose a different saved build or the frozen baseline. Quantity changes are shown separately by Main/Extra Deck. Statistical comparisons use the shared mathematical engine and current selected hand size; each build uses its own assignments, so differences can reflect changes to weights as well as card counts. No deck is mutated.

## Quick ratios
Select a Main Deck card, expand Compare this card's ratios, choose a metric and optionally a replacement card. Results use the existing ratio sweep and optimization constraints. Apply is enabled only for a structurally feasible candidate; ordinary editing is still possible in the deck builder. No change is made until Apply is clicked. Unassigned values are not zero.

## Verification
New pure operations are strict-TypeScript checked; six automated test cases were executed in an independent Node assertion harness. Modified TSX syntax and CSS parsing checked. Run `npm test`, `npm run build`, `npm run lint`, and browser smoke tests locally. Expected cumulative suite: 83 tests in 13 files. Public database and artwork redistribution, full strategic modeling and persistence of hand-test logs are still unresolved.
