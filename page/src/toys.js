// What you can do with the dots of a chapter once they have settled. A toy takes a finished layout and adds how it moves
// (step), and what happens when the pointer runs across it (brush), when the page scrolls (scroll), when something is dragged
// (grab) and when it is clicked (tap). None of it has a button. step answers false when nothing moves. What moves is also
// what sounds: a toy tells what happened with heard, and its sounds are made from that.
import * as L from "./layouts.js";
import { pair, strips } from "./moves.js";
import { num } from "./story.js";
import { along, pitch, spaced, step as note } from "./sound.js";

const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), turnTo = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI, near = (v, to, dt, speed) => to + (v - to) * Math.exp(-dt * speed);

/** A pointer that runs across something round turns it, like a hand on a wheel. It only ever speeds it up. */
function rub(st, { cx, cy, R }, x0, y0, x1, y1, dt, least) {
  const x = x1 - cx, y = y1 - cy, r2 = x * x + y * y; if (r2 > (R + 20) ** 2) return false; const w = (x * (y1 - y0) - y * (x1 - x0)) / Math.max(r2, (R * 0.4) ** 2) / dt * 1.7;
  if (Math.abs(w) < least || (w * st.w > 0 && Math.abs(w) < Math.abs(st.w))) return false; st.w = clamp(near(st.w, w, dt, 15), -16, 16); return true;
}

