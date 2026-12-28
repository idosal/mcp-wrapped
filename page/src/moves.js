// How the dots travel from one chapter to the next. Each move belongs to the chapter it arrives at, starts from
// wherever the dots are, and says something about the numbers: calls arrive by date, calls that failed turn red.
import { share, ways } from "./layouts.js";

const TAU = Math.PI * 2, clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), mix = (a, b, e) => a + (b - a) * e, wrap = (a) => ((a % TAU) + TAU) % TAU;
const out3 = (q) => 1 - (1 - q) ** 3, out5 = (q) => 1 - (1 - q) ** 5, both = (q) => (q < 0.5 ? 4 * q * q * q : 1 - (2 - 2 * q) ** 3 / 2), soft = (q) => q * q * (3 - 2 * q);
const f32 = (n) => new Float32Array(n), noise = Float32Array.from({ length: 4096 }, () => Math.random());

/** Indexes ordered by a key. A radix sort in two passes, so that a move over 50,000 dots starts without a pause. */
function sorted(n, key) {
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { if (key[i] < lo) lo = key[i]; if (key[i] > hi) hi = key[i]; }
  const k = (2 ** 22 - 1) / (hi - lo || 1), q = new Uint32Array(n); let from = new Uint32Array(n), to = new Uint32Array(n);
  for (let i = 0; i < n; i++) { q[i] = (key[i] - lo) * k; from[i] = i; }
  for (const bits of [0, 11]) {
    const at = new Uint32Array(2049); for (let i = 0; i < n; i++) at[((q[i] >>> bits) & 2047) + 1]++;
    for (let i = 0; i < 2048; i++) at[i + 1] += at[i];
    for (let i = 0; i < n; i++) to[at[(q[from[i]] >>> bits) & 2047]++] = from[i];
    [from, to] = [to, from];
  }
  return from;
}
/** Indexes in strips: ordered by a, cut into equal strips, each ordered by b. */
export function strips(n, a, b, s = Math.ceil(Math.sqrt(n / 2))) {
  const size = Math.ceil(n / s), key = new Float64Array(n); let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { if (b[i] < lo) lo = b[i]; if (b[i] > hi) hi = b[i]; }
  sorted(n, a).forEach((d, i) => (key[d] = Math.floor(i / size) + ((b[d] - lo) / (hi - lo + 1)) * 0.999)); return sorted(n, key);
}
/** Gives the dots listed in one order the places listed in another. */
export const pair = (dots, places) => { const slot = new Uint32Array(dots.length); dots.forEach((d, i) => (slot[d] = places[i])); return slot; };
/** A layout with its places rearranged, so that index i is dot i. */
export function take(raw, slot) { const t = { ...raw }; for (const [k, v] of Object.entries(raw)) if (v instanceof Float32Array && v.length === slot.length) { const o = (t[k] = new Float32Array(v.length)); for (let i = 0; i < o.length; i++) o[i] = v[slot[i]]; } return t; }
const middle = (D) => { let x = 0, y = 0; for (let i = 0; i < D.n; i++) { x += D.x[i]; y += D.y[i]; } return [x / D.n, y / D.n]; };
const begin = (D, raw, slot) => ({ T: take(raw, slot), slot, x0: D.x.slice(), y0: D.y.slice(), h0: D.h.slice(), s0: D.s.slice() });

