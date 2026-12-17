import { S } from "./art.js";
import {
  COLS,
  LEVELS,
  conf,
  fair,
  deal,
  at,
  fits,
  D,
  groupOf,
  tilesOf,
  groups,
  put,
  settle,
  split,
  refill,
  clampMove,
  shift,
  complete,
  ready,
  restore,
} from "./rules.js";
/* Turn the artwork into one CSS class per postcard: .s0, .s1 ... */
const sheet = document.createElement("style");
sheet.textContent = S.map(
  (s) =>
    `.s${s.id}{background-image:url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.w * 60} ${s.h * 80}" width="${s.w * 240}" height="${s.h * 320}" preserveAspectRatio="none">${s.art}<rect x="2" y="2" width="${s.w * 60 - 4}" height="${s.h * 80 - 4}" fill="none" stroke="#fff8ea" stroke-width="4"/></svg>`)}")}`,
).join("\n");
document.head.append(sheet);

/* ---------- Screen ---------- */
const $ = (id) => document.getElementById(id),
  board = $("board");
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, calm ? Math.min(ms, 30) : ms));
let save = { level: 1, album: [], hints: 3, wands: 3, sound: true, game: null };
try {
  Object.assign(save, JSON.parse(localStorage.getItem("postcard-tumble") || "{}"));
} catch {}
const keep = () => {
  try {
    localStorage.setItem("postcard-tumble", JSON.stringify(save));
  } catch {}
};
/* Remember the level in progress, so a reload carries on from here. Call it only when g is whole:
   every tile is on the grid or in the queue, and sent lists exactly the postcards that are gone. */
const keepGame = () => {
  const { level, rows, n, moves, sent, grid, queue, piles } = g;
  save.game = g.won ? null : JSON.parse(JSON.stringify({ level, rows, n, moves, sent, grid, queue, piles }));
  keep();
};
let g = null,
  CW = 70,
  CH = 93,
  busy = false,
  drag = null,
  sel = null,
  els = new Map(),
  cur = null,
  run = 0;
