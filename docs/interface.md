# Foundation 05: first interface

React state holds the active deck, selected card, selected workspace, and hand size. `analyzeDeck` runs only when structural validation succeeds and the selected hand fits the supported 0–60-card range. All numerical outputs come from the established mathematical module. Drafts below 40 cards can be analyzed if there are enough cards for the selected hand. Unknown metadata remains null; unavailable outputs are shown as a dash. Individual role access is not necessarily playable access. Five-card turn-zero utility is unchanged by the six-card toggle.

The workspace supports text/file imports, explicit replacement confirmation, card quantity and metadata editing, a fictional fully assigned reference deck, annotated and plain-text exports, and an Overview. Zero-copy candidates remain editable and are excluded from plain-text exports. Annotated exports preserve constraints, although group constraint editing is deferred. No automatic strategic assignments are made.

**Session only:** export an annotated file before refreshing or leaving. Local persistence, multiple saved decks, baseline comparison, undo/redo, group constraint editing, and advanced analytics are future milestones. No new dependencies are needed for this batch.

## Local verification

1. Run `npm test` (three new fixture tests), `npm run build`, and `npm run lint`.
2. Start `npm run dev`, load the synthetic demo (40 cards, 14 names), and open Overview. Combined garnet availability should be 87.50% for five cards and 85.00% for six; turn-zero utility must remain unchanged. Starter access is 1 - C(28,h)/C(40,h).
3. Change the required deck target quantity to 2. Deck size becomes 41; garnet reliability increases. Return it to 1. Set one starter's roles to unknown and verify starter access becomes unavailable. Restore the tag.
4. Export annotated TXT and reimport it. Confirm that values, constraints, and roles survive. Import a plain list to verify missing weights do not become zero.
5. Check invalid min/max, a deck over 60, and a deck smaller than the hand. Analysis should be withheld rather than crashing.
