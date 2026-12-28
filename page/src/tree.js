// The tree of a contributor: a branch for each repository, January where it leaves the trunk and December in the middle of its curl.
import { pitch } from "./sound.js";

const TAU = Math.PI * 2, N = 420, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), f32 = (n) => new Float32Array(n), soft = (q) => q * q * (3 - 2 * q);
const START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334], day = (d) => START[+d.slice(5, 7) - 1] + +d.slice(8, 10) - 0.5;
const bez = (P, t) => { const u = 1 - t, a = u ** 3, b = 3 * u * u * t, c = 3 * u * t * t, d = t ** 3; return [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]]; };

/** Where a day falls on a branch, from 0 to 1. Busy weeks get more of it, so that what happened in them has room. */
function bent(days) {
  const near = f32(366), sum = f32(367); for (const d of days) for (let j = -9; j <= 9; j++) { const q = Math.floor(d) + j; if (q >= 0 && q < 366) near[q] += Math.exp(-(j * j) / 26); }
  for (let i = 0; i < 366; i++) sum[i + 1] = sum[i] + near[i]; return (d) => { const i = clamp(Math.floor(d), 0, 365); return (0.3 * d) / 366 + (0.7 * (sum[i] + near[i] * (d - i))) / (sum[366] || 1); };
}
/** Moves places on a line apart until none are closer than gap, each as little as possible. They keep their order. */
function apart(v, gap, long) {
  const n = v.length; if (n * gap > long) return v.map((_, i) => ((i + 0.5) / n) * long);
  // Places that would touch become one block, which sits at the middle of where they wanted to be.
  const blocks = []; v.forEach((a, i) => { let b = { sum: a - i * gap, n: 1 }; while (blocks.length && blocks.at(-1).sum / blocks.at(-1).n >= b.sum / b.n) { const o = blocks.pop(); b = { sum: o.sum + b.sum, n: o.n + b.n }; } blocks.push(b); });
  return blocks.flatMap((b) => Array(b.n).fill(clamp(b.sum / b.n, 0, long - (n - 1) * gap))).map((a, i) => a + i * gap);
}
/** Finds a place for every branch: none crosses another, and the biggest is on top. Each has pieces b apart, or fewer pieces when there is no room for all of them. */
function placed(box, base, branches, small) {
  const least = small ? 12 : 17, cx = base[0], stem = (c) => { const x = c.x - c.s * c.R, d = base[1] - c.y; return [base, [cx, base[1] - d * 0.42], [x, c.y + d * 0.45], [x, c.y]]; };
  for (let b = small ? 15.5 : 24, keep = 1; ; b > least || keep < 0.03 ? (b *= 0.955) : (keep *= 0.85)) {
    const gap = b * 1.72, put = [], room = gap * 0.36, all = branches.map((f) => ({ ...f, gap, R: Math.max(gap * 0.95, Math.sqrt((Math.max(f.l.length * keep, 2.4) * b * 0.96 * gap) / Math.PI) + gap * 0.42) })).sort((x, y) => y.R - x.R);
    for (const [i, f] of all.entries()) {
      let best = null; const R = f.R + room, tx = box.x + box.w * (i === 0 ? 0.62 : i === 1 ? 0.24 : i % 2 ? 0.16 : 0.86), ty = box.y + box.h * (i === 0 ? 0.3 : i === 1 ? 0.36 : i < 4 ? 0.62 : 0.14);
      for (let x = box.x + R; x <= box.x + box.w - R; x += 7) for (let y = box.y + R + 16; y <= base[1] - f.R * 0.55; y += 7) for (const s of [1, -1]) {
        const d = Math.hypot(x - tx, y - ty) + ((x - cx) * s < 0 ? 26 : 0); if ((best && d >= best.d) || put.some((o) => Math.hypot(o.x - x, o.y - y) < o.R + f.R + gap * 0.9)) continue;
        const c = { ...f, x, y, s, d }, P = stem(c); c.line = Array.from({ length: 16 }, (_, k) => bez(P, 0.1 + k * 0.06));
        if (c.line.some((v, k) => (k < 12 && Math.hypot(x - v[0], y - v[1]) < f.R * 0.98) || put.some((o) => Math.hypot(o.x - v[0], o.y - v[1]) < o.R + gap * 0.5 || (k > 5 && o.line.some((w, m) => m > 3 && Math.hypot(w[0] - v[0], w[1] - v[1]) < gap * 0.72))))) continue;
        if (put.some((o) => o.line.some((w) => Math.hypot(w[0] - x, w[1] - y) < f.R + gap * 0.5))) continue; c.P = P; best = c;
      }
      if (!best) break; put.push(best);
    }
    if (put.length === all.length) return { put, b }; if (b < 3) return { put: all.map((f, i) => { const c = { ...f, x: cx + (i % 2 ? -1 : 1) * box.w * 0.2, y: box.y + box.h * 0.4, s: i % 2 ? -1 : 1 }; c.P = stem(c); return c; }), b };
  }
}