/** Total: the MCP logo. Spun, its particles burst into all the dots they hold, which make a circle. Fast enough, the calls that failed fly out to the rim, or the calls of one of two people (out is the color of the ones that fly). Slowing down, the dots go back into their particles and the logo is whole again. */
export function centrifuge(p, n, box, { failed, worked, names = ["Failed", "Worked"], out = 1 } = {}) {
  const sign = !!p.beads, d = sign ? L.disc(n, box) : p, { cx, cy, R } = d, red = [], rim = new Float32Array(n), way = new Float32Array(n), slow = 0.035, st = { turn: 0, w: sign ? 0 : slow, sort: 0, goal: 0, held: false, flat: sign ? 0 : 1, run: 0, notch: 0 };
  // Each dot's place in the disc is on the same side as its place in the logo, and the dots of one particle scatter.
  const polar = (q) => [q.x.map((x, i) => Math.atan2(q.y[i] - cy, x - cx)), q.x.map((x, i) => Math.hypot(x - cx, q.y[i] - cy))], from = !sign ? null : { x: p.x.map((x, i) => (i < p.beads ? x : x + R * 0.55 * Math.sqrt((i * 0.618) % 1) * Math.cos(i * 2.4))), y: p.y.map((y, i) => (i < p.beads ? y : y + R * 0.55 * Math.sqrt((i * 0.618) % 1) * Math.sin(i * 2.4))) }, slot = sign ? pair(strips(n, ...polar(from)), strips(n, ...polar(d))) : null, rx = new Float32Array(n), ry = new Float32Array(n), key = new Float32Array(n);
  for (let i = 0; i < n; i++) { const j = slot ? slot[i] : i; rx[i] = d.x[j] - cx; ry[i] = d.y[j] - cy; key[i] = d.key[j]; if (p.hot[i] === out) red.push(i); }
  const big = p.big ?? 1, dot = d.r * big, rung = dot * 2.15, rows = Math.max(1, Math.ceil((red.length * rung) / (TAU * (R - dot)))), band = red.length ? Math.min(R * 0.4, rows * rung) : 0, shrink = red.length ? (band + rung * 1.5) / R : 0;
  red.sort((a, b) => Math.atan2(ry[a], rx[a]) - Math.atan2(ry[b], rx[b])).forEach((i, q) => { rim[i] = R - dot - (q % rows) * (band / rows); way[i] = turnTo(-Math.PI + (TAU * (q + 0.5)) / red.length - Math.atan2(ry[i], rx[i])); });
  return {
    ...p, big: sign ? 1 : big, fine: d.r, key, cx, cy, R, rx, ry, rim, way, state: st, spun: () => st.turn,
    step(dt, T, D) {
      if (sign && !D) return;
      // Turning slowly, the logo finds its way back up.
      if (!st.held) { if (sign && !st.goal && Math.abs(st.w) < 3.2) st.w += (-turnTo(st.turn) * 16 - st.w * 5) * dt; else st.w = near(st.w, sign ? 0 : st.w < 0 ? -slow : slow, dt, st.goal ? 0.5 : 0.7); st.turn += st.w * dt; }
      if (red.length) { const was = st.goal; if (Math.abs(st.w) > 4.2) st.goal = 1; else if (!st.held && Math.abs(st.w) < 2) st.goal = 0; if (st.goal !== was) st.heard?.(st.goal ? "out" : "in"); }
      const notch = Math.floor(st.turn / (TAU / 10)); if (notch !== st.notch) { st.notch = notch; if (Math.abs(st.w) > 0.9) st.heard?.("tick", Math.abs(st.w)); }
      if (sign) st.flat = near(st.flat, st.goal || clamp((Math.abs(st.w) - 1.6) / 2.4, 0, 1), dt, 3.4);
      if (sign) { T.r = p.r + (d.r - p.r) * st.flat; T.big = 1 + (big - 1) * st.flat; T.many = st.flat > 0.05 ? 1 : p.many; st.run = near(st.run, 1, dt, 1.2); p.run(dt * 5 * st.run); p.put(T); }
      st.sort = near(st.sort, st.goal, dt, 2.4); const e = st.sort, f = st.flat, k = 1 - shrink * e, c = Math.cos(st.turn), s = Math.sin(st.turn);
      for (let i = 0; i < n; i++) {
        let x = T.rx[i], y = T.ry[i];
        if (e > 0.001 && T.hot[i] === out) { const r = Math.hypot(x, y), a = Math.atan2(y, x) + T.way[i] * e, q = r + (T.rim[i] - r) * e; x = q * Math.cos(a); y = q * Math.sin(a); } else { x *= k; y *= k; }
        if (f < 1) { x = T.x[i] - cx + (x - T.x[i] + cx) * f; y = T.y[i] - cy + (y - T.y[i] + cy) * f; T.s[i] += (1 - T.s[i]) * f; }
        T.x[i] = cx + x * c - y * s; T.y[i] = cy + x * s + y * c;
      }
    },
    at: (x, y) => { const r = Math.hypot(x - cx, y - cy); return st.sort < 0.6 || r > R + 8 ? null : r > R - band - rung ? { g: -1, x, y: y - 26, text: [names[0], failed] } : { g: -1, x, y: y - 26, text: [names[1], worked] }; },
    toy: ({ sound }) => (st.heard = ((free) => (what, w) => { if (what === "tick") return void (free() && sound.play(pitch(Math.min(12, Math.round(w * 1.1))), 0.18 + w / 26)); for (const s of what === "out" ? [7, 9, 12] : [0, 2]) sound.play(pitch(s) / (what === "out" ? 1 : 2), 0.4, "chime"); })(spaced(48))) && ({
      brush: (x0, y0, x1, y1, dt) => rub(st, { cx, cy, R }, x0, y0, x1, y1, dt, 1.2),
      scroll(dy) { st.w = clamp(st.w + dy * 0.02, -11, 11); },
      grab(x, y) { if (Math.hypot(x - cx, y - cy) > R + 30) return null; let a = Math.atan2(y - cy, x - cx); st.held = true; return { move(x1, y1, dt) { const b = Math.atan2(y1 - cy, x1 - cx), d = turnTo(b - a); a = b; st.turn += d; st.w += (d / dt - st.w) * 0.4; }, drop() { st.held = false; st.w = clamp(st.w * 1.7, -16, 16); } }; },
    }),
  };
}