let ac;
const beep = (f, d = 0.09, w = 0, type = "triangle", v = 0.12) => {
  if (!save.sound) return;
  try {
    ac = ac || new AudioContext();
    const o = ac.createOscillator(),
      a = ac.createGain(),
      t = ac.currentTime + w;
    o.type = type;
    o.frequency.value = f;
    a.gain.setValueAtTime(v, t);
    a.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(a).connect(ac.destination);
    o.start(t);
    o.stop(t + d);
  } catch {}
};
const tip = (t) => ($("tip").textContent = t);
function size() {
  const st = $("stage").getBoundingClientRect(),
    w = Math.min(st.width, 460) - 24,
    h = st.height - 92;
  CW = Math.max(40, Math.floor(Math.min(w / COLS, (h / (g.rows + 0.5)) * 0.75)));
  CH = Math.round((CW * 4) / 3);
  $("slot").style.height = Math.round(CH * 0.5) + "px";
  $("slot").style.setProperty("--ch", CH + "px");
  board.style.width = CW * COLS + "px";
  board.style.height = CH * g.rows + "px";
  board.querySelectorAll(".cell").forEach((e) => e.remove());
  for (let y = 0; y < g.rows; y++)
    for (let x = 0; x < COLS; x++) {
      const e = document.createElement("div");
      e.className = "cell";
      e.style.cssText = `left:${x * CW + 2}px;top:${y * CH + 2}px;width:${CW - 4}px;height:${CH - 4}px`;
      board.prepend(e);
    }
  tilesOf(g).forEach((t) => {
    const e = els.get(t);
    if (e) {
      e.style.width = CW + "px";
      e.style.height = CH + "px";
    }
  });
  draw(0);
}
const pos = (t, dx = 0, dy = 0) => `translate(${t.x * CW + dx}px,${t.y * CH + dy}px)`;
function make(t) {
  const s = S[t.s],
    e = document.createElement("div");
  e.className = "tile";
  e.dataset.id = t.id;
  e.style.width = CW + "px";
  e.style.height = CH + "px";
  e.innerHTML = `<div class="face s${s.id}" style="background-size:${s.w * 100}% ${s.h * 100}%;background-position:${s.w > 1 ? (t.fx / (s.w - 1)) * 100 : 0}% ${s.h > 1 ? (t.fy / (s.h - 1)) * 100 : 0}%"></div>`;
  board.append(e);
  els.set(t, e);
  return e;
}
function draw(ms = 170) {
  for (const t of tilesOf(g)) {
    const e = els.get(t) || make(t),
      j = D.map(([dx, dy]) => fits(t, at(g, t.x + dx, t.y + dy), dx, dy)),
      [r, l, b, u] = j,
      i = (v) => (v ? "-0.5px" : "2px"),
      c = (p, q) => (p || q ? "0" : "7px");
    e.style.transition = ms && !calm ? `transform ${ms}ms cubic-bezier(.3,.1,.4,1)` : "none";
    e.style.transform = pos(t);
    e.firstChild.style.clipPath = `inset(${i(u)} ${i(r)} ${i(b)} ${i(l)} round ${c(u, l)} ${c(u, r)} ${c(b, r)} ${c(b, l)})`;
  }
  $("lv").textContent = g.level;
  $("left").textContent = g.queue.length;
  $("mv").textContent = g.moves;
  $("mvw").textContent = g.moves === 1 ? "move" : "moves";
  stacks();
  $("hn").textContent = save.hints;
  $("wn").textContent = save.wands;
  $("hint").disabled = !save.hints;
  $("wand").disabled = !save.wands;
}
let shown = [];
/* The next card to fall is the lowest one; the rest step up behind the plate. */
function stacks() {
  const p = g.piles || split(g.queue.length);
  if ($("slot").children.length && p.join() === shown.join() && shown.ch === CH) return;
  $("slot").innerHTML = p
    .map((n, c) => {
      const k = Math.min(n, 4),
        e = Math.max(3, Math.round(CH * 0.055));
      return `<div class="stack${n < shown[c] ? " step" : ""}">${Array.from({ length: k }, (_, i) => `<i class="back" style="bottom:${2 + i * e}px"></i>`).join("")}${n ? `<b style="bottom:${(k - 1) * e + Math.round(CH * 0.13)}px">${n}</b>` : ""}</div>`;
    })
    .join("");
  shown = p.slice();
  shown.ch = CH;
}
async function dropIn(fresh) {
  if (!fresh.length) return;
  const col = [0, 0, 0, 0];
  const items = fresh.map((t) => ({ t, e: make(t), k: col[t.x]++ }));
  draw(0);
  for (const { t, e, k } of items) {
    e.classList.add("new", "down");
    e.style.transition = "none";
    e.style.transform = `translate(${t.from * CW}px,${(-1 - k) * CH}px)`;
  }
  board.offsetHeight;
  let last = 0;
  for (const { t, e, k } of items) {
    const fall = 240 + (t.y + k + 1) * 45,
      d = k * 70 + t.x * 35;
    last = Math.max(last, fall + d);
    e.style.transition = calm ? "none" : `transform ${fall}ms cubic-bezier(.5,0,.75,1) ${d}ms`;
    e.style.transform = pos(t);
    beep(150 + t.x * 20, 0.06, (d + fall) / 1000, "sine", 0.07);
    if (calm) {
      e.classList.remove("down");
      continue;
    }
    setTimeout(() => e.classList.add("turn"), fall + d + 60);
    setTimeout(
      () => {
        e.classList.remove("down", "turn");
        e.classList.add("open");
      },
      fall + d + 190,
    );
    setTimeout(() => e.classList.remove("open"), fall + d + 360);
  }
  await wait(last + 370);
  items.forEach((x) => x.e.classList.remove("new"));
}
async function fly(a) {
  const s = S[a[0].s],
    x = Math.min(...a.map((t) => t.x)),
    y = Math.min(...a.map((t) => t.y)),
    e = document.createElement("div");
  e.className = `card fly s${s.id}`;
  e.style.cssText = `left:${x * CW}px;top:${y * CH}px;width:${s.w * CW}px;height:${s.h * CH}px`;
  $("box").append(e);
  const b = board.getBoundingClientRect(),
    o = $("box").getBoundingClientRect();
  e.style.left = b.left - o.left + x * CW + "px";
  e.style.top = b.top - o.top + y * CH + "px";
  const btn = $("openAlbum").offsetParent ? $("openAlbum") : $("cards"),
    q = btn.getBoundingClientRect(),
    m = e.getBoundingClientRect();
  const tx = q.left + q.width / 2 - m.left - m.width / 2,
    ty = q.top + Math.min(q.height / 2, 90) - m.top - m.height / 2;
  a.forEach((t) => {
    els.get(t)?.remove();
    els.delete(t);
    g.grid[t.y][t.x] = null;
  });
  if (!calm)
    await e.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.12) rotate(-2deg)", offset: 0.35 },
        { transform: "scale(1.08) rotate(-1deg)", offset: 0.5 },
        { transform: `translate(${tx}px,${ty}px) scale(.12) rotate(14deg)`, opacity: 0.7 },
      ],
      { duration: 820, easing: "ease-in-out" },
    ).finished;
  e.remove();
}
async function resolve() {
  const my = run;
  busy = true;
  for (;;) {
    settle(g);
    draw();
    await wait(180);
    if (my !== run) return;
    const done = complete(g);
    if (!done.length) {
      const f = refill(g);
      if (!f.length) break;
      await dropIn(f);
      if (my !== run) return;
      continue;
    }
    let gift = false;
    for (const a of done) {
      g.sent.push(a[0].s);
      if (!save.album.includes(a[0].s)) {
        save.album.push(a[0].s);
        if (save.album.length % 5 === 0) {
          save.wands++;
          gift = true;
        }
      }
    }
    [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.18, i * 0.07));
    keep();
    const names = done.map((a) => S[a[0].s].name).join(" and ");
    tip(gift ? `${names} posted. Five new cards, so here is an extra wand.` : `${names} posted!`);
    await Promise.all(done.map(fly));
    if (my !== run) return;
    album();
    settle(g);
    draw();
    await wait(180);
    if (my !== run) return;
    const f = refill(g);
    await dropIn(f);
    if (my !== run) return;
  }
  busy = false;
  if (tilesOf(g).length) keepGame();
  else win();
}
function win() {
  save.hints++;
  save.level = Math.max(save.level, g.level + 1);
  g.won = true;
  save.game = null;
  keep();
  draw();
  levels();
  $("fan").innerHTML = g.sent.map((i) => mini(S[i], 30)).join("");
  $("wp").textContent =
    `Level ${g.level} cleared in ${g.moves} ${g.moves === 1 ? "move" : "moves"}. You earned a hint.`;
  $("win").hidden = false;
  $("next").focus({ preventScroll: true });
  tip("");
  [392, 523, 659, 784, 1047].forEach((f, i) => beep(f, 0.3, i * 0.11));
}
const mini = (s, h) =>
  `<i class="s${s.id}" title="${s.name}" style="background-size:100% 100%;width:${(h * s.w * 0.75) / Math.max(1, s.h / 2)}px;height:${(h * s.h) / Math.max(1, s.h / 2)}px"></i>`;