/* The next chapter's color comes in with the shape of its chart. path() draws it, inside() tells a dot which color it is on. */
const far = (D, x, y) => Math.hypot(Math.max(x, D.w - x), Math.max(y, D.hgt - y)) + 4;
const span = (t, from, long) => clamp((t - from) / long);
const wipes = {
  iris: (D, x, y, from, long) => { const R = (t) => far(D, x, y + D.offset) * both(span(t, from, long)); return { end: from + long, path: (g, t) => g.arc(x, y + D.offset, R(t), 0, TAU), inside: (px, py, t) => (px - x) ** 2 + (py - y - D.offset) ** 2 < R(t) ** 2 }; },
  spiral: (D, x, y, from, long, count = 7) => { const W = () => far(D, x, y + D.offset) / count, e = (t) => both(span(t, from, long)); return { end: from + long, path: (g, t) => { const w = W(), k = e(t), at = (a, r) => g.lineTo(x + Math.max(0, r) * Math.cos(a), y + D.offset + Math.max(0, r) * Math.sin(a)), end = TAU * (count + 1); g.moveTo(x, y + D.offset); for (let a = -TAU; a <= end; a += 0.12) at(a, (a / TAU + k) * w); for (let a = end; a >= -TAU; a -= 0.12) at(a, (a / TAU) * w); g.closePath(); }, inside: (px, py, t) => { const dx = px - x, dy = py - y - D.offset, f = Math.hypot(dx, dy) / W() - wrap(Math.atan2(dy, dx)) / TAU; return f - Math.floor(f) < e(t); } }; },
  pools: (D, spots, from, long) => { const reach = Math.max(...spots.map((c) => far(D, c.x, c.y + D.offset))), R = (t, c) => (t < c.at ? 0 : c.r * 1.2 * out3(span(t, c.at, 0.4))) + (t < from ? 0 : reach * both(span(t, from, long)) * (c === spots[0] ? 1 : 0.55)); return { end: from + long, path: (g, t) => spots.forEach((c) => { g.moveTo(c.x + R(t, c), c.y + D.offset); g.arc(c.x, c.y + D.offset, R(t, c), 0, TAU); }), inside: (px, py, t) => spots.some((c) => (px - c.x) ** 2 + (py - c.y - D.offset) ** 2 < R(t, c) ** 2) }; },
  scan: (D, at, end) => ({ end, path: (g, t) => g.rect(0, 0, at(t), D.hgt), inside: (px, py, t) => px < at(t) }),
  hand: (D, x, y, from, long) => { const a = (t) => TAU * both(span(t, from, long)); return { end: from + long, path: (g, t) => { g.moveTo(x, y + D.offset); g.arc(x, y + D.offset, far(D, x, y + D.offset), -Math.PI / 2, -Math.PI / 2 + a(t)); g.closePath(); }, inside: (px, py, t) => wrap(Math.atan2(py - y - D.offset, px - x) + Math.PI / 2) < a(t) }; },
  bands: (D, rows, from, long) => { const X = (t, j) => D.w * out3(span(t, from + ((j * 0.37) % 1) * 0.3, long)), cut = rows.map((r, j) => (j ? (r.y + rows[j - 1].y + rows[j - 1].h) / 2 : -1e4)); return { end: from + long + 0.3, path: (g, t) => rows.forEach((_, j) => { const y = Math.max(0, cut[j] + D.offset), b = j + 1 < rows.length ? cut[j + 1] + D.offset : D.hgt; if (b > y) g.rect(0, y, X(t, j), b - y + 0.5); }), inside: (px, py, t) => { let j = rows.length - 1; while (j && py - D.offset < cut[j]) j--; return px < X(t, j); } }; },
  pour: (D, from, long) => { const Y = (x, t) => (D.hgt + 160) * span(t, from, long) ** 1.6 - 80 + 38 * Math.sin(x * 0.008 + t * 5) + 18 * Math.sin(x * 0.021 - t * 8); return { end: from + long, path: (g, t) => { g.moveTo(0, -200); for (let x = 0; x <= D.w + 16; x += 16) g.lineTo(x, Y(x, t)); g.lineTo(D.w + 16, -200); g.closePath(); }, inside: (px, py, t) => py < Y(px, t) }; },
  shutter: (D, x, y, from, long) => { const X = (t) => Math.max(x, D.w - x) * both(span(t, from, 0.4)), Y = (t) => (t < from ? 0 : 2 + far(D, x, y + D.offset) * both(span(t, from + 0.32, long))); return { end: from + 0.32 + long, path: (g, t) => g.rect(x - X(t), y + D.offset - Y(t), X(t) * 2, Y(t) * 2), inside: (px, py, t) => Math.abs(px - x) < X(t) && Math.abs(py - y - D.offset) < Y(t) }; },
  close: (D, x, y, from, long) => { const R = (t) => far(D, x, y + D.offset) * (1 - both(span(t, from, long))); return { end: from + long, path: (g, t) => { g.rect(0, 0, D.w, D.hgt); g.moveTo(x + R(t), y + D.offset); g.arc(x, y + D.offset, R(t), 0, TAU, true); }, inside: (px, py, t) => (px - x) ** 2 + (py - y - D.offset) ** 2 > R(t) ** 2 }; },
};

/** Cover: the calls arrive in the order they were made, and write the year from left to right. Busy weeks get more of the time. */
function write(D, raw, { first, days, front = () => {} }) {
  const n = D.n, slot = sorted(n, raw.key ?? raw.x), m = begin(D, raw, slot), { T, x0, y0 } = m, at = f32(n), replay = first && days, long = replay ? Math.min(3.6, 1.6 + days.length / 60) : 0.9, start = replay ? 0.35 : 0, fly = replay ? 0.8 : 0.9;
  const ends = []; let when;
  // They come in from the side, at the height of what they write, so none of them crosses the text below it.
  if (replay) {
    let i = 0, top = Infinity, low = -Infinity; for (let q = 0; q < n; q++) { top = Math.min(top, T.y[q]); low = Math.max(low, T.y[q]); } when = (d) => start + long * (0.4 * (d / days.length) + 0.6 * ((ends[d - 1] ?? 0) / n));
    share(n, days).forEach((c, d) => { const t0 = when(d), t1 = t0 + long * (0.4 / days.length + (0.6 * c) / n); for (let q = 0; q < c; q++, i++) { at[i] = t0 + (t1 - t0) * (q / c); x0[i] = D.w + 20 + noise[i & 4095] * 160; y0[i] = mix(top, low, 0.12 + 0.76 * noise[(i * 7) & 4095]); } ends.push(i); }); at[0] = 0;
  } else for (let i = 0; i < n; i++) at[i] = (long * i) / n;
  let d = 0; const label = (t) => { while (d < days.length - 1 && when(d + 1) <= t) d++; const i = Math.max(0, ends[d] - 1); front(T.x[i], raw.top?.(T.y[i]) ?? T.y[i], d, ends[d] / n); };
  return { ...m, dur: start + long + fly + 0.1, words: 0.4, wipe: wipes.iris(D, T.x[0], T.y[0], 0, 0.9), done: () => front(null), frame(t) {
    for (let i = 0; i < n; i++) { const q = clamp((t - at[i]) / fly), e = out5(q), u = 1 - q; D.x[i] = mix(x0[i], T.x[i], e) + (replay ? Math.sin(q * 7 + i) * 26 * u * u : 0); D.y[i] = mix(y0[i], T.y[i], e); D.h[i] = mix(m.h0[i], T.hot[i], q); D.s[i] = replay ? (t < at[i] ? 0 : 1 + 1.4 * u * u) : 1; }
    if (replay) t > start && t < start + long ? label(t) : front(null);
  } };
}