/** Agents: a twister that wanders. Whatever runs through it bends it and spins it up, and fast enough it spreads. */
export function whirl(p, n, at) {
  const K = 24, off = new Float32Array(K + 1), v = new Float32Array(K + 1), st = { time: 0, spin: 0, open: 0, wide: 0, held: -1, to: 0, round: 0, k: 0 }, { R, top, tall, mid } = p;
  // It hangs from its top. A pull at one height runs along it like a wave along a rope.
  const rope = (dt) => { for (let i = 0; i <= K; i++) { const up = i ? off[i - 1] : 0, down = i < K ? off[i + 1] : off[i], home = 9 + 60 * (1 - i / K) ** 3; v[i] += (460 * (up + down - 2 * off[i]) - home * off[i] - 1.9 * v[i]) * dt; } for (let i = 0; i <= K; i++) { if (i === st.held) { const x = off[i] + (st.to - off[i]) * Math.min(1, dt * 26); v[i] = (x - off[i]) / dt; off[i] = x; } else off[i] = clamp(off[i] + v[i] * dt, -R * 2, R * 2); } };
  const lean = (u) => { const q = clamp(u, 0, 1) * K, i = Math.min(K - 1, Math.floor(q)), t = st.time; return off[i] + (off[i + 1] - off[i]) * (q - i) + R * 0.2 * u ** 1.2 * (0.65 * Math.sin(t * 0.8 + u * 3.4) + 0.35 * Math.sin(t * 1.35 + u * 6.1 + 1)); };
  return {
    ...p, state: st, lean,
    step(dt, T) {
      st.time += dt; st.spin = near(st.spin, 0, dt, 0.75); st.open = near(st.open, clamp(Math.abs(st.spin) / 9, 0, 1), dt, 3); for (let i = 0; i < 2; i++) rope(dt / 2);
      if ((st.round += Math.abs(st.spin) * dt * 0.9) > 1) { st.round = 0; if (Math.abs(st.spin) > 0.8) st.heard?.(Math.abs(st.spin), st.k++); }
      const turn = p.rows.map((r) => (r.v * (1 + Math.abs(st.spin)) + st.spin * 0.25) * dt); for (let i = 0; i < n; i++) T.ang[i] += turn[T.row[i]];
      p.put(T, lean, 1 + 0.42 * st.open);
    },
    at: (x, y) => { const u = (y - top) / tall, g = p.bands.findIndex((b) => u > b.from - 0.008 && u < b.to + 0.008); return g < 0 || Math.abs(x - mid - lean(u)) > p.wide(u) * (1 + 0.42 * st.open) + 14 ? null : at(g, x, y); },
    toy: ({ sound }) => (st.heard = ((free) => (spin, k) => free() && sound.play(pitch(Math.round(spin * 0.6) + [0, 2, 4, 1][k % 4]), 0.34 + spin / 20, "soft"))(spaced(70))) && ({
      grab(x, y, how) { // A finger can start anywhere beside it, since a phone has nothing else there.
        const u = clamp((y - top) / tall, 0, 1); if (y < top - R * p.tilt - 20 || y > top + tall + 40 || (how !== "finger" && Math.abs(x - mid - lean(u)) > p.wide(u) + 60)) return null; const i = clamp(Math.round(u * K), 2, K), from = off[i] - x; let ay = y; st.held = i; st.to = off[i];
        // Up and down spins it, like a top between two hands.
        return { move(x1, y1, dt) { st.to = x1 + from; st.spin = near(st.spin, clamp(Math.max(Math.abs(v[i]) / 160, Math.abs(y1 - ay) / dt / 90), 0, 10), dt, 6); ay = y1; }, drop(vx, vy = 0) { st.held = -1; v[i] = clamp(vx, -4000, 4000); st.spin = Math.max(st.spin, Math.min(12, Math.hypot(vx, vy) / 170)); } };
      },
      brush(x0, y0, x1, y1, dt) {
        const u = (y1 - top) / tall, vx = clamp((x1 - x0) / dt, -2600, 2600); if (u < -0.08 || u > 1.05 || Math.abs(vx) < 140 || Math.abs(x1 - mid - lean(u)) > p.wide(clamp(u, 0, 1)) + 45) return;
        const i = clamp(Math.round(u * K), 2, K); for (let j = Math.max(1, i - 2); j <= Math.min(K, i + 2); j++) v[j] = near(v[j], vx * 0.75, dt, 12); st.spin = Math.max(st.spin, near(st.spin, Math.min(13, Math.abs(vx) / 150), dt, 7));
      },
      scroll(dy) { st.spin = Math.min(14, st.spin + Math.abs(dy) * 0.03); for (let i = 1; i <= K; i++) v[i] += Math.sin((i / K) * 7 + st.time) * dy * 3; },
    }),
  };
}