/**
 * branches: [{ name, l: [{ g, d, hot }] }], each list by date. g is the kind of a piece, d its day, and hot says that it has the bright color.
 * spots are the pieces that got a bead, and signs the names. Both move with the tree. trunk is the group of the dots that stand for nothing.
 */
export function tree(n, box, branches, trunk = -1) {
  const small = box.w < 500, foot = box.y + box.h, cx = box.x + box.w / 2, base = [cx, foot - box.h * 0.1], thick = small ? 13 : 22, { put: arms, b } = placed(box, base, branches.filter((f) => f.l.length), small);
  for (const [j, f] of arms.entries()) {
    // The branch as one line with a bend at every step, so that it can curl and uncurl.
    const raw = Array.from({ length: 90 }, (_, i) => bez(f.P, i / 90)), end = f.gap * 0.3, turns = Math.max(0.6, (f.R - end) / f.gap); for (let i = 0; i <= 500; i++) { const q = i / 500, r = f.R + (end - f.R) * q, a = (f.s > 0 ? Math.PI : 0) + f.s * q * turns * TAU; raw.push([f.x + r * Math.cos(a), f.y + r * Math.sin(a)]); }
    const far = [0]; for (let i = 1; i < raw.length; i++) far.push(far[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1])); const L = (f.L = far.at(-1)); f.stem = far[90] / L;
    let k = 0, was = null; const even = Array.from({ length: N + 1 }, (_, i) => { const d = (i / N) * L; while (k < far.length - 2 && far[k + 1] < d) k++; const u = (d - far[k]) / (far[k + 1] - far[k] || 1); return [raw[k][0] + (raw[k + 1][0] - raw[k][0]) * u, raw[k][1] + (raw[k + 1][1] - raw[k][1]) * u]; });
    f.turn = f32(N); for (let i = 0; i < N; i++) { const a = Math.atan2(even[i + 1][1] - even[i][1], even[i + 1][0] - even[i][0]); if (was === null) f.head = a; else f.turn[i] = Math.atan2(Math.sin(a - was), Math.cos(a - was)); was = a; }
    for (const key of ["px", "py", "nx", "ny"]) f[key] = f32(N + 1); f.j = j; f.e = f.v = 0; f.lay = even;
  }
  for (const f of arms) {
    // Its beads start where the branches have parted.
    const L = f.L, others = arms.filter((o) => o !== f), free = f.lay.findIndex((v, i) => i > f.stem * N * 0.4 && others.every((o) => { for (let k = 0; k < o.stem * N * 1.1; k += 3) if (Math.hypot(o.lay[k][0] - v[0], o.lay[k][1] - v[1]) < f.gap * 0.62) return false; return true; })), from = (f.from = Math.min(L * 0.6, Math.max(b, f.stem * L * 0.5, (free / N) * L))), room = L - from - b * 0.4, fits = Math.max(1, Math.floor(room / (b * 0.92))), m = f.l.length; f.on = m <= fits ? f.l : Array.from({ length: fits }, (_, i) => f.l[Math.floor(((i + 0.5) * m) / fits)]);
    const days = f.on.map((it) => day(it.d)), warp = bent(days); f.at = apart(days.map((d) => warp(d) * room), Math.min(b, (room * 0.97) / f.on.length), room).map((d) => d + from);
    // It is as thick as it was busy there, and wood where it leaves the trunk.
    const busy = (d) => { let v = 0; for (const a of f.at) { const u = (a - d) / (b * 2.6); if (u * u < 9) v += Math.exp(-u * u); } return v; }, most = Math.max(...f.at.map(busy)), wide = Float32Array.from({ length: N + 1 }, (_, i) => { const d = (i / N) * L, h = f.gap * (0.1 + 0.27 * Math.sqrt(busy(d) / most)) * clamp((L - d) / (b * 1.2) + 0.45); return d < from ? Math.max(h * (0.6 + (0.4 * d) / from), f.gap * (0.2 - (0.12 * d) / from)) : h; }); f.half = (d) => wide[Math.min(N, Math.round((d / L) * N))];
  }
  const places = (p, list) => {
    let c = 0; const row = (h, add) => { const m = Math.max(1, Math.round((2 * h) / p)); c += m; if (list) for (let i = 0; i < m; i++) add(((i + 0.5) / m) * 2 * h - h); };
    for (let y = base[1] - 6 + p / 2; y < foot + p / 2; y += p) { const q = clamp((y - base[1] + 6) / (foot - base[1] + 6)); row(thick * (0.42 + 0.2 * q + 0.95 * q ** 4), (o) => list.push([cx + o, Math.min(y, foot), -1, 0, 0, trunk, 0])); }
    for (const f of arms) { let i = 0; for (let d = p / 2; d < f.L; d += p) { while (i < f.on.length - 1 && Math.abs(f.at[i + 1] - d) < Math.abs(f.at[i] - d)) i++; const wood = d < f.from - b * 0.7, it = f.on[i]; row(f.half(d), (o) => list.push([0, 0, f.j, (d / f.L) * N, o, wood ? trunk : it.g, !wood && it.hot ? 1 : 0])); } }
    return c;
  };
  let p = 4; for (let i = 0; i < 9; i++) p = Math.max(0.45, p * Math.sqrt(places(p) / n)); const list = []; places(p, list);
  // Exactly one place for each dot. The few left over double up.
  const out = { x: f32(n), y: f32(n), hot: f32(n), grp: f32(n), arm: f32(n), pos: f32(n), side: f32(n), hx: f32(n), hy: f32(n) }; let seed = 5; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  for (let i = 0; i < n; i++) { const o = list[i % list.length]; out.hx[i] = o[0]; out.hy[i] = o[1]; out.arm[i] = o[2]; out.pos[i] = o[3]; out.side[i] = o[4]; out.grp[i] = o[5]; out.hot[i] = o[6]; }

  let t = 0, lean = 0, lv = 0, grown = 1, wind = 0, pulled = false; const spots = arms.flatMap((f) => f.on.map((it, i) => ({ it, f, pos: (f.at[i] / f.L) * N, x: 0, y: 0 }))), signs = arms.map((f) => ({ f, text: f.name ?? "", x: 0, y: 0, way: -1 }));
  const bend = (f) => { const h = (f.L / N) * grown, e = f.e + (1 - grown) * 1.6, s = f.stem * N, tilt = (lean * 0.8) / s; let a = f.head + lean * 0.35, x = base[0], y = base[1]; for (let i = 0; i <= N; i++) { const c = Math.cos(a), z = Math.sin(a); f.px[i] = x; f.py[i] = y; f.nx[i] = -z; f.ny[i] = c; if (i === N) break; x += h * c; y += h * z; const k = Math.min(i + 1, N - 1); a += f.turn[k] * (1 + (k > s ? e : e * 0.3)) + (k < s ? tilt : 0) + wind * 0.00016 * Math.sin(t * 0.9 + f.j * 2 + (k / N) * 3); } };
  const line = (f, pos) => { const i = Math.min(N - 1, pos | 0), u = pos - i; return [f.px[i] + (f.px[i + 1] - f.px[i]) * u, f.py[i] + (f.py[i + 1] - f.py[i]) * u]; };
  const place = () => {
    for (const f of arms) bend(f); for (const s of spots) [s.x, s.y] = line(s.f, s.pos);
    // A name goes over or under its curl, wherever it covers the least of the tree, and stays on that side.
    for (const g of signs) { const f = g.f; let top = 1e9, low = -1e9, x = 0, z = 0; for (let i = Math.ceil(f.stem * N); i <= N; i += 6) { if (f.py[i] < top) { top = f.py[i]; x = f.px[i]; } if (f.py[i] > low && i > f.stem * N + 20) { low = f.py[i]; z = f.px[i]; } } const w = g.text.length * 3.35 + 4, inside = (v) => clamp(v, box.x + w, Math.max(box.x + w, box.x + box.w - w)), edge = f.x > cx ? box.x + box.w - w : box.x + w, up = top - f.gap * 0.37 - 11, down = low + f.gap * 0.37 + 11, ways = [[inside(x), up], [inside(z), down], [edge, down + 4], [edge, up]];
      if (g.way < 0) { const hits = ways.map(([a, c]) => arms.reduce((m, o) => { for (let i = 0; i <= N; i += 3) { const h = o.half((i / N) * o.L); if (Math.abs(o.px[i] - a) < w + h && Math.abs(o.py[i] - c) < 9 + h * 0.5) m++; } return m; }, 0)); g.way = hits.indexOf(Math.min(...hits)); } [g.x, g.y] = ways[g.way]; }
  };
  const fill = (T) => { for (let i = 0; i < n; i++) { if (T.arm[i] < 0) { T.x[i] = cx + (T.hx[i] - cx) * soft(clamp(grown * 4)); T.y[i] = foot + (T.hy[i] - foot) * soft(clamp(grown * 4)); continue; } const f = arms[T.arm[i]], k = Math.min(N - 1, T.pos[i] | 0), u = T.pos[i] - k, o = T.side[i] * (0.25 + 0.75 * grown); T.x[i] = f.px[k] + (f.px[k + 1] - f.px[k]) * u + (f.nx[k] + (f.nx[k + 1] - f.nx[k]) * u) * o; T.y[i] = f.py[k] + (f.py[k + 1] - f.py[k]) * u + (f.ny[k] + (f.ny[k + 1] - f.ny[k]) * u) * o; } };
  place(); fill(out); const total = arms.reduce((a, f) => a + f.l.length, 0);
  return {
    ...out, r: clamp(p * 0.47, 0.5, small ? 4 : 6), spots, signs, arms, total, cx, foot, grow(q) { grown = q; },
    step(dt, T, D) {
      const calm = !!D?.still?.matches, at = D?.pointer, held = at && !pulled && spots.some((q) => Math.hypot(q.x - at.x, q.y - at.y + (D.offset ?? 0)) < 24);
      // A tree that is pointed at holds still, so that a bead can be clicked.
      if (held) { lean += (lv *= Math.exp(-dt * 30)) * dt; for (const f of arms) f.e = clamp(f.e + (f.v *= Math.exp(-dt * 30)) * dt, -0.3, 0.6); place(); fill(T); return true; }
      t += dt; lv += (-lean * 16 - lv * 2) * dt; lean += lv * dt; let busy = Math.abs(lean) + Math.abs(lv) > 0.002; for (const f of arms) { f.v += (-f.e * 20 - f.v * 2.3) * dt; f.e = clamp(f.e + f.v * dt, -0.3, 0.6); if (Math.abs(f.e) + Math.abs(f.v) > 0.002) busy = true; }
      wind = calm ? 0 : wind + (1 - wind) * Math.min(1, dt * 1.5); place(); fill(T); return !calm || busy;
    },
    /** The branch under a point, if there is one. */
    armAt(x, y) { for (const f of arms) for (let i = 0; i <= N; i += 2) if (Math.hypot(f.px[i] - x, f.py[i] - y) < f.half((i / N) * f.L) + 4) return f; return null; },
    toy({ sound, dots }) {
      let gone = 0; const pull = (xa, ya, xb, yb, k) => {
        const dx = xb - xa; lv = clamp(lv + dx * 0.006 * k, -1.4, 1.4); let on = null, least = 1e9; for (const f of arms) { const d = Math.hypot(xb - f.x, yb - f.y) - f.R, near = d < f.gap; if (d < least) { least = d; on = f; } f.v = clamp(f.v - f.s * dx * (near ? 0.012 : 0.004) * k, -1.5, 1.5); }
        if ((gone += Math.abs(dx)) > 26) { gone = 0; if (on) sound.play(pitch(Math.max(0, Math.round(6 + on.e * 22) + on.j * 2)), 0.5, "chime"); } dots.wake();
      };
      // A mouse that passes by only brushes it, however fast it goes.
      return { brush: (xa, ya, xb, yb) => pull(xb - clamp(xb - xa, -14, 14), ya, xb, yb, 0.5), grab(x, y) { sound.start(); pulled = true; let a = x, c = y; return { move(x1, y1) { pull(a, c, x1, y1, 1.6); a = x1; c = y1; }, drop() { pulled = false; } }; }, scroll(dy) { for (const f of arms) f.v = clamp(f.v + dy * 0.004, -0.9, 0.9); } };
    },
  };
}