/** Total: the dots drain into the open ends of the MCP logo, the lowest first, and run along its lines until they are full. Then a wave runs out, and the calls that failed turn red. */
function fill(D, raw, play) {
  if (!raw.tube) return wind(D, raw, play);
  const n = D.n, { count = () => {}, first } = play, go = ways(raw.tube), line = new Uint8Array(n), far = f32(n), lead = f32(n), spots = new Map(); let most = 0;
  for (let i = 0; i < n; i++) { const k = i < raw.beads ? null : i % raw.beads, p = (k === null ? null : spots.get(k)) ?? go.place(raw.x[i], raw.y[i]); if (k === null) spots.set(i, p); line[i] = p.l; far[i] = p.d; most = Math.max(most, p.d); }
  // What has the longest way to go leaves first. The dots on the right take the second mouth, which is on that side.
  const START = 0.12, POUR = 1.35, FLY = 0.62, speed = most / 1.05, hop = go.half * 2, mouth = (l) => go.list[l].mouth, places = [[], []], sides = [[], []];
  sorted(n, far.map((d) => -d)).forEach((i) => places[mouth(line[i])].push(i)); sorted(n, D.x).forEach((i, q) => sides[q < places[0].length ? 0 : 1].push(i));
  const dots = [], to = []; sides.forEach((side, j) => { const low = Float32Array.from(side, (i) => -D.y[i] + 26 * noise[(i * 5) & 4095]); sorted(side.length, low).forEach((q, r) => { lead[side[q]] = r / side.length; dots.push(side[q]); }); to.push(...places[j]); });
  const m = begin(D, raw, pair(dots, to)), { T, x0, y0 } = m, l = Uint8Array.from(m.slot, (j) => line[j]), d = f32(n).map((_, i) => far[m.slot[i]]), at = f32(n), side = f32(n), cx = f32(n), cy = f32(n), r2 = f32(n), out = [0, 0]; let full = 0;
  for (let i = 0; i < n; i++) {
    at[i] = START + POUR * lead[i] + 0.1 * noise[i & 4095]; side[i] = (noise[(i * 7) & 4095] - 0.5) * go.half * 1.5; full = Math.max(full, at[i] + FLY + d[i] / speed); r2[i] = Math.hypot(T.x[i] - raw.cx, T.y[i] - raw.cy);
    // The way there bends, so that a dot is already going along the line when it gets to the mouth.
    go.at(l[i], 0, 0, out); const reach = Math.min(D.w * 0.3, 40 + 0.5 * Math.hypot(x0[i] - out[0], y0[i] - out[1])); go.at(l[i], -reach, side[i] * 2.2, out); cx[i] = out[0]; cy[i] = out[1];
  }
  const dur = full + 1.05, r0 = first ? raw.r : D.r ?? raw.r, thin = raw.fine ?? raw.r;
  return { ...m, dur, words: 1.05, wipe: wipes.iris(D, raw.cx, raw.cy, 0.05, 1.2), done: () => count(1), frame(t) {
    const now = r0 + (raw.r - r0) * soft(clamp(t / dur)), wave = (t - full) * (raw.R ?? 200) * 2.2;
    for (let i = 0; i < n; i++) {
      const q = (t - at[i]) / FLY, size = T.s ? T.s[i] : 1;
      if (q <= 0) { D.x[i] = x0[i]; D.y[i] = y0[i]; D.s[i] = (m.s0[i] * r0) / now; D.h[i] = m.h0[i] * (1 - clamp(t * 3)); continue; }
      let fly = 1;
      if (q < 1) { const e = q ** 1.5, u = 1 - e; go.at(l[i], 0, side[i], out); D.x[i] = u * u * x0[i] + 2 * u * e * cx[i] + e * e * out[0]; D.y[i] = u * u * y0[i] + 2 * u * e * cy[i] + e * e * out[1]; }
      else {
        const gone = (q - 1) * FLY * speed, left = d[i] - gone, near = soft(clamp(1 - left / hop)); go.at(l[i], Math.min(gone, d[i]), side[i], out);
        D.x[i] = mix(out[0], T.x[i], near); D.y[i] = mix(out[1], T.y[i], near); fly = 1 - clamp(-left / speed / 0.15);
      }
      const grown = size * (1 + 0.35 * Math.sin(Math.PI * clamp(1 - fly))), wide = mix(raw.r * grown, mix(m.s0[i] * r0, thin, clamp(q)), fly), w = t > full ? Math.exp(-(((r2[i] - wave) / 26) ** 2)) : 0;
      D.s[i] = (wide / now) * (1 + (T.hot[i] ? 1.1 : 0.25) * w); D.h[i] = T.hot[i] && t > full && wave > r2[i] ? 1 : 0;
    }
    count(both(clamp(t / full)));
  } };
}

