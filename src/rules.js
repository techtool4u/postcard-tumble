import { S } from "./art.js";
/* ---------- Rules ---------- */
export const COLS = 4;
/* rows on the board, postcards in the level, largest postcard (tiles), how scrambled the deal is */
export const LEVELS = [
  [4, 6, 4, 4],
  [4, 8, 4, 8],
  [5, 9, 4, 12],
  [5, 11, 6, 16],
  [5, 12, 6, 20],
  [5, 14, 6, 26],
  [5, 16, 6, 32],
  [5, 18, 6, 40],
];
export const conf = (l) => LEVELS[l - 1] || [5, 20, 6, 60];
const rng = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffle = (a, r) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
/* Fair deal: whatever order the player clears in, some unfinished postcard is always fully on the board. */
export function fair(q, cap) {
  const need = {},
    got = {};
  let tiles = 0,
    at = 0;
  q.forEach((t) => (need[t.s] = S[t.s].n));
  for (let T = 0; T < q.length; T++) {
    while (at < Math.min(q.length, cap + T)) {
      const s = q[at++].s;
      got[s] = (got[s] || 0) + 1;
      if (got[s] === need[s]) tiles += need[s];
    }
    if (tiles <= T) return false;
  }
  return true;
}
export function deal(level) {
  const [rows, n, max, mess] = conf(level),
    r = rng(level * 7919 + 3);
  const pics = shuffle(
    S.filter((s) => s.n <= max),
    r,
  ).slice(0, n);
  let id = 0;
  const base = pics.flatMap((s) =>
    Array.from({ length: s.n }, (_, i) => ({ id: id++, s: s.id, fx: i % s.w, fy: Math.floor(i / s.w) })),
  );
  for (let k = mess; ; k = k < 1 ? 0 : k * 0.9)
    for (let t = 0; t < 30; t++) {
      const q = base
        .map((x, i) => [i + r() * k, x])
        .sort((a, b) => a[0] - b[0])
        .map((x) => x[1]);
      if (fair(q, rows * COLS)) {
        const first = shuffle(q.splice(0, rows * COLS), r);
        return { rows, n, queue: [...first, ...q] };
      }
    }
}
export const at = (g, x, y) => g.grid[y]?.[x] || null;
export const fits = (a, b, dx, dy) => a && b && a.s === b.s && b.fx - a.fx === dx && b.fy - a.fy === dy;
export const D = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
export function groupOf(g, t) {
  const seen = new Set([t]),
    st = [t];
  while (st.length) {
    const a = st.pop();
    for (const [dx, dy] of D) {
      const b = at(g, a.x + dx, a.y + dy);
      if (fits(a, b, dx, dy) && !seen.has(b)) {
        seen.add(b);
        st.push(b);
      }
    }
  }
  return [...seen];
}
export const tilesOf = (g) => g.grid.flat().filter(Boolean);
export function groups(g) {
  const done = new Set(),
    out = [];
  for (const t of tilesOf(g))
    if (!done.has(t)) {
      const a = groupOf(g, t);
      a.forEach((x) => done.add(x));
      out.push(a);
    }
  return out;
}
export const put = (g, t, x, y) => {
  g.grid[y][x] = t;
  if (t) {
    t.x = x;
    t.y = y;
  }
};
/* Stuck-together pieces fall as one. */
export function settle(g) {
  let any = true;
  while (any) {
    any = false;
    for (const a of groups(g).sort(
      (p, q) => Math.max(...q.map((t) => t.y)) - Math.max(...p.map((t) => t.y)),
    )) {
      const own = new Set(a);
      if (a.every((t) => t.y + 1 < g.rows && (!at(g, t.x, t.y + 1) || own.has(at(g, t.x, t.y + 1))))) {
        a.forEach((t) => (g.grid[t.y][t.x] = null));
        a.forEach((t) => put(g, t, t.x, t.y + 1));
        any = true;
      }
    }
  }
}
/* Each column has its own face-down stack. A gap in a column is filled from that column's stack.
   Only if nothing on the board could be finished do other stacks lend cards, so a level can never jam. */
