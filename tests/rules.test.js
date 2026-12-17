import test from "node:test";
import assert from "node:assert/strict";
import { S } from "../src/art.js";
import {
  COLS,
  LEVELS,
  clampMove,
  complete,
  deal,
  fair,
  groupOf,
  refill,
  restore,
  settle,
  shift,
  tilesOf,
} from "../src/rules.js";
import { nextMove } from "./solver.js";

const board = (rows) => Array.from({ length: rows }, () => Array(COLS).fill(null));
const newGame = (level) => {
  const d = deal(level);
  return { ...d, grid: board(d.rows) };
};

test("artwork sizes fit the board", () => {
  S.forEach((s, i) => {
    assert.equal(s.id, i);
    assert.equal(s.n, s.w * s.h);
    assert.ok(s.w <= COLS && s.h <= 4, `${s.name} is too big`);
  });
});

test("the same level always deals the same cards", () => {
  assert.deepEqual(deal(5), deal(5));
});

test("every deal passes the fairness check", () => {
  for (let level = 1; level <= 40; level++) {
    const d = deal(level);
    assert.ok(fair(d.queue, d.rows * COLS), `level ${level}`);
  }
});

test("levels 1 to 40 can be finished without boosters", () => {
  for (let level = 1; level <= 40; level++) {
    const g = newGame(level);
    const total = g.queue.length;
    let cleared = 0;
    let moves = 0;
    refill(g);
    for (;;) {
      settle(g);
      const done = complete(g).flat();
      if (done.length) {
        done.forEach((t) => (g.grid[t.y][t.x] = null));
        cleared += done.length;
        continue;
      }
      if (refill(g).length) continue;
      assert.equal(
        tilesOf(g).length + g.queue.length + cleared,
        total,
        `level ${level}: a piece was lost or copied`,
      );
      assert.equal(
        g.piles.reduce((a, b) => a + b),
        g.queue.length,
        `level ${level}: stacks disagree with the queue`,
      );
      if (!tilesOf(g).length) break;
      const m = nextMove(g);
      assert.ok(m, `level ${level}: no postcard can be finished`);
      const group = groupOf(g, m.t);
      const [dx, dy] = clampMove(g, group, m.dx, m.dy);
      assert.ok(dx || dy, `level ${level}: blocked move`);
      shift(g, group, dx, dy);
      assert.ok(++moves < 600, `level ${level}: player is going in circles`);
    }
    assert.equal(cleared, total);
  }
});

test("a gap is filled from the stack above its own column", () => {
  const g = newGame(LEVELS.length);
  refill(g);
  const before = [...g.piles];
  g.grid[0][2] = null;
  const fresh = refill(g);
  assert.equal(fresh.length, 1);
  assert.deepEqual([fresh[0].x, fresh[0].from], [2, 2]);
  assert.equal(g.piles[2], before[2] - 1);
});

// Runs settle, clear and refill until the board is still, like resolve() in main.js.
const calm = (g) => {
  for (;;) {
    settle(g);
    const done = complete(g);
    if (done.length) {
      done.forEach((a) => {
        g.sent.push(a[0].s);
        a.forEach((t) => (g.grid[t.y][t.x] = null));
      });
      continue;
    }
    if (!refill(g).length) return;
  }
};
const move = (g) => {
  const m = nextMove(g);
  const group = groupOf(g, m.t);
  shift(g, group, ...clampMove(g, group, m.dx, m.dy));
  g.moves++;
  calm(g);
};
const saved = (g) =>
  JSON.parse(
    JSON.stringify({
      level: g.level,
      rows: g.rows,
      n: g.n,
      moves: g.moves,
      sent: g.sent,
      grid: g.grid,
      queue: g.queue,
      piles: g.piles,
    }),
  );

test("a level saved halfway comes back the same and can still be finished", () => {
  const g = { ...newGame(6), level: 6, moves: 0, sent: [] };
  calm(g);
  for (let i = 0; i < 12; i++) move(g);
  assert.ok(g.sent.length > 0 && g.queue.length > 0, "test should stop partway through the level");
  const r = restore(saved(g));
  assert.ok(r);
  assert.deepEqual(saved(r), saved(g));
  assert.equal(r.n, g.n);
  for (let i = 0; tilesOf(r).length; i++) {
    assert.ok(i < 600, "restored level could not be finished");
    move(r);
  }
  assert.equal(new Set(r.sent).size, r.n);
});

test("a damaged or out-of-date save is refused", () => {
  const g = { ...newGame(3), level: 3, moves: 0, sent: [] };
  calm(g);
  move(g);
  const ok = saved(g);
  assert.ok(restore(ok));
  const broken = [
    null,
    "nonsense",
    { ...ok, rows: 9 },
    { ...ok, piles: [0, 0, 0, 0] },
    {
      ...ok,
      queue: ok.queue.slice(1),
      piles: ok.piles.map((p, i) => (i === ok.piles.indexOf(Math.max(...ok.piles)) ? p - 1 : p)),
    },
    { ...ok, sent: [...ok.sent, ok.grid.flat().find(Boolean).s] },
    { ...ok, grid: ok.grid.map((row) => row.map((t) => t && { ...t, s: 999 })) },
    { ...ok, grid: ok.grid.map((row) => row.map((t) => t && { ...t, fx: 7 })) },
    { ...ok, grid: ok.grid.map((row) => row.slice(1)) },
  ];
  broken.forEach((b, i) => assert.equal(restore(b), null, `damaged save ${i} was accepted`));
});
