# Visual interactions (v0.9)

- Double-click a library tile to add one copy to its appropriate deck. Single-click selects the card. Plus/minus buttons remain available for keyboard and touch interaction.
- Drag a library tile onto the Main or Extra Deck grid to add one copy. Incorrect zone, copy limit and deck-size violations are rejected. Dragging does not move existing deck copies or reorder the deck.
- The selected Main Deck card inspector shows the exact probability of drawing at least one copy in five or six cards, independent of strategic assignments. The six-card figure is not turn-zero access.
- In Deck artwork, export the IDs of uncached cards in the current Main and Extra Deck. In PowerShell run `node scripts/cache-card-images.mjs --list "$HOME\Downloads\decklab-artwork-ids.txt"` (adjust if saved elsewhere). Refresh to load the manifest. Unknown names are reported and never guessed. The script accepts up to 75 distinct IDs, skips cached images, delays between requests and stops on HTTP 403/429. Do not publish the local card database or artwork cache until distribution rights have been resolved.
- No change to saved data schema, probability engine, or optimizer. No new dependencies. Current Master Duel banlist not enforced.