/** Servers: balls that a quick pointer knocks away, and that can be thrown at each other. They roll home when they are left alone. A slow pointer leaves them where they are, so that they can be read and clicked. */
export function balls(p, n, { plates, open, walls }) {
  const { circles } = p, st = { held: null, live: false }; for (const c of circles) Object.assign(c, { hx: c.x, hy: c.y, px: c.x, py: c.y, vx: 0, vy: 0, m: c.r * c.r }); const byId = []; for (const c of circles) byId[c.i] = c;
  const pen = (c, box) => { const b = 0.55; if (c.x < box.x + c.r) { c.x = box.x + c.r; c.vx = Math.abs(c.vx) * b; } else if (c.x > box.x + box.w - c.r) { c.x = box.x + box.w - c.r; c.vx = -Math.abs(c.vx) * b; } if (c.y < box.y + c.r) { c.y = box.y + c.r; c.vy = Math.abs(c.vy) * b; } else if (c.y > box.y + box.h - c.r) { c.y = box.y + box.h - c.r; c.vy = -Math.abs(c.vy) * b; } };
  const clash = (a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, over = a.r + b.r - d; if (over <= 0) return; const ux = dx / d, uy = dy / d, ma = st.held === a ? 0 : 1 / a.m, mb = st.held === b ? 0 : 1 / b.m, all = ma + mb; if (!all) return;
    a.x -= (ux * over * ma) / all; a.y -= (uy * over * ma) / all; b.x += (ux * over * mb) / all; b.y += (uy * over * mb) / all; const v = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy; if (v >= 0) return; if (v < -90) st.heard?.(-v, Math.min(a.r, b.r)); const j = (-1.7 * v) / all; a.vx -= j * ma * ux; a.vy -= j * ma * uy; b.vx += j * mb * ux; b.vy += j * mb * uy;
  };
  return {
    ...p, slack: 0.3, state: st,
    step(dt, T) {
      if (!st.live) return false; let most = 0; const box = walls();
      for (let q = 0, h = dt / 3; q < 3; q++) {
        for (const c of circles) {
          if (c === st.held) { c.vx = clamp((st.x - c.x) * 22, -2600, 2600); c.vy = clamp((st.y - c.y) * 22, -2600, 2600); } else { const pull = st.held ? 5 : 9, drag = Math.exp(-h * (st.held ? 2.6 : 2.1)); c.vx = (c.vx + (c.hx - c.x) * pull * h) * drag; c.vy = (c.vy + (c.hy - c.y) * pull * h) * drag; }
          c.x += c.vx * h; c.y += c.vy * h; pen(c, box);
        }
        for (let i = 0; i < circles.length; i++) for (let j = i + 1; j < circles.length; j++) clash(circles[i], circles[j]);
      }
      for (const c of circles) most = Math.max(most, Math.abs(c.vx) + Math.abs(c.vy), 6 * (Math.abs(c.x - c.hx) + Math.abs(c.y - c.hy))); const rest = !st.held && most < 5; if (rest) { st.live = false; for (const c of circles) { c.x = c.hx; c.y = c.hy; c.vx = c.vy = 0; } }
      for (let i = 0; i < n; i++) { const c = byId[T.who[i]]; T.x[i] += c.x - c.px; T.y[i] += c.y - c.py; }
      for (const c of circles) { c.px = c.x; c.py = c.y; const e = plates[c.i]; if (e) e.style.translate = `${(c.x - c.hx).toFixed(1)}px ${(c.y - c.hy).toFixed(1)}px`; }
    },
    toy: (kit) => (st.heard = ((free, most) => (force, r) => free() && kit.sound.play(pitch(Math.round(12 * (1 - Math.sqrt(r / most)))), Math.min(0.95, 0.22 + force / 1100), "knock"))(spaced(42), Math.max(...circles.map((c) => c.r)))) && ({
      calm: false,
      grab(x, y) { const c = circles.find((o) => Math.hypot(o.x - x, o.y - y) < o.r + 6); if (!c) return null; st.held = c; st.live = true; const ox = c.x - x, oy = c.y - y; st.x = c.x; st.y = c.y; return { move(x1, y1) { st.x = x1 + ox; st.y = y1 + oy; }, drop(vx, vy) { st.held = null; c.vx = clamp(vx, -3200, 3200); c.vy = clamp(vy, -3200, 3200); } }; },
      tap(hit) { const c = byId[hit.g], s = c ? Math.round(9 * (1 - Math.sqrt(c.r / Math.max(...circles.map((o) => o.r))))) : 0; for (const k of [0, 2, 4]) kit.later(() => kit.sound.play(pitch(s + k), 0.45, "chime"), k * 32); open(hit.g, kit); },
      brush(x0, y0, x1, y1, dt) {
        const vx = (x1 - x0) / dt, vy = (y1 - y0) / dt, v = Math.hypot(vx, vy); if (v < 750) return; const f = Math.min(1, 2600 / v);
        for (const c of circles) { const q = clamp(((c.x - x0) * (x1 - x0) + (c.y - y0) * (y1 - y0)) / (v * dt) ** 2, 0, 1); if (Math.hypot(c.x - x0 - (x1 - x0) * q, c.y - y0 - (y1 - y0) * q) > c.r + 4) continue; const k = clamp(52 / c.r, 0.35, 1) * 0.75 * f; c.vx += (vx * k - c.vx) * 0.5; c.vy += (vy * k - c.vy) * 0.5; st.live = true; }
        if (st.live) kit.dots.wake();
      },
      scroll(dy) { st.live = true; for (const c of circles) { c.vy -= dy * (1.5 + 5 * Math.random()) * clamp(52 / c.r, 0.35, 1); c.vx += dy * 3 * (Math.random() - 0.5); } },
    }),
  };
}