/** A few calls are not enough to draw the logo, so they are wound up into a disc instead. */
function wind(D, raw, { count = () => {} }) {
  const n = D.n, m = begin(D, raw, sorted(n, raw.key)), { T, x0, y0 } = m, { cx, cy, R } = raw, a0 = f32(n), r0 = f32(n), a1 = f32(n), r1 = f32(n), roll = 1.05, fly = 0.9, hit = roll + fly - 0.1;
  for (let i = 0; i < n; i++) { const x = T.rx ? T.rx[i] : T.x[i] - cx, y = T.ry ? T.ry[i] : T.y[i] - cy; a0[i] = Math.atan2(y0[i] - cy, x0[i] - cx); r0[i] = Math.hypot(x0[i] - cx, y0[i] - cy); r1[i] = Math.hypot(x, y); a1[i] = wrap(Math.atan2(y, x) - a0[i]) + TAU; }
  return { ...m, dur: hit + 1.25, words: 0.85, wipe: wipes.iris(D, cx, cy, 0.05, 1.1), done: () => count(1), frame(t) {
    const spin = -1.5 * (1 - out3(clamp(t / (hit + 0.35)))) ** 2 + (T.spun ? T.spun() : 0), wave = (t - hit) * R * 1.7;
    for (let i = 0; i < n; i++) {
      const q = clamp((t - (roll * i) / n) / fly), e = both(q), a = a0[i] + a1[i] * e + spin * e, w = t > hit ? Math.exp(-(((r1[i] - wave) / 26) ** 2)) : 0, r = mix(r0[i], r1[i], e) + 13 * w;
      D.x[i] = cx + r * Math.cos(a); D.y[i] = cy + r * Math.sin(a); D.h[i] = T.hot[i] && wave > r1[i] ? 1 : Math.max(0, m.h0[i] * (1 - 2 * q)); D.s[i] = (1 + (T.hot[i] ? 2.4 : 0.5) * w) * (T.s ? T.s[i] : 1);
    }
    count(both(clamp(t / hit)));
  } };
}

/** Agents: something pulls at the middle of the disc. It sinks in like water down a drain, and spins up as it goes. */
function sink(D, raw) {
  // A logo that holds more dots than it shows bursts first, into the circle they make.
  const n = D.n, was = D.t?.fine && D.t.rx && D.t.beads < n ? D.t : null; let [mx, my] = middle(D), bx = D.x, by = D.y;
  if (was) { const [ox, oy] = middle({ n, x: was.x, y: was.y }), c = Math.cos(was.spun()), s = Math.sin(was.spun()); mx += was.cx - ox; my += was.cy - oy; bx = was.rx.map((x, i) => mx + x * c - was.ry[i] * s); by = was.rx.map((x, i) => my + x * s + was.ry[i] * c); }
  const r = f32(n), a = f32(n), thin = was ? was.fine / was.r : 1; for (let i = 0; i < n; i++) { r[i] = Math.hypot(bx[i] - mx, by[i] - my); a[i] = wrap(Math.atan2(by[i] - my, bx[i] - mx)); }
  // What is in the middle goes to the tip, and what is on the rim stays on top.
  const m = begin(D, raw, pair(strips(n, r, a), strips(n, raw.high, raw.ang))), { T } = m, turn = f32(n); for (let i = 0; i < n; i++) turn[i] = ((T.ang[i] - a[i] + Math.PI * 3) % TAU) - Math.PI + TAU * (1 + Math.round(1.6 * (1 - T.high[i]))); const ang0 = T.ang.slice();
  return { ...m, dur: 2.5, words: 0.95, late: !was, wipe: wipes.spiral(D, mx, my, 0.05, 1.35), frame(t) {
    const burst = was ? out3(clamp(t / 0.6)) : 1, tip = mix(1, raw.tilt, both(clamp((t - 0.15) / 1.6))), g = soft(clamp(t / 1.7));
    for (let i = 0; i < n; i++) {
      const sin = Math.sin(T.ang[i]), cos = Math.cos(T.ang[i]), h = T.high[i], q = clamp((t - 0.1 - 0.75 * h) / 1.45), e = both(q), an = a[i] + turn[i] * soft(clamp(t / 2.35)) + (T.ang[i] - ang0[i]), ra = mix(r[i], T.rad[i], both(clamp((t - 0.15 - 0.3 * h) / 1.8)));
      D.x[i] = mix(mx, T.x[i] - cos * T.rad[i], g) + Math.cos(an) * ra; D.y[i] = mix(mix(my, raw.top, g), T.y[i] - sin * T.rad[i] * raw.tilt, e) + Math.sin(an) * ra * tip; D.h[i] = mix(m.h0[i], T.hot[i], q); D.s[i] = mix(was ? mix(m.s0[i], thin, burst) : m.s0[i], T.s[i], clamp(t / 1.6));
      if (burst < 1) { D.x[i] = mix(m.x0[i], D.x[i], burst); D.y[i] = mix(m.y0[i], D.y[i], burst); }
    }
  } };
}