export const split = (n) => [0, 1, 2, 3].map((c) => Math.ceil((n - c) / COLS));
export function refill(g) {
  const fresh = [],
    take = (x, y, from) => {
      const t = g.queue.shift();
      put(g, t, x, y);
      t.from = from;
      fresh.push(t);
    };
  const gaps = () => {
    const o = [];
    for (let y = g.rows - 1; y >= 0; y--) for (let x = 0; x < COLS; x++) if (!g.grid[y][x]) o.push([x, y]);
    return o;
  };
  if (!g.piles) {
    for (const [x, y] of gaps()) if (g.queue.length) take(x, y, x);
    g.piles = split(g.queue.length);
    return fresh;
  }
  for (const [x, y] of gaps())
    if (g.piles[x]) {
      g.piles[x]--;
      take(x, y, x);
    }
  for (const [x, y] of gaps()) {
    if (!g.queue.length || ready(g).length) break;
    const p = g.piles.indexOf(Math.max(...g.piles));
    g.piles[p]--;
    take(x, y, p);
  }
  return fresh;
}
export const clampMove = (g, a, dx, dy) => [
  Math.max(-Math.min(...a.map((t) => t.x)), Math.min(COLS - 1 - Math.max(...a.map((t) => t.x)), dx)),
  Math.max(-Math.min(...a.map((t) => t.y)), Math.min(g.rows - 1 - Math.max(...a.map((t) => t.y)), dy)),
];
/* Move a group; whatever it lands on slides into the cells it left. */
export function shift(g, a, dx, dy) {
  const key = (x, y) => y * COLS + x,
    src = new Set(a.map((t) => key(t.x, t.y))),
    dst = a.map((t) => [t, t.x + dx, t.y + dy]),
    dk = new Set(dst.map((d) => key(d[1], d[2])));
  const out = [];
  for (const [, x, y] of dst)
    if (!src.has(key(x, y))) {
      let hx = x,
        hy = y;
      do {
        hx -= dx;
        hy -= dy;
      } while (dk.has(key(hx, hy)));
      out.push([at(g, x, y), hx, hy]);
    }
  a.forEach((t) => (g.grid[t.y][t.x] = null));
  dst.forEach((d) => put(g, ...d));
  out.forEach((o) => put(g, ...o));
}
export const complete = (g) => groups(g).filter((a) => a.length === S[a[0].s].n);
export function ready(g) {
  const m = {};
  tilesOf(g).forEach((t) => (m[t.s] = m[t.s] || []).push(t));
  return Object.values(m)
    .filter((a) => a.length === S[a[0].s].n)
    .sort(
      (a, b) =>
        b.reduce((m, t) => Math.max(m, groupOf(g, t).length), 0) / b.length -
        a.reduce((m, t) => Math.max(m, groupOf(g, t).length), 0) / a.length,
    );
}
/* Check a saved level before playing it. Returns a fresh game, or null if anything does not add up
   (an old save, a changed postcard, a damaged entry), so the caller can deal the level again. */
export function restore(s) {
  try {
    const int = (v, lo, hi = Infinity) => Number.isInteger(v) && v >= lo && v <= hi;
    if (!s || !int(s.level, 1) || !int(s.rows, 1, 8) || !int(s.moves, 0)) return null;
    if (!Array.isArray(s.grid) || s.grid.length !== s.rows || !Array.isArray(s.queue)) return null;
    if (!Array.isArray(s.piles) || s.piles.length !== COLS || !s.piles.every((p) => int(p, 0))) return null;
    if (s.piles.reduce((a, b) => a + b, 0) !== s.queue.length) return null;
    if (!Array.isArray(s.sent) || !s.sent.every((i) => S[i])) return null;
    const ids = new Set(),
      parts = new Set(),
      count = {};
    /* Any bad tile or row throws, and the catch below turns that into null. */
    const tile = (t) => {
      const c = t && S[t.s];
      if (!c || !int(t.id, 0) || ids.has(t.id) || !int(t.fx, 0, c.w - 1) || !int(t.fy, 0, c.h - 1)) throw 0;
      const part = `${t.s} ${t.fx} ${t.fy}`;
      if (parts.has(part) || s.sent.includes(t.s)) throw 0;
      ids.add(t.id);
      parts.add(part);
      count[t.s] = (count[t.s] || 0) + 1;
      const n = { id: t.id, s: t.s, fx: t.fx, fy: t.fy };
      if (int(t.from, 0, COLS - 1)) n.from = t.from;
      return n;
    };
    const grid = s.grid.map((row, y) => {
      if (!Array.isArray(row) || row.length !== COLS) throw 0;
      return row.map((t, x) => (t === null ? null : Object.assign(tile(t), { x, y })));
    });
    const queue = s.queue.map(tile);
    if (!Object.keys(count).every((k) => count[k] === S[k].n)) return null;
    const n = Object.keys(count).length + s.sent.length;
    return {
      level: s.level,
      rows: s.rows,
      n,
      moves: s.moves,
      sent: [...s.sent],
      won: false,
      grid,
      queue,
      piles: [...s.piles],
    };
  } catch {
    return null;
  }
}
