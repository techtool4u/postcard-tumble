// Plays the real page with a mouse. Set TARGET=dist to test the built single file instead of the source.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { serve } from "../scripts/serve.js";
import { nextMove } from "./solver.js";

const page = process.env.TARGET === "dist" ? "dist/postcard-tumble.html" : "";
let browser, server, url;
before(async () => {
  server = await serve(0);
  url = `http://127.0.0.1:${server.address().port}/${page}`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(width, height, save) {
  const context = await browser.newContext({ viewport: { width, height } });
  if (save)
    await context.addInitScript((s) => localStorage.setItem("postcard-tumble", s), JSON.stringify(save));
  const p = await context.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  await p.route(/fonts\.googleapis/, (r) => r.abort());
  await p.goto(url);
  await idle(p);
  return p;
}
const idle = (p) =>
  p.waitForFunction(() => window.postcardTumble && !window.postcardTumble.busy, null, { timeout: 20000 });
const state = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.postcardTumble.state)));

// JSON copies lose the shared tile objects, which the rules rely on only within the grid, so this is safe to read from.
async function points(p) {
  const g = await state(p);
  if (g.won) return null;
  const m = nextMove(g);
  const b = await p.locator("#board").boundingBox();
  const w = b.width / 4;
  const h = b.height / g.rows;
  const at = (x, y) => [b.x + (x + 0.5) * w, b.y + (y + 0.5) * h];
  return { from: at(m.t.x, m.t.y), to: at(m.t.x + m.dx, m.t.y + m.dy) };
}

async function play(p) {
  for (let i = 0; i < 200; i++) {
    await idle(p);
    const m = await points(p);
    if (!m) return i;
    await p.mouse.move(...m.from);
    await p.mouse.down();
    await p.mouse.move(...m.to, { steps: 5 });
    await p.mouse.up();
  }
  throw new Error("Level not finished in 200 moves");
}

test("levels 1 and 5 can be won by dragging", { timeout: 240000 }, async () => {
  for (const level of [1, 5]) {
    const p = await open(390, 844, { level });
    await play(p);
    assert.equal((await state(p)).won, true);
    assert.ok(await p.locator("#win").isVisible());
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
});

test("tapping a piece and then a cell moves it", async () => {
  const p = await open(390, 844, { level: 5 });
  const m = await points(p);
  await p.mouse.click(...m.from);
  await p.mouse.click(...m.to);
  await idle(p);
  assert.equal((await state(p)).moves, 1);
  assert.equal(
    (await p.locator("#mv").textContent()) + " " + (await p.locator("#mvw").textContent()),
    "1 move",
  );
  await p.context().close();
});

test("the wand finishes one postcard and is used up", async () => {
  const p = await open(390, 844, { level: 3, wands: 1 });
  await p.click("#wand");
  await idle(p);
  assert.ok((await state(p)).sent.length >= 1);
  assert.equal(await p.locator("#wn").textContent(), "0");
  await p.context().close();
});

test("fits small phones and desktop", async () => {
  for (const [w, h] of [
    [360, 640],
    [390, 844],
    [720, 800],
    [1280, 800],
  ]) {
    const p = await open(w, h, { level: 8 });
    const size = await p.evaluate(() => [
      document.documentElement.scrollWidth,
      document.getElementById("tools").getBoundingClientRect().bottom,
    ]);
    assert.ok(size[0] <= w && size[1] <= h, `${w}x${h} overflows: ${size}`);
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
});

test("a reload carries on the level in progress", async () => {
  const p = await open(390, 844);
  for (let i = 0; i < 3; i++) {
    const m = await points(p);
    await p.mouse.click(...m.from);
    await p.mouse.click(...m.to);
    await idle(p);
  }
  const keep = (g) => ({
    level: g.level,
    moves: g.moves,
    sent: g.sent,
    grid: g.grid,
    queue: g.queue,
    piles: g.piles,
  });
  const before = keep(await state(p));
  assert.equal(before.moves, 3);
  await p.reload();
  await idle(p);
  assert.deepEqual(keep(await state(p)), before);
  assert.match(await p.locator("#tip").textContent(), /as you left it/);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test("winning a level forgets it, so a reload starts the next one", { timeout: 120000 }, async () => {
  const p = await open(390, 844);
  await play(p);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("postcard-tumble")).game), null);
  await p.reload();
  await idle(p);
  const g = await state(p);
  assert.deepEqual([g.level, g.moves], [2, 0]);
  await p.context().close();
});
