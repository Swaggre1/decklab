# Builder 15: packages, candidates, and deck exchange

Open Deck Builder > Packages & candidates. Select Main and/or Extra Deck names and save a named reusable package. Packages are independent snapshots included in the optional `packages` field of workspace version 1; older backups still load. Applying a package uses the maximum of existing and stored quantities, not their sum. Existing card metadata and constraints win. New names inherit package metadata (review it for the new deck); group minimums are not copied. An oversized or conflicting merge throws before changing the deck. Drafts below 40 cards are allowed. No banlist check is implied.

Bulk edit selected Main Deck names: assign engine group, lock current quantities for optimization, reset limits to 0–3, or move to zero-copy candidates while retaining metadata. Zero-copy candidates can also be added from the selected library card inspector without first adding a drawn copy. Configure metadata before optimizing. Quantity bounds are optimizer constraints, not manual editing restrictions.

Reuse generic unknown assignments from another saved build or package. Known fields, engine group, deck-specific brick/garnet values and copy bounds stay unchanged. Generic roles, utility category/weights and timing are provisional if copied. Incompatible utility weights are not copied. No automatic strategic judgments are made.

YDK import/export resolves IDs against the locally loaded catalog. Import creates a new build; export includes positive Main/Extra quantities and excludes strategic assignments. Nonempty Side Decks, unknown IDs, invalid zone and copy/capacity violations reject the import. Canonical names are stored internally as before; full ID-based migration and alternate-art aliases are not implemented. Keep annotated JSON or workspace backups for lossless metadata. Only exact unique name matches can export.

Tests: nine new Vitest groups cover snapshots, merge/overflow, reuse, bulk edits, candidates, YDK and backup compatibility. No new dependencies. Package 15 also includes the Builder 14 files, assuming Visual 12 or later already installed. Browser and React build/lint verification required locally.