/** One server, opened: its dots by tool. All the other servers wait in a small ball in the corner. */
export function tools(p, n, box, g, counts) {
  const mine = [], rest = []; for (let i = 0; i < n; i++) (p.who[i] === g ? mine : rest).push(i); if (!mine.length) return null;
  const small = Math.min(64, box.h * 0.12), q = L.clusters(mine.length, { ...box, y: box.y + small + 10, h: box.h - small - 10 }, counts), d = L.disc(rest.length || 1, { x: box.x + box.w - small, y: box.y, w: small, h: small });
  const f = () => new Float32Array(n), out = { x: f(), y: f(), hot: f(), s: f(), grp: f().fill(-2), r: q.r, circles: q.circles, ball: { x: d.cx, y: d.cy, r: small / 2 } };
  mine.forEach((i, j) => { out.x[i] = q.x[j]; out.y[i] = q.y[j]; out.hot[i] = q.hot[j]; out.s[i] = 1; out.grp[i] = q.who[j]; });
  rest.forEach((i, j) => { out.x[i] = d.x[j]; out.y[i] = d.y[j]; out.s[i] = Math.min(d.r, small * 0.05) / q.r; }); return out;
}

/** Calendar: it plays by itself from the first column, a note for every column, and a click plays it from there. The columns jump under the pointer, and dragging picks a stretch of the year. lasts is how long all of it takes, in seconds. */
export function calendar(p, bars, { stretch, one, monthOf }) {
  const col = (x) => clamp(Math.floor((x - p.left) / p.slot), 0, p.bars - 1), most = Math.max(...bars);
  const beat = clamp(9.5 / bars.length, 0.075, 0.2);
  return { ...p, lasts: beat * bars.length, toy: (kit) => {
    let raf = 0, at = -1, alone = false; const stop = () => { if (!raf) return; cancelAnimationFrame(raf); raf = 0; at = -1; kit.point(null); }, ring = (i, loud = 1) => bars[i] && kit.sound.play(pitch(note(bars[i], most)), (0.35 + (0.6 * bars[i]) / most) * loud);
    const from = (first, itself) => {
      stop(); alone = itself; const t0 = performance.now() + 60; let month = -1;
      const tick = () => {
        raf = requestAnimationFrame(tick); const i = first + Math.floor((performance.now() - t0) / 1000 / beat); if (i === at || i < first) return; if (i >= bars.length) return stop();
        at = i; const m = monthOf(i); if (m !== month) { kit.sound.play(pitch([0, 3, -1, 4][m % 4]) / 4, 0.75, "bass"); month = m; }
        kit.point(one(i)); if (bars[i]) { ring(i); kit.dots.hop(i, 160 + (340 * bars[i]) / most); }
      }; tick();
    };
    return {
      calm: true, stop, get playing() { return raf > 0; },
      /** The column it has come to by itself, or -1 when it isn't playing or somebody started it. */
      get itself() { return raf && alone ? Math.max(0, at) : -1; },
      begin(first = 0) { from(first, true); },
      brush(x0, y0, x1, y1) { if (raf || y1 < p.sky) return; const a = col(x0), b = col(x1); if (a === b) return; ring(b, 0.6); const way = Math.sign(b - a); kit.dots.hop(Math.min(a + way, b), 210, Math.max(a + way, b)); },
      grab(x, y) {
        if (y < p.sky) return null; stop(); kit.sound.start(); const a = col(x); let was = a;
        const show = (b) => { if (b !== was) { ring(b); kit.dots.hop(b, 260); was = b; } kit.pin({ g: Math.min(a, b), to: Math.max(a, b), ...stretch(Math.min(a, b), Math.max(a, b)) }); }; return { move(x1) { show(col(x1)); } };
      },
      tap(hit) { if (raf && !alone) return stop(); kit.sound.start(); from(hit.g, false); },
    };
  } };
}

