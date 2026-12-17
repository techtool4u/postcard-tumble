# Postcard tumble

A browser puzzle game prototype. Face-down cards wait in a stack above each of four columns. They drop into gaps, turn over, and become pieces of torn postcards. The player drags pieces together; a finished postcard clears and more cards drop. Plain HTML, CSS and JavaScript with no runtime dependencies.

Read `docs/DESIGN.md` before changing rules, dealing, levels or boosters. Planned work and open questions are in `docs/BACKLOG.md`.

## Commands

- `npm run dev`: serve the source at http://localhost:5173 (ES modules do not load from `file://`)
- `npm test`: rules tests, including an automated player finishing levels 1 to 40 (under a second)
- `npm run test:browser`: plays the page with a real mouse in Chromium (about a minute)
- `TARGET=dist npm run test:browser`: same tests against the built file
- `npm run build`: write the single-file game to `dist/postcard-tumble.html`
- `npm run format`: Prettier

First-time setup: `npm install`, then `npx playwright install chromium` for the browser tests.

## Where things are

- `src/art.js`: the 22 postcards, as SVG drawn in code. Exports `S`.
- `src/rules.js`: all game logic. No DOM access, so it runs in Node.
- `src/main.js`: drawing, animation, input, sound, saving, boosters, album.
- `src/style.css`, `index.html`: look and page structure.
- `scripts/build.js`: joins the three JS files into one. `scripts/serve.js`: dev server.
- `tests/solver.js`: the automated player used by both test files.

## Game state

`g` in `src/main.js`, created by `deal(level)` plus `start()`:

- `rows`, `n` (postcards in the level), `level`, `moves`, `won`
- `grid[y][x]`: a tile or `null`; `y` 0 is the top row
- `queue`: tiles not yet dropped, in order
- `piles[x]`: number of cards in each column's stack. Always sums to `queue.length`
- `sent`: ids of postcards finished in this level
- tile: `{id, s, fx, fy, x, y, from}`: `s` is the postcard id, `fx, fy` its place in that postcard, `x, y` its board cell, `from` the stack it dropped from

Stuck-together groups are never stored. `groupOf()` works them out from positions each time.

## Rules that must stay true

1. Every level can be finished without boosters. `npm test` proves it for levels 1 to 40; run it after any change to `rules.js`, `LEVELS` or postcard sizes.
2. `rules.js` and `art.js` stay free of DOM code.
3. Only `resolve()` runs the settle, clear, refill loop. Anything that changes the grid calls it afterwards.
4. After each `await` in `start()` or `resolve()`, check `my !== run`, or a restarted level gets corrupted by the old one.
5. Input is ignored while `busy` is true.
6. The build joins files by removing `import` and `export`, so top-level names must be unique across `src/*.js` and imports must not be renamed. A new source file must be added to `scripts/build.js`.
7. Postcard ids are array positions and are saved in players' albums. Add new postcards at the end of `S`; never reorder or remove.
8. Everything works at 360px wide, by mouse, touch and keyboard, and with reduced motion.

## Originality

The mechanic is inspired by Jigsaw Drop: Solitaire Puzzle. Do not copy its name, artwork, interface styling, icons or level content. Art stays original.

## Working style

- After a visual change, look at a screenshot at 390x844 and 1280x800 before calling it done.
- Add a test with each rule change.
- `dist/` is generated. Edit `src/` and rebuild.