/** Servers: the twister walks. Its tip pours out the biggest server, then goes around it from server to server, low ones first, until nothing is left of it. */
function walk(D, raw) {
  const n = D.n, was = D.t?.ang && D.t.high ? D.t : null, lift = 0.45, long = 1.6, fly = 0.75, STEP = 1 / 120, all = raw.circles, big = all[0], around = (c) => (Math.atan2(c.y - big.y, c.x - big.x) - 1.4 + TAU * 2) % TAU, stops = [big, ...all.slice(1, 9).sort((a, b) => around(a) - around(b))];
  // It stays longer at a big server, and circles inside it. Rounding off the corners makes one line of the stops.
  let clock = lift; const cost = stops.map((c, j) => [j ? 0.16 * Math.hypot(c.x - stops[j - 1].x, c.y - stops[j - 1].y) : 0, c.r]), sum = cost.flat().reduce((u, v) => u + v, 0) || 1; stops.forEach((c, j) => { c.from = clock += (long * cost[j][0]) / sum; c.to = clock += (long * cost[j][1]) / sum; });
  const m = Math.ceil((lift + long) / STEP) + 2; let px = f32(m), py = f32(m);
  for (let i = 0, j = 0; i < m; i++) { const t = i * STEP; while (j < stops.length - 1 && t > stops[j].to) j++; const c = stops[j], o = stops[j - 1], q = o && t < c.from ? (t - o.to) / (c.from - o.to || 1) : 1, w = q < 1 ? 0 : c.r * 0.3; px[i] = (q < 1 ? mix(o.x, c.x, q) : c.x) + w * Math.cos(t * 11); py[i] = (q < 1 ? mix(o.y, c.y, q) : c.y) + w * Math.sin(t * 11); }
  for (let k = 0; k < 2; k++) [px, py] = [px, py].map((v) => v.map((_, i) => { let u = 0; for (let d = -7; d <= 7; d++) u += v[Math.max(0, Math.min(m - 1, i + d))]; return u / 15; }));
  const at = (v, t) => { const q = Math.max(0, Math.min(m - 1.001, t / STEP)), i = q | 0; return v[i] + (v[i + 1] - v[i]) * (q - i); };
  // The small servers drop out of it when it comes past.
  const when = []; for (const c of all) { if (c.to) { when[c.i] = [c.from, c.to - c.from]; continue; } let best = 1e9, t = 0; for (let i = Math.ceil(stops[0].to / STEP); i < m; i += 2) { const d = (px[i] - c.x) ** 2 + (py[i] - c.y) ** 2; if (d < best) { best = d; t = i * STEP; } } when[c.i] = [Math.min(t, lift + long - 0.06), 0.05]; }
  const turn = f32(n); for (let i = 0; i < n; i++) { const c = all[raw.who[i]].i === raw.who[i] ? all[raw.who[i]] : all.find((o) => o.i === raw.who[i]), [t, d] = when[c.i]; turn[i] = t + d * Math.min(1, ((raw.x[i] - c.x) ** 2 + (raw.y[i] - c.y) ** 2) / (c.r * c.r)); }
  // What is lowest leaves first. Dots that don't come from a twister make one first.
  let top = 1e9, foot = -1e9, x0 = 1e9, x1 = -1e9; for (let i = 0; i < n; i++) { top = Math.min(top, D.y[i]); foot = Math.max(foot, D.y[i]); x0 = Math.min(x0, D.x[i]); x1 = Math.max(x1, D.x[i]); }
  if (was) { top = was.top; foot = was.top + was.tall; } const tall = was ? was.tall : Math.min(D.hgt * 0.6, Math.max(60, foot - top)), R = was ? was.R : Math.min(D.w, D.hgt) * 0.28, low = was ? was.high : f32(n); if (!was) sorted(n, D.y.map((y) => -y)).forEach((i, q) => { low[i] = Math.sqrt((q + 0.5) / n); });
  const mt = begin(D, raw, pair(sorted(n, low), sorted(n, turn))), { T } = mt, go = take({ turn }, mt.slot).turn, ang = f32(n), k = f32(n), wide = (h) => 0.035 + 0.965 * h ** 1.7, tip = f32(n * 2);
  const BINS = 24, axis = f32(BINS + 1), count = f32(BINS + 1); for (let i = 0; i < n; i++) { const q = Math.round(low[i] * BINS); axis[q] += D.x[i]; count[q]++; } for (let q = 0; q <= BINS; q++) axis[q] = count[q] ? axis[q] / count[q] : q ? axis[q - 1] : (x0 + x1) / 2;
  for (let i = 0; i < n; i++) { ang[i] = was ? was.ang[i] : i * 2.4; k[i] = was ? was.rad[i] / (R * wide(low[i])) : 0.9 + 0.15 * noise[i & 4095]; tip[i * 2] = at(px, go[i]); tip[i * 2 + 1] = at(py, go[i]); }
  const pools = stops.map((c) => ({ x: c.x, y: c.y, r: c.r, at: c.from - 0.04 }));
  return { ...mt, dur: lift + long + fly + 0.05, words: 1.45, deep: true, wipe: wipes.pools(D, pools, 0.95, 0.95), frame(t) {
    const join = was ? 0.3 : 0.45, near = both(clamp(t / (lift + 0.08))), size = mix(1, 0.86, soft(clamp(t / 1.2))), high = Math.min(tall * mix(1, 0.6, near), mix(tall, Math.max(tall * 0.34, at(py, t) + D.offset - 34 - R * size * 0.25), near));
    for (let i = 0; i < n; i++) {
      if (t < go[i]) {
        const q = t / go[i], h = low[i] * (1 - q ** 1.7), late = t - 0.24 * h, b = h * BINS, j = b | 0, a = ang[i] + (t * 2.2 + t * t * 2.4) * (1.1 + 2.6 * (1 - h) ** 2), w = R * size * wide(h) * k[i], e = both(clamp((t - 0.1 * h) / (lift + 0.08))), s = Math.sin(a), cx = mix(axis[j] + (axis[Math.min(BINS, j + 1)] - axis[j]) * (b - j), at(px, late), e), x = cx + Math.cos(a) * w, y = mix(foot, at(py, t - 0.06 * h), near) - h * high + s * w * 0.25, g = soft(clamp(t / Math.min(join, go[i])));
        D.x[i] = mix(mt.x0[i], x, g); D.y[i] = mix(mt.y0[i], y, g); D.h[i] = mt.h0[i]; D.s[i] = mix(mt.s0[i], 1 + 0.5 * s, g); continue;
      }
      const q = clamp((t - go[i]) / fly), e = out3(q), f = 3.4 * (1 - e), dx = (T.x[i] - T.ox[i]) * e, dy = (T.y[i] - T.oy[i]) * e, c = Math.cos(f), s = Math.sin(f);
      D.x[i] = mix(tip[i * 2], T.ox[i], e) + dx * c + dy * s; D.y[i] = mix(tip[i * 2 + 1], T.oy[i], e) - dx * s + dy * c; D.h[i] = mix(mt.h0[i], T.hot[i], clamp(q * 4)); D.s[i] = 1 + 0.6 * (1 - q) * clamp(q * 8);
    }
  } };
}