/** Clock: a music box. Only a hand turns it: a pointer that crosses it, or the page scrolling, leaves it still and silent. Turned, the hours play as they pass the top, louder the more calls they have. Let go, it soon stops and turns back upright. */
export function musicBox(p, n, { hours, ticks, text }) {
  const { cx, cy, R, r0 } = p, wedge = TAU / 24, most = Math.max(...hours), st = { turn: 0, w: 0, held: false, hour: 0, home: true, rest: 1 };
  const passing = () => (((Math.round(-st.turn / wedge) % 24) + 24) % 24);
  return {
    ...p, state: st, hourAt: (x, y) => (((Math.round((Math.atan2(y - cy, x - cx) + Math.PI / 2 - st.turn) / wedge) % 24) + 24) % 24),
    step(dt, T) {
      st.rest += dt;
      if (!st.held) {
        if (!st.home) { st.w = near(st.w, 0, dt, 2); st.home = Math.abs(st.w) < 0.45; }
        else { const home = Math.round(st.turn / TAU) * TAU, gone = home - st.turn; st.w = clamp(gone * 3, -1.2, 1.2); if (Math.abs(gone) < 0.002) { st.turn = home; st.w = 0; if (!st.moved) return false; } }
        st.turn += st.w * dt;
      }
      const h = passing(); if (h !== st.hour) { st.hour = h; st.ring?.(h); } st.moved = st.w !== 0 || st.held;
      for (let i = 0; i < n; i++) { const a = T.ang[i] + st.turn - Math.PI / 2; T.x[i] = cx + T.rad[i] * Math.cos(a); T.y[i] = cy + T.rad[i] * Math.sin(a); }
      for (const { h: q, node } of ticks) { const a = q * wedge + st.turn - Math.PI / 2; node.style.left = `${(cx + Math.cos(a) * r0 * 0.66).toFixed(1)}px`; node.style.top = `${(cy + Math.sin(a) * r0 * 0.72).toFixed(1)}px`; }
    },
    toy: (kit) => {
      const strike = (h, aloud = true) => { if (hours[h] && aloud) { kit.sound.play(pitch(note(hours[h], most)), 0.3 + (0.7 * hours[h]) / most, "chime"); if (h % 6 === 0) kit.sound.play(pitch([0, 3, -1, 4][h / 6]) / 4, 0.4, "bass"); } kit.point({ g: h, x: cx, y: cy, text: text(h) }); };
      // Turned fast, it skips hours rather than play them on top of each other.
      st.ring = (h) => { if (st.home) return kit.point(null); const aloud = st.rest > 0.07; if (aloud && hours[h]) st.rest = 0; strike(h, aloud); };
      return {
        get playing() { return !st.home; },
        scroll() {},
        tap(hit) { kit.sound.start(); strike(hit.g); kit.dots.hop(hit.g, 420); },
        grab(x, y) { if (Math.hypot(x - cx, y - cy) > R + 24) return null; kit.sound.start(); let a = Math.atan2(y - cy, x - cx); st.held = true; st.home = false; return { move(x1, y1, dt) { const b = Math.atan2(y1 - cy, x1 - cx), d = turnTo(b - a); a = b; st.turn += d; st.w += (d / dt - st.w) * 0.4; }, drop(vx = 0, vy = 0) { st.held = false; st.w = vx || vy ? clamp(st.w, -2.4, 2.4) : 0; } }; },
      };
    },
  };
}

