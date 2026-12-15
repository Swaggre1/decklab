# DeckLab 0.5 — Usability 09

This release changes presentation only. The deck/workspace schemas, saved data, probability and distribution algorithms, optimizer limits, worker protocol and deployment configuration are unchanged from Optimizer 08.

## Workflow
- Deck builder: import or add cards, select a name to edit, then inspect the overview. Copy bounds and review fields are in Advanced card settings. Unknown values remain unknown.
- Overview: three lead probabilities; additional weighted metrics and per-card contributions are expandable. Capture a frozen baseline directly from the comparison panel.
- Consistency: starter redundancy and engine access; brick distributions are expandable. Required deck-copy conditions are not actual combo-success probabilities.
- Hand quality: set minimum distinct starters and non-engine cards; inspect the chance of satisfying both together. Utility distributions are expandable. The sixth drawn card is never counted as turn-zero disruption.
- Optimizer: Compare one card, or Optimize multiple cards. In the latter, choose goal and size, adjustable card names, protected statistics, and review before running. Advanced statistical thresholds and package constraints remain available in step 3. Package changes continue to edit the current build, as in v0.4. The search itself only proposes a separate build. All ten metrics remain available in full result comparisons.

## Verification / acceptance
Run `npm test` (54 existing tests expected), `npm run build`, `npm run lint`. In the browser, load the synthetic deck, inspect every workspace, check all ten ratio metrics, and navigate back and forth through the search steps. Check that choices persist during navigation, search and cancel work, and saving a proposal preserves the source baseline. Refresh to confirm stored builds still load. Check both themes and a narrow viewport. No new automated browser tests are included in this release.
