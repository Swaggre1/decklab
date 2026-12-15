# Release 18 — Visual workbench

The builder is the main workspace for adding, inspecting, and comparing cards. Text imports are now available directly inside the visual builder; YDK import remains in Packages & candidates. New and imported builds open the visual builder by default.

- Live analysis uses the same `analyzeDeck` result and hand size as Overview. Missing metadata is displayed as unavailable, never zero. Turn-zero utility still uses five cards.
- All copies and Group copies are alternate views of the same deck; neither changes quantities. The grouped view shows one tile per included name with a count badge. Main and Extra Deck copy controls respect the existing structural limits.
- Library filters include Main/Extra eligibility, level/rank, type, attribute, effect-text search and locally cached artwork. Clear filters resets the query and page. Current Master Duel banlist enforcement is still not included.
- Undo/redo captures up to 30 previous deck snapshots for the mounted visual builder. A new edit clears redo. History is session-only and resets when changing builds or navigating away from the visual workspace. It covers changes to the deck made through builder tools, not workspace-level package creation/deletion, baseline capture, or preferences. Undo and redo update the active saved deck via the usual persistence path.
- Layout uses more horizontal space on desktop, a sticky inspector on wide screens, and narrower layouts with the inspector below the grids.

Verification: all 110 existing and new test groups ran using an independent Node assertion harness, strict non-UI TypeScript compilation passed, all 13 TSX files passed syntax checks, and CSS parsed successfully. Actual React/Vite build, Vitest, ESLint and browser appearance/interaction require local verification. No new dependencies, storage schema changes, or public card data/artwork distribution changes. Includes the Release 17 corrected strategy test.