function album() {
  $("atext").textContent =
    `${save.album.length} of ${S.length} postcards found. Every five new ones earn a wand.`;
  $("cards").innerHTML = S.map((s) => {
    if (!save.album.includes(s.id)) return '<div aria-label="Not found yet"></div>';
    const r = (s.w * 0.75) / s.h,
      w = r > 0.75;
    return `<div><i class="s${s.id}" role="img" aria-label="${s.name}" style="aspect-ratio:${r};${w ? "width:100%" : "height:100%"}"></i></div>`;
  }).join("");
}
function levels() {
  $("levels").innerHTML = LEVELS.map(
    (_, i) => `<button data-l="${i + 1}" aria-current="${g.level === i + 1}">${i + 1}</button>`,
  ).join("");
}
async function start(level, from) {
  const my = ++run;
  els.forEach((e) => e.remove());
  els.clear();
  board.querySelectorAll(".ghost").forEach((e) => e.remove());
  document.querySelectorAll(".fly").forEach((e) => e.remove());
  drag = sel = null;
  busy = true;
  $("win").hidden = true;
  if (from) {
    g = from;
    g.grid = g.grid.map((r) => r.slice());
  } else {
    const d = deal(level);
    g = {
      ...d,
      level,
      moves: 0,
      sent: [],
      grid: Array.from({ length: d.rows }, () => Array(COLS).fill(null)),
    };
  }
  size();
  levels();
  album();
  if (!from) {
    tip(
      level === 1
        ? "Drag pieces together to rebuild each postcard."
        : level === 4
          ? "Bigger postcards now: some have six pieces."
          : `${g.n} postcards to rebuild.`,
    );
    const f = refill(g);
    keepGame();
    await dropIn(f);
    if (my !== run) return;
  }
  await resolve();
}

