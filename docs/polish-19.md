# Release 19 — deckbuilder polish and artwork

The visual workspace uses three panes (card inspector, deck canvas, card library), with compact global navigation, consistent panel styling and less persistent visual clutter. Left-click inspects; right-click adds a library card or removes one physical deck copy. Double-click, drag-and-drop, explicit buttons and undo remain available. No calculation, optimizer or workspace schema changes.

## Local artwork

Stop the previous development server. Run `npm pkg set "scripts.dev=node scripts/dev.mjs"` once and then `npm run dev`. The wrapper uses the existing Vite configuration and adds a loopback-only artwork endpoint. Download buttons in the builder cache a selected card, the current deck, or the visible library page under `public/card-art.local/`. The cache reuses files, serializes batches, validates IDs against the local catalog, and stops on provider throttling. No exported list is needed. Keep the card cache and local database out of Git. The static GitHub Pages deployment cannot run this local endpoint, and artwork redistribution is not included in this release.

## Verification

Chromium with a synthetic library and bundled React: right-click addition/removal (Main and Extra), undo, 1440 and 390 px horizontal overflow checks, selected-card artwork request and visible-page caching (mocked provider). Node assertions: cache deduplication, catalog ID validation, manifest persistence, provider rate limiting, HTTP same-origin and loopback checks. Actual provider requests, Vite wrapper execution with the installed version, full build/lint and Vitest remain to be verified on the developer's computer.
