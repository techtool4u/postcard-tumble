// A simple automated player. Picks the postcard closest to done and builds it up from the bottom row.
// Used by both test files, so it must stay free of any browser code.
import { S } from "../src/art.js";
import { COLS, ready } from "../src/rules.js";

export function nextMove(g) {
  const tiles = ready(g)[0];
  if (!tiles) return null;
  const card = S[tiles[0].s];
  const top = g.rows - card.h;
  const placed = (x) => tiles.filter((t) => t.x === x + t.fx && t.y === top + t.fy).length;
  let left = 0;
  for (let x = 0; x <= COLS - card.w; x++) if (placed(x) > placed(left)) left = x;
  for (const t of [...tiles].sort((p, q) => q.fy - p.fy || p.fx - q.fx)) {
    const dx = left + t.fx - t.x;
    const dy = top + t.fy - t.y;
    if (dx || dy) return { t, dx, dy };
  }
  return null;
}
