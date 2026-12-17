# Design notes

## Turn loop

1. The player drags a piece or a stuck-together group. `shift()` moves it; whatever it lands on goes to the cells it left.
2. `settle()` drops anything with space beneath it. Groups fall as one.
3. `complete()` finds finished postcards. They fly to the album and the loop returns to step 2.
4. If nothing is finished, `refill()` drops cards into gaps. If any dropped, return to step 2.
5. When the board is empty, the level is won.

There is no timer, no move limit and no way to lose. Tapping a piece and then a cell does the same as dragging. On a keyboard, arrows move a cursor and Space or Enter picks up and drops.

## Face-down stacks

- Each column has its own stack, and a gap is filled from the stack above it. This also happens when a move opens a gap.
- The number on a stack is the number of cards left in it. At most four card edges are drawn.
- Face-down cards have no identity until they drop. The next card always comes from the shared `queue`, whichever stack it appears to fall from. This is what makes the fairness guarantee possible.
- When a stack is empty, its column keeps its gaps and the player can use them.
- Exception: if no postcard on the board could be finished, cards slide across from the fullest stack until one can be. We do not know how the original handles this.

## Why a level cannot jam

`fair(queue, capacity)` checks every point in a level. If T tiles have been cleared and the board is full, the first `capacity + T` cards have dropped. Among those, the postcards that are fully dealt must total more than T tiles. So at least one unfinished postcard is always completely on the board, whatever order the player clears in.

`deal()` scrambles the queue, keeps it only if `fair()` passes, and scrambles less each time it fails. Columns with empty stacks can leave the board less than full; the sliding exception above restores the guarantee.

Deals are seeded by level number, so a level is the same on every play.

## Levels

`LEVELS` in `src/rules.js`: `[rows, postcards, largest postcard in tiles, scramble]`.

| Level | Rows | Postcards | Largest | Scramble |
|---|---|---|---|---|
| 1 | 4 | 6 | 4 | 4 |
| 2 | 4 | 8 | 4 | 8 |
| 3 | 5 | 9 | 4 | 12 |
| 4 | 5 | 11 | 6 | 16 |
| 5 | 5 | 12 | 6 | 20 |
| 6 | 5 | 14 | 6 | 26 |
| 7 | 5 | 16 | 6 | 32 |
| 8 | 5 | 18 | 6 | 40 |
| 9 and up | 5 | 20 | 6 | 60 |

The automated player needs about 11 moves on level 1 and 51 on level 8. These settings are estimates and have not been tested with players.

## Boosters and rewards

- New players start with 3 hints and 3 wands.
- Hint: highlights two pieces that belong side by side.
- Wand: assembles the postcard closest to done.
- Each win earns a hint. Every fifth new postcard in the album earns a wand.
- Nothing is sold and there are no ads.

## Saving

`localStorage` key `postcard-tumble`: `{level, album, hints, wands, sound, game}`. `level` is the highest level reached.

`game` is the level in progress: `{level, rows, n, moves, sent, grid, queue, piles}`, or `null` once it is won. `keepGame()` writes it after the first cards are dealt, after every move or wand, and when the board goes still. It is never written in the middle of a clear, so a reload never counts a postcard twice. On load, `restore()` in `rules.js` checks it: every piece must be on the grid or in the queue exactly once, the stacks must add up to the queue, and every postcard must still have the size it was saved with. If anything is off, the saved level is dropped and `level` is dealt fresh. A highlighted hint and a half-finished tap are not kept.

The `window.claude?.hot` lines keep it through live updates when the game is published as a Claude artifact; elsewhere they do nothing.

## Artwork

Each entry in `S` is `[name, width, height, svg]`, with size in tiles. One tile is 60 x 80 units, so a 2 x 2 postcard is drawn in 120 x 160. Helpers: `R` rectangle, `C` circle, `E` ellipse, `P` filled path, `L` line, `lg` vertical gradient, `dots` scatter, `pine` tree. A cream border is added automatically, which helps players spot edge pieces.

Give each tile its own recognisable detail and each postcard its own background colour; otherwise pieces are hard to tell apart.

## Look

A red post box: the board is its inside, the cards wait in the slot, and the counter is an enamel plate. Colours are variables at the top of `src/style.css`. Fonts are Bowlby One and Nunito Sans from Google Fonts, with system fallbacks.

## Background: the game that inspired this

From store pages and app trackers read in December 2026, some of them saved copies from October and November. Check again before relying on any figure.

- Jigsaw Drop: Solitaire Puzzle, by Chengdu Runyou Technology. Released May 2026 on iOS and Android.
- Rated about 4.7 on iOS (about 114,000 US ratings) and 4.65 on Android (about 249,000). Google Play showed 5M+ installs.
- Funded by ads. No in-app purchases were listed.
- Complaints in the seven written reviews we saw: too many ads, slow close buttons, pictures repeating around level 100, an album with no reward, and levels that seemed to need an ad-funded booster.

Those complaints shaped three choices here: boosters are never required, the album gives rewards, and there are no ads.