/* ---------- Playing ---------- */
const clearMarks = () =>
  board.querySelectorAll(".hint,.sel").forEach((e) => e.classList.remove("hint", "sel"));
function doMove(a, dx, dy) {
  [dx, dy] = clampMove(g, a, dx, dy);
  clearMarks();
  sel = null;
  if (!dx && !dy) {
    draw();
    return false;
  }
  const before = groups(g).length;
  shift(g, a, dx, dy);
  g.moves++;
  keepGame();
  beep(groups(g).length < before ? 440 : 230, 0.07);
  if (g.moves === 1 && g.level === 1) tip("Pieces that fit stick together and move as one.");
  resolve();
  return true;
}
const cellAt = (e) => {
  const b = board.getBoundingClientRect();
  return [Math.floor((e.clientX - b.left) / CW), Math.floor((e.clientY - b.top) / CH)];
};
function tapCell(x, y) {
  const t = at(g, x, y);
  if (sel) {
    const s = sel;
    if ((s.x === x && s.y === y) || (t && groupOf(g, s).includes(t))) {
      clearMarks();
      sel = null;
      return;
    }
    doMove(groupOf(g, s), x - s.x, y - s.y);
    return;
  }
  if (t) {
    sel = t;
    clearMarks();
    groupOf(g, t).forEach((q) => els.get(q).classList.add("sel"));
  }
}
board.addEventListener("pointerdown", (e) => {
  if (busy || drag || e.button) return;
  cur = null;
  showCur();
  const [x, y] = cellAt(e),
    t = at(g, x, y);
  drag = { t, x, y, sx: e.clientX, sy: e.clientY, id: e.pointerId, on: false, a: t ? groupOf(g, t) : [] };
  try {
    board.setPointerCapture(e.pointerId);
  } catch {}
});
board.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id || !drag.t) return;
  const dx = e.clientX - drag.sx,
    dy = e.clientY - drag.sy;
  if (!drag.on) {
    if (Math.hypot(dx, dy) < 7) return;
    drag.on = true;
    sel = null;
    clearMarks();
    drag.a.forEach((t) => els.get(t).classList.add("lift"));
    drag.g = drag.a.map(() => {
      const d = document.createElement("div");
      d.className = "ghost";
      d.style.width = CW + "px";
      d.style.height = CH + "px";
      board.append(d);
      return d;
    });
  }
  drag.a.forEach((t) => (els.get(t).style.transform = pos(t, dx, dy)));
  const [mx, my] = clampMove(g, drag.a, Math.round(dx / CW), Math.round(dy / CH));
  drag.a.forEach(
    (t, i) => (drag.g[i].style.transform = `translate(${(t.x + mx) * CW}px,${(t.y + my) * CH}px)`),
  );
});
function end(e, cancel) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (!d.on) {
    if (!cancel) tapCell(d.x, d.y);
    return;
  }
  d.g.forEach((x) => x.remove());
  d.a.forEach((t) => els.get(t).classList.remove("lift"));
  board.offsetHeight;
  doMove(
    d.a,
    cancel ? 0 : Math.round((e.clientX - d.sx) / CW),
    cancel ? 0 : Math.round((e.clientY - d.sy) / CH),
  );
}
board.addEventListener("pointerup", (e) => end(e));
board.addEventListener("pointercancel", (e) => end(e, true));
function showCur() {
  let c = $("cur");
  if (!cur) {
    c?.remove();
    return;
  }
  if (!c) {
    c = document.createElement("div");
    c.id = "cur";
    board.append(c);
  }
  c.style.cssText = `width:${CW}px;height:${CH}px;transform:translate(${cur[0] * CW}px,${cur[1] * CH}px)`;
}
board.addEventListener("keydown", (e) => {
  const m = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
  if (m) {
    e.preventDefault();
    cur = cur
      ? [Math.max(0, Math.min(3, cur[0] + m[0])), Math.max(0, Math.min(g.rows - 1, cur[1] + m[1]))]
      : [0, 0];
    showCur();
  } else if ((e.key === " " || e.key === "Enter") && cur) {
    e.preventDefault();
    if (!busy) tapCell(...cur);
  }
});
$("hint").onclick = () => {
  if (busy || !save.hints) return;
  for (const a of ready(g))
    for (const t of a)
      for (const [dx, dy] of D) {
        const b = a.find((q) => fits(t, q, dx, dy));
        if (b && !groupOf(g, t).includes(b)) {
          save.hints--;
          keep();
          clearMarks();
          sel = null;
          draw();
          [t, b].forEach((q) => els.get(q).classList.add("hint"));
          tip(`These two belong together: ${S[t.s].name}.`);
          return;
        }
      }
};
$("wand").onclick = () => {
  if (busy || !save.wands) return;
  const a = ready(g)[0];
  if (!a) return;
  save.wands--;
  keep();
  clearMarks();
  sel = null;
  const s = S[a[0].s];
  let best = [-1];
  for (let x = 0; x <= COLS - s.w; x++)
    for (let y = 0; y <= g.rows - s.h; y++) {
      const n = a.filter((t) => t.x === x + t.fx && t.y === y + t.fy).length + y / 10;
      if (n > best[0]) best = [n, x, y];
    }
  for (const t of a) {
    const ox = t.x,
      oy = t.y,
      nx = best[1] + t.fx,
      ny = best[2] + t.fy,
      o = at(g, nx, ny);
    if (o === t) continue;
    put(g, o, ox, oy);
    put(g, t, nx, ny);
  }
  beep(880, 0.25);
  beep(1320, 0.3, 0.1);
  keepGame();
  draw(380);
  busy = true;
  const my = run;
  wait(400).then(() => my === run && resolve());
};
$("restart").onclick = () => start(g.level);
$("next").onclick = () => start(g.level + 1);
const snd = () => {
  $("sound").setAttribute("aria-pressed", save.sound);
  $("waves").style.opacity = save.sound ? 1 : 0;
};
$("sound").onclick = () => {
  save.sound = !save.sound;
  keep();
  snd();
};
$("openAlbum").onclick = () => {
  $("album").classList.add("open");
  $("closeAlbum").focus();
};
$("closeAlbum").onclick = () => {
  $("album").classList.remove("open");
  $("openAlbum").focus();
};
addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("album").classList.remove("open");
});
$("levels").onclick = (e) => {
  const l = +e.target.dataset?.l;
  if (l) {
    $("album").classList.remove("open");
    start(l);
  }
};
new ResizeObserver(() => {
  if (g && !drag) size();
}).observe($("stage"));
snd();
window.postcardTumble = {
  get state() {
    return g;
  },
  get busy() {
    return busy;
  },
  rules: { S, deal, fair, groupOf, groups, settle, refill, shift, complete, ready, tilesOf, clampMove, conf },
};
window.claude?.hot?.snapshot?.(() =>
  busy || !g ? null : { level: g.level, g: JSON.parse(JSON.stringify(g)) },
);
const boot = (d) => {
  const s = d?.g;
  if (s && !s.won) {
    const grid = s.grid;
    start(s.level, { ...s, grid });
    return;
  }
  const kept = restore(save.game);
  if (kept) {
    start(kept.level, kept);
    tip(`Welcome back. Level ${kept.level} is just as you left it.`);
  } else start(save.level);
};
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