/** Calendar: a line passes over the picture and the dots it has passed fall into their week. The biggest day lands hard. */
function drop(D, raw, { front = () => {} }) {
  const n = D.n, low = D.y.map((v) => -v), key = raw.col.map((c, i) => c + raw.lvl[i] / (raw.most + 1)), m = begin(D, raw, pair(strips(n, D.x, low, Math.min(n, raw.bars)), sorted(n, key))), { T, x0, y0 } = m, start = 0.1, long = 1.7, fall = 0.6, x1 = raw.left, wide = raw.slot * raw.bars, most = raw.most;
  const at = (t) => mix(-40, D.w + 40, clamp((t - start) / long)), land = f32(n); for (let i = 0; i < n; i++) { const x = x1 + T.col[i] * raw.slot; land[i] = start + (long * (x + 40)) / (D.w + 80) + (T.lvl[i] / most) * 0.3 + noise[i & 4095] * 0.07; }
  const hot = start + (long * (x1 + raw.hotCol * raw.slot + 40)) / (D.w + 80) + fall + 0.25;
  return { ...m, dur: Math.max(2.75, hot + 0.9), words: 1.05, flag: hot, wipe: wipes.scan(D, at, start + long), done: () => front(null), frame(t) {
    const j = t - hot, jolt = j > 0 ? 20 * Math.exp(-5 * j) * Math.abs(Math.sin(15 * j)) * clamp(1 - j / 0.9) : 0;
    for (let i = 0; i < n; i++) {
      const q = (t - land[i]) / fall, down = q < 0 ? 0 : q < 1 ? q * q : 1, b = clamp((q - 1) / 0.45), away = Math.abs(T.col[i] - raw.hotCol) * raw.slot;
      D.x[i] = mix(x0[i], T.x[i], out3(clamp(q))); D.y[i] = mix(y0[i], T.y[i], down) - Math.min(40, Math.abs(T.y[i] - y0[i]) * 0.09) * 4 * b * (1 - b) - (q > 1 ? jolt * Math.exp(-away / 260) * (0.3 + T.lvl[i] / most) : 0);
      D.h[i] = mix(m.h0[i], T.hot[i], clamp(q * 2)); D.s[i] = mix(m.s0[i], 1, clamp(q));
    }
    const x = at(t); x > x1 && x < x1 + wide ? front(x, raw.sky, (x - x1) / wide) : front(null);
  } };
}

/** Clock: the calendar bends until its two ends meet, then turns to put midnight at the top. */
function roll(D, raw) {
  const n = D.n; let lo = 1e9, hi = -1e9, floor = -1e9; for (let i = 0; i < n; i++) { lo = Math.min(lo, D.x[i]); hi = Math.max(hi, D.x[i]); floor = Math.max(floor, D.y[i]); }
  const up = D.y.map((v) => floor - v), wide = Math.max(60, hi - lo), m = begin(D, raw, pair(strips(n, D.x, up, Math.min(n, 120)), strips(n, raw.ang, raw.rad, Math.min(n, 120)))), { T, x0 } = m, { cx, cy, r0 } = raw;
  return { ...m, dur: 2.25, words: 1.35, wipe: wipes.hand(D, cx, cy, 0.35, 1.35), frame(t) {
    const p = clamp(t / 1.65), e = soft(p), bend = 0.02 + (TAU - 0.02) * e, long = mix(wide, TAU * r0, e), rho = long / bend, midX = mix((lo + hi) / 2, cx, e), oy = mix(floor, cy - r0, e) + rho, turn = Math.PI * soft(clamp((t - 0.95) / 1.25)), late = soft(clamp((t - 0.2) / 1.7));
    for (let i = 0; i < n; i++) { const u = mix((x0[i] - lo) / wide, T.ang[i] / TAU, late), v = mix(up[i], T.rad[i] - r0, late), a = (u - 0.5) * bend + turn, r = rho + v; D.x[i] = midX + r * Math.sin(a); D.y[i] = oy - r * Math.cos(a); D.h[i] = mix(m.h0[i], 0, clamp(t * 2)) + T.hot[i] * soft(clamp((t - 1.7) / 0.3)); D.s[i] = 1 + (T.hot[i] ? Math.max(0, 1 - Math.abs(t - 1.95) / 0.3) : 0); }
  } };
}