/** The river. A band runs along with whatever crosses it, and drags the ones next to it along. */
export function currents(p, n) {
  const v = p.bands.map(() => 0), st = { held: -1 }, fast = (x) => clamp(x, -4500, 4500);
  return {
    ...p, state: st, v,
    step(dt, T) {
      const before = v.slice(); v.forEach((_, s) => { if (s === st.held) return; let pull = 0; for (const o of before) pull += o - before[s]; v[s] = near(before[s] + pull * Math.min(0.1, dt * 0.35), 0, dt, 0.8); });
      for (let i = 0; i < n; i++) { let q = T.q[i] + (0.011 + v[T.band[i]] / p.wide / 2) * dt; q -= Math.floor(q); T.q[i] = q; p.put(T, i); }
    },
    toy: ({ sound }) => {
      // A band plays the months the pointer crosses in it: the more calls, the higher.
      const most = Math.max(...p.bands.flatMap((b) => b.n)); let at = -1; const hear = (x, y, speed) => { const s = p.bandAt(x, y), i = clamp(Math.floor((x - p.left) / p.slot), 0, p.steps - 1), here = s < 0 ? -1 : s * 1000 + i; if (here === at) return; at = here; if (s >= 0 && p.bands[s].n[i]) sound.play(pitch(note(p.bands[s].n[i], most) - 1), clamp(0.22 + speed / 4200, 0, 0.7)); };
      return {
      grab(x, y) {
        const s = p.bandAt(x, y); let ax = x, ay = y; if (s < 0) return null; st.held = s;
        return { move(x1, y1, dt) {
          const vx = (x1 - ax) / dt; hear(x1, y1, Math.hypot(vx, (y1 - ay) / dt)); v[s] += (fast(vx) - v[s]) * 0.5;
          ax = x1; ay = y1;
        }, drop(vx) { st.held = -1; v[s] = fast(vx); } };
      },
      brush(x0, y0, x1, y1, dt) { hear(x1, y1, Math.hypot(x1 - x0, y1 - y0) / dt); const s = p.bandAt(x1, y1), vx = clamp((x1 - x0) / dt, -3200, 3200); if (s < 0 || Math.abs(vx) < 160 || (vx * v[s] > 0 && Math.abs(vx) < Math.abs(v[s]))) return; v[s] = near(v[s], vx, dt, 10); },
      scroll(dy) { v.forEach((_, s) => (v[s] = clamp(v[s] + dy * 6, -3200, 3200))); },
      };
    },
  };
}

