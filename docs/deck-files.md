# Deck file interchange (v1)

`src/io/deckFiles.ts` is independent of React and browser file APIs. UI code will read text, call `importDeckText`, display warnings, and only replace the current deck after successful validation.

## Plain-text import

One card per line with an explicit count 1–3: `3 Card Name`, `3x Card Name`, `3 x Card Name`, or `Card Name x3` (× is also accepted). Names are treated as user-supplied names, not verified card database entries. Repeated names merge case-insensitively; a merged total above three is rejected. Empty lines and # or // comments are accepted. Recognized Main/Extra/Side Deck headings may have a colon or count in parentheses. Extra and Side entries are excluded with a warning. A bare name, card IDs, YDK format, or malformed main-deck line is not supported. Errors prevent the entire import. Unclassified cards retain null assignments. Draft sizes outside 40–60 generate warnings; the analysis engine currently supports at most 60 cards and a hand no larger than the deck.

## Annotated TXT/JSON

An annotated file is the complete schema-v1 `Deck` JSON object, not prose or a Markdown code fence. See metadata.md. Save as UTF-8 with .txt or .json extension. Unknown values must remain null, and optimization candidates may have quantity 0. `exportAnnotatedDeck` preserves current assignments and group constraints. Import validates the version and all required fields; invalid JSON is not silently interpreted as ordinary text. This is a deck-level export, not a complete multi-deck project backup.

## Plain export

`exportPlainDeck` writes current Main Deck names and quantities only. It intentionally omits all metadata, constraints, and zero-copy candidates; use annotated export for lossless interchange. No banlist or exact card identity validation is performed. Local persistence, original-assignment snapshots and project backups belong to a later UI milestone.