/** Actions: the clock spins and lets go at the top. The dots leave on the right and come back in on the left, each in its lane. */
function pour(D, raw) {
  const n = D.n, [mx, my] = middle(D), m = begin(D, raw, pair(strips(n, D.y, D.x), strips(n, raw.y, raw.x))), { T } = m, a = f32(n), r = f32(n), go = f32(n), spin = 1.15, k = TAU / spin ** 2;
  for (let i = 0; i < n; i++) { a[i] = Math.atan2(D.y[i] - my, D.x[i] - mx); r[i] = Math.hypot(D.x[i] - mx, D.y[i] - my); go[i] = Math.sqrt(wrap(-Math.PI / 2 - a[i]) / k); }
  return { ...m, dur: 2.5, words: 1.05, wipe: wipes.bands(D, raw.rows, 0.55, 0.95), frame(t) {
    for (let i = 0; i < n; i++) {
      const q = clamp((t - go[i]) / (2.4 - go[i]));
      if (q <= 0) { const an = a[i] + k * t * t; D.x[i] = mx + r[i] * Math.cos(an); D.y[i] = my + r[i] * Math.sin(an); continue; }
      const first = D.w + 30 - mx, path = first + T.x[i] + 30, e = out3(q) * 0.75 + q * 0.25, d = path * e; D.s[i] = 1; D.h[i] = d < first ? m.h0[i] * (1 - d / first) : T.hot[i];
      if (d < first) { D.x[i] = mx + d; D.y[i] = my - r[i] * (1 - 0.35 * soft(d / first)); } else { const x = d - first - 30, y = raw.deep(T.band[i], T.u[i], x); D.x[i] = x; D.y[i] = y + (my - r[i] - y) * 0.12 * (1 - clamp((d - first) / 260)) ** 2 * (1 - soft(clamp((q - 0.55) / 0.4))); }
    }
  } };
}

/** Extras: the lanes lose their floor, the lowest first. Everything falls, bounces and settles in waves. */
function fall(D, raw) {
  const n = D.n, low = D.y.map((v) => -v), rise = raw.y.map((v) => -v), m = begin(D, raw, pair(strips(n, D.x, low), strips(n, raw.x, rise))), { T, x0, y0 } = m, at = f32(n), long = f32(n), g = 3400; let floor = -1e9; for (const v of D.y) floor = Math.max(floor, v);
  for (let i = 0; i < n; i++) { at[i] = 0.05 + 0.5 * clamp((floor - y0[i]) / D.hgt) + noise[(i * 3) & 4095] * 0.12; long[i] = Math.min((2.58 - at[i]) / 2.4, Math.sqrt((2 * Math.max(30, T.y[i] - y0[i])) / g) + 0.12); }
  return { ...m, dur: 2.6, words: 0.6, wipe: wipes.pour(D, 0.1, 0.95), frame(t) {
    const swell = 30 * Math.exp(-2.1 * Math.max(0, t - 0.75)) * clamp((t - 0.6) * 3) * clamp((2.6 - t) * 2);
    for (let i = 0; i < n; i++) {
      const q = (t - at[i]) / long[i], down = q < 0 ? 0 : q < 1 ? q * q : 1, b = clamp((q - 1) / 0.9), b2 = clamp((q - 1.9) / 0.5), high = Math.abs(T.y[i] - y0[i]) * (0.1 + 0.1 * noise[i & 4095]), up = clamp((raw.bottom - T.y[i]) / raw.tall);
      D.x[i] = mix(x0[i] + 90 * out3(clamp(q)) * (1 - clamp(q)), T.x[i], soft(clamp(q))); D.y[i] = mix(y0[i], T.y[i], down) - high * 4 * b * (1 - b) - high * 0.8 * b2 * (1 - b2) + swell * up * Math.sin(T.x[i] * 0.011 - t * 9); D.h[i] = mix(m.h0[i], T.hot[i], clamp(q)); D.s[i] = 1;
    }
  } };
}

/** Features: everything closes to one bright line, which opens into a window. The calls that used an app pop up inside it. */
function unfold(D, raw) {
  const n = D.n, m = begin(D, raw, pair(strips(n, D.x, D.y), strips(n, raw.x, raw.y))), { T, x0, y0, s0 } = m, { cy, h } = raw, back = (q) => 1 + 2.4 * (q - 1) ** 3 + 1.4 * (q - 1) ** 2;
  return { ...m, dur: 2.3, words: 1.0, wipe: wipes.shutter(D, raw.cx, cy, 0.42, 0.85), frame(t) {
    for (let i = 0; i < n; i++) {
      const r = noise[i & 4095], a = both(clamp((t - r * 0.12) / 0.55)), hot = T.hot[i], q = hot ? clamp((t - 1.25 - 0.4 * noise[(i * 5) & 4095]) / 0.6) : clamp((t - 0.72 - 0.25 * (Math.abs(T.y[i] - cy) / h)) / 0.8), o = q > 0 ? back(q) : 0;
      D.x[i] = mix(x0[i], T.x[i], a); D.y[i] = mix(mix(y0[i], cy + (r - 0.5) * 7, a), T.y[i], o); D.s[i] = hot ? mix(mix(s0[i], 1, a), T.s[i], o) : mix(s0[i], 1, a); D.h[i] = mix(m.h0[i] * (1 - a), hot, q);
    }
  } };
}

