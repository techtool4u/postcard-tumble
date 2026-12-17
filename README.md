# Postcard tumble

A falling-card jigsaw puzzle. Drag torn pieces together, finish postcards, fill the album.

**Just want to play?** Open `dist/postcard-tumble.html` in a browser.

## Run the source

Needs Node.js 20 or newer.

```bash
npm run dev          # then open http://localhost:5173
npm test             # game rules; nothing to install
```

For the browser tests:

```bash
npm install
npx playwright install chromium
npm run test:browser
```

To try it on a phone on the same Wi-Fi, run `HOST=0.0.0.0 npm run dev` and open `http://<your computer's IP address>:5173` on the phone. (In PowerShell: `$env:HOST="0.0.0.0"; npm run dev`.) Anyone on that network can open it while it runs.

## Work on it with Claude Code

```bash
cd postcard-tumble
git init && git add -A && git commit -m "Import prototype"
claude
```

Claude Code reads `CLAUDE.md` at the start of every session. A good first message:

> Read CLAUDE.md, docs/DESIGN.md and docs/BACKLOG.md, run npm test, then tell me how the game works and what you would do first. Don't change anything yet.

Then ask for one thing at a time, for example:

> Save the level in progress so a reload continues where I left off. Add a browser test for it.

> Add a move target to each level, with one to three stars on the win screen. Use the automated player in tests/solver.js to set sensible targets.

> Add eight new postcards at the end of the list in src/art.js, following the artwork notes in docs/DESIGN.md. Show me screenshots.