/** Extras: sand. The pointer digs through it, scrolling shakes it, and it slides down when it stands too steep. */
export function sand(p, n) {
  const { left, wide, pitch: q, bottom } = p, count = Math.max(1, Math.ceil((wide - q / 2) / q)), st = { piles: null, loose: 0, live: false }, colOf = (x) => clamp(Math.floor((x - left) / q), 0, count - 1), midX = (c) => left + (c + 0.5) * q, midY = (level) => bottom - q * (level + 0.5);
  const sort = (T) => { if (st.piles) return; st.piles = Array.from({ length: count }, () => []); const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => T.y[b] - T.y[a]); for (const i of order) st.piles[colOf(T.x[i])].push(i); };
  const place = (T, i, c, level) => { T.x[i] = midX(c); T.y[i] = midY(level); };
  const free = (D, i, vx, vy) => { D.loose[i] = 1; D.vx[i] = vx; D.vy[i] = vy; st.loose++; };
  /** Takes the grains of a column that match out of it. The ones above them drop. */
  const take = (T, c, match, then) => { const pile = st.piles[c]; let k = 0; for (let j = 0; j < pile.length; j++) { const i = pile[j]; if (match(i)) then(i); else { if (k !== j) { pile[k] = i; place(T, i, c, k); } k++; } } pile.length = k; };
  const dig = (D, T, x, y, vx, vy, reach) => { sort(T); for (let c = colOf(x - reach); c <= colOf(x + reach); c++) { const h = reach ** 2 - (midX(c) - x) ** 2; if (h > 0) take(T, c, (i) => (T.y[i] - y) ** 2 < h, (i) => free(D, i, vx * (0.15 + Math.random()) + (Math.random() - 0.5) * 380, vy * (0.15 + Math.random()) - 260 * Math.random())); } st.live = true; D.wake(); };
  return {
    ...p, slack: 1, reach: 190, state: st, count,
    step(dt, T, D) {
      if (!st.live) return false; const { piles } = st, right = left + wide; let slid = 0;
      if (st.loose) for (let i = 0; i < n; i++) {
        if (!D.loose[i]) continue; D.vy[i] += 1900 * dt; let x = D.x[i] + D.vx[i] * dt; const y = D.y[i] + D.vy[i] * dt; if (x < left) { x = left; D.vx[i] = Math.abs(D.vx[i]) * 0.5; } else if (x > right) { x = right; D.vx[i] = -Math.abs(D.vx[i]) * 0.5; } D.x[i] = x; D.y[i] = y;
        const c = colOf(x), pile = piles[c]; if (D.vy[i] > 0 && y >= midY(pile.length)) { place(T, i, c, pile.length); pile.push(i); D.loose[i] = 0; D.vx[i] *= 0.2; D.vy[i] *= -0.12; st.loose--; }
      }
      for (let pass = 0; pass < 3; pass++) for (let c = pass % 2; c < count - 1; c++) { const a = piles[c], b = piles[c + 1], d = a.length - b.length; if (d > 2) { const i = a.pop(); b.push(i); place(T, i, c + 1, b.length - 1); slid++; } else if (d < -2) { const i = b.pop(); a.push(i); place(T, i, c, a.length - 1); slid++; } }
      if (!st.loose && !slid) st.live = false;
    },
    lift(i, D) { const T = D.t; sort(T); if (D.loose[i]) return void st.loose--; const c = colOf(T.x[i]), pile = st.piles[c], j = pile.indexOf(i); if (j >= 0) { pile.splice(j, 1); for (let k = j; k < pile.length; k++) place(T, pile[k], c, k); st.live = true; } },
    spill(i, D) { D.vx[i] *= 0.25; D.vy[i] *= 0.25; free(D, i, D.vx[i], D.vy[i]); st.live = true; },
    toy: ({ dots, sound }, hiss = along(sound, (x, y) => 9 - (y - bottom + p.tall) / Math.max(1, p.tall) * 7, { every: 22, gap: 46, voice: "grain", loud: 0.75 })) => ({
      grab(x, y) { if (y < bottom - p.tall - 60) return null; let ax = x, ay = y; return { move(x1, y1, dt) { hiss(ax, ay, x1, y1, dt); const vx = clamp((x1 - ax) / dt, -2400, 2400), vy = clamp((y1 - ay) / dt, -2400, 1200), far = Math.hypot(x1 - ax, y1 - ay), many = Math.min(8, Math.max(1, Math.ceil(far / 30))); for (let k = 1; k <= many; k++) dig(dots, dots.t, ax + ((x1 - ax) * k) / many, ay + ((y1 - ay) * k) / many, vx, vy, 46); ax = x1; ay = y1; } }; },
      brush(x0, y0, x1, y1, dt) { const vx = clamp((x1 - x0) / dt, -2000, 2000), vy = clamp((y1 - y0) / dt, -2000, 900), far = Math.hypot(x1 - x0, y1 - y0); if (y1 < bottom - p.tall - 30 || far / dt < 120) return; hiss(x0, y0, x1, y1, dt); const many = Math.min(8, Math.max(1, Math.ceil(far / 24))); for (let k = 1; k <= many; k++) dig(dots, dots.t, x0 + ((x1 - x0) * k) / many, y0 + ((y1 - y0) * k) / many, vx * 0.7, vy * 0.7, 30); },
      scroll(dy) { st.shook = (st.shook ?? 0) + Math.abs(dy); if (st.shook < 40) return; const T = dots.t, up = Math.min(900, 260 + st.shook * 5); st.shook = 0; sound.play(pitch(3), 0.4, "grain"); sort(T); for (let c = 0; c < count; c++) take(T, c, () => Math.random() < 0.14, (i) => free(dots, i, (Math.random() - 0.5) * 320, -up * (0.3 + 0.7 * Math.random()))); st.live = true; dots.wake(); },
    }),
  };
}

/** Whatever runs through loose dots carries them along, and plays higher to the right. */
export function swept({ dots, sound }) {
  const sing = along(sound, (x) => (13 * x) / (dots.w || 1) - 2, { every: 52, gap: 75, voice: "soft", loud: 1 }), brush = (...way) => { dots.sweep(...way); sing(...way); };
  return { brush, grab(x, y, how) { if (how === "mouse") return null; let ax = x, ay = y; return { move(x1, y1, dt) { brush(ax, ay, x1, y1, dt); ax = x1; ay = y1; } }; } };
}
/** Cover: the pointer carries the dots along. */
export const loose = (p) => ({ ...p, toy: swept });

/** How many calls are in the ball. */
export const inHand = (held, n, per, calls) => (held >= n ? [`All ${num(calls)}`, calls === 1 ? "call" : "calls"] : [num(Math.min(calls, held * per)), held * per === 1 ? "call" : "calls"]);