/** Contributor: the dots run into the ground, and a tree grows out of it. Its branches uncurl as they get longer. */
function sprout(D, raw) {
  const n = D.n, away = f32(n), reach = f32(n); for (let i = 0; i < n; i++) { away[i] = Math.hypot(D.x[i] - raw.cx, D.y[i] - raw.foot); reach[i] = raw.arm[i] < 0 ? (raw.foot - raw.y[i]) / 1e4 : 1 + raw.pos[i]; }
  const near = sorted(n, away), m = begin(D, raw, pair(near, sorted(n, reach))), { T, x0, y0 } = m, go = f32(n), DUR = 3; near.forEach((d, i) => (go[d] = 0.95 * (i / n) + 0.12 * noise[d & 4095])); raw.grow(0);
  return { ...m, dur: DUR, words: 0.8, wipe: wipes.iris(D, raw.cx, raw.foot, 0.15, 1.15), done: () => raw.grow(1), frame(t) {
    raw.grow(t >= DUR ? 1 : out3(clamp((t - 0.35) / (DUR - 0.4)))); for (let i = 0; i < n; i++) { const q = clamp((t - go[i]) / 0.8), e = both(q), a = Math.sin(q * Math.PI) * 80 * (noise[(i * 3) & 4095] - 0.5); D.x[i] = mix(x0[i], T.x[i], e) + a; D.y[i] = mix(y0[i], T.y[i], e) - Math.abs(a) * 0.5; D.h[i] = mix(m.h0[i] * (1 - q), T.hot[i], soft(clamp((t - go[i] - 0.5) / 0.6))); D.s[i] = mix(m.s0[i], 1, q); }
  } };
}

/** Card: a whirl lifts the pile and winds it onto the card. */
function lift(D, raw, { card, show = () => {} }) {
  const n = D.n, { cx, cy } = raw, away = f32(n); for (let i = 0; i < n; i++) away[i] = Math.abs(D.x[i] - cx) - D.y[i] * 0.3;
  const m = begin(D, raw, pair(sorted(n, away), sorted(n, raw.key))), { T, x0, y0 } = m, place = f32(n); sorted(n, away).forEach((d, i) => (place[d] = i / n));
  const R = card ? Math.hypot(card.w, card.h) : 0, size = (t) => R * out3(clamp((t - 0.55) / 1.1)), on = (x, y, t) => card && x > card.x && x < card.x + card.w && y > card.y && y < card.y + card.h && (x - cx) ** 2 + (y - cy) ** 2 < size(t) ** 2;
  return { ...m, dur: 2.6, words: 0.75, wipe: wipes.close(D, cx, cy, 0, 1.2), side: (x, y, t) => on(x, y - D.offset, t), done: () => show(null), frame(t) {
    for (let i = 0; i < n; i++) {
      const q = clamp((t - place[i] * 1.15) / 1.35), e = both(q), side = x0[i] - cx, a = q * TAU * 1.75 + (side < 0 ? Math.PI : 0), wide = mix(Math.abs(side), 26 + 60 * noise[i & 4095], out3(clamp(q * 1.6))), fx = cx + wide * Math.cos(a), fy = mix(y0[i], cy, e) + wide * 0.22 * Math.sin(a), last = soft(clamp((q - 0.62) / 0.38));
      D.x[i] = q <= 0 ? x0[i] : mix(fx, T.x[i], last); D.y[i] = q <= 0 ? y0[i] : mix(fy, T.y[i], last); D.h[i] = mix(m.h0[i], T.hot[i], last); D.s[i] = (1 + 0.7 * Math.sin(a) * (1 - last) * clamp(q * 4)) * (T.s ? mix(1, T.s[i], last) : 1);
    }
    show(t < 1.65 ? size(t) : null);
  } };
}

/** Two people: the dots of each come in from a side of their own. The two clouds circle each other, closer and closer, and write the number together. */
export function meet(D, raw, { first }) {
  const n = D.n, m = begin(D, raw, Uint32Array.from({ length: n }, (_, i) => i)), { T, x0, y0 } = m, order = sorted(n, raw.x), at = f32(n), a = f32(n), r = f32(n), fly = 0.95, start = 1.15, long = 0.55; let cx = 0, cy = 0, ours = 0;
  for (let i = 0; i < n; i++) { cx += T.x[i] / n; cy += T.y[i] / n; ours += T.hot[i]; } order.forEach((d, i) => (at[d] = start + (long * i) / n + 0.12 * noise[d & 4095]));
  const size = Math.min(D.w, D.hgt) * 0.3; for (let i = 0; i < n; i++) { a[i] = i * 2.39996; r[i] = size * Math.sqrt(noise[(i * 3) & 4095] * Math.max(0.03, (T.hot[i] ? ours : n - ours) / n)); }
  return { ...m, dur: start + long + 0.12 + fly, words: 0.9, wipe: wipes.iris(D, cx, cy, 0, 0.9), frame(t) {
    const near = out3(clamp(t / 1.5)), away = mix(D.w * 0.62 + size, size * 0.62, near), turn = 4.4 * clamp(t / 2) ** 1.5, join = first ? 1 : soft(clamp(t / 0.45));
    for (let i = 0; i < n; i++) {
      const side = T.hot[i] ? Math.PI : 0, b = a[i] + t * 2.6, x = cx + Math.cos(side + turn) * away + Math.cos(b) * r[i], y = cy + Math.sin(side + turn) * away * 0.55 + Math.sin(b) * r[i], q = clamp((t - at[i]) / fly), e = both(q);
      D.x[i] = mix(mix(x0[i], x, join), T.x[i], e); D.y[i] = mix(mix(y0[i], y, join), T.y[i], e); D.h[i] = mix(m.h0[i], T.hot[i], first ? 1 : join); D.s[i] = (T.s ? mix(1, T.s[i], e) : 1) * (1 + 0.5 * Math.sin(Math.PI * q));
    }
  } };
}

export const MOVES = { cover: write, total: fill, apps: sink, servers: walk, year: drop, clock: roll, river: pour, features: unfold, extras: fall, maker: sprout, card: lift };
