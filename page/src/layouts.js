// Where each dot goes. A layout gets the free rectangle of its chapter and returns one spot per dot.
const GOLDEN = Math.PI * (3 - Math.sqrt(5)), TAU = Math.PI * 2;

function random(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffled(n, seed) { const a = Uint32Array.from({ length: n }, (_, i) => i), r = random(seed); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const blank = (n) => ({ x: new Float32Array(n), y: new Float32Array(n), hot: new Float32Array(n), r: 1 });

/** Splits n dots over the counts so they add up exactly. Any count above zero keeps at least one dot when it can. */
export function share(n, counts) {
  const total = counts.reduce((a, b) => a + b, 0); if (!total) return counts.map(() => 0);
  const raw = counts.map((c) => (c * n) / total), out = raw.map(Math.floor);
  let left = n - out.reduce((a, b) => a + b, 0);
  for (const i of raw.map((v, i) => [v - Math.floor(v) + (out[i] === 0 && counts[i] ? 1 : 0), i]).sort((a, b) => b[0] - a[0]).map((v) => v[1])) { if (left-- <= 0) break; out[i]++; }
  return out;
}

/** Dots on a grid inside the letters of one or more lines. */
export function word(n, box, lines, font) {
  const out = blank(n), S = 1000, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
  g.font = font(200); const ms = lines.map((t) => g.measureText(t)), lead = 160;
  const left = Math.max(...ms.map((m) => m.actualBoundingBoxLeft)), wide = left + Math.max(...ms.map((m) => m.actualBoundingBoxRight)), up = ms[0].actualBoundingBoxAscent, tall = up + ms.at(-1).actualBoundingBoxDescent + lead * (lines.length - 1);
  const k = Math.min(S / wide, S / tall); c.width = Math.ceil(wide * k); c.height = Math.ceil(tall * k);
  g.font = font(200 * k); lines.forEach((t, i) => g.fillText(t, left * k, (up + lead * i) * k));
  const px = g.getImageData(0, 0, c.width, c.height).data, scale = Math.min(box.w / c.width, box.h / c.height);
  const grid = (s) => { const pts = []; let row = 0; for (let y = s / 2; y < c.height; y += s * 0.866, row++) for (let x = s / 2 + (row % 2 ? s / 2 : 0); x < c.width; x += s) if (px[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3] > 128) pts.push(x, y); return pts; };
  // The finest grid the dots can fill completely. The few left over double up, so there are no holes.
  let lo = 0.5, hi = 200; for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (grid(mid).length / 2 > n) lo = mid; else hi = mid; }
  const pts = grid(hi), have = pts.length / 2, order = shuffled(have, 7), x0 = box.x + (box.w - c.width * scale) / 2, y0 = box.y + (box.h - c.height * scale) / 2;
  for (let i = 0; i < n; i++) { const j = order[i % have]; out.x[i] = x0 + pts[j * 2] * scale; out.y[i] = y0 + pts[j * 2 + 1] * scale; }
  out.r = Math.max(0.45, hi * scale * 0.42);
  // The order to write it in: line by line, left to right.
  const cut = lines.length > 1 ? y0 + (lead - 20) * k * scale : 1e9; out.key = out.x.map((x, i) => x + (out.y[i] > cut ? 1e5 : 0)); out.top = (y) => (y > cut ? cut + 26 : y0);
  return out;
}

/** One disc, first call in the middle. The hot dots are spread through it. */
export function disc(n, box, hot = 0) {
  const out = blank(n), R = Math.min(box.w, box.h) / 2, cx = box.x + box.w / 2, cy = box.y + box.h / 2, r = Math.min(28, (R / Math.sqrt(n)) * 0.68), spread = Math.min(R - r, 60 * Math.sqrt(n)), order = shuffled(n, 3);
  for (let i = 0; i < n; i++) { const d = spread * Math.sqrt((i + 0.5) / n), a = i * GOLDEN; out.x[order[i]] = cx + d * Math.cos(a); out.y[order[i]] = cy + d * Math.sin(a); }
  const red = shuffled(n, 11); for (let i = 0; i < Math.min(n, hot); i++) out.hot[red[i]] = 1;
  out.key = new Float32Array(n); for (let i = 0; i < n; i++) out.key[order[i]] = i;
  return { ...out, r, cx, cy, R: spread };
}

/** Slowly turns a layout around its middle. */
export function turning(p, speed) {
  let spun = 0;
  return { ...p, spun: () => spun, step(dt, T) { const a = speed * dt, c = Math.cos(a), s = Math.sin(a); spun += a; for (let i = 0; i < T.x.length; i++) { const x = T.x[i] - p.cx, y = T.y[i] - p.cy; T.x[i] = p.cx + x * c - y * s; T.y[i] = p.cy + x * s + y * c; } } };
}

/** A twister with a band for each count, the biggest on top. It is made of level rows, and the narrower a row is, the faster it turns. */
export function twister(n, box, counts) {
  const out = blank(n), dots = share(n, counts), k = counts.length, tilt = 0.25, R = Math.min(box.w * 0.46, box.h * 0.5), top = box.y + R * tilt, tall = box.h - R * tilt * 1.15, gap = Math.min(0.014, 0.1 / k), least = Math.min(0.024, 0.3 / k), wide = (u) => R * (0.035 + 0.965 * (1 - u) ** 1.7);
  // A band is as high as its share of the surface needs, but never too thin to see.
  const M = 400, sum = [0]; for (let i = 0; i < M; i++) sum.push(sum[i] + wide((i + 0.5) / M)); const level = (f) => { let i = 0; while (i < M && sum[i + 1] < f * sum[M]) i++; return Math.min(1, (i + (f * sum[M] - sum[i]) / (sum[i + 1] - sum[i] || 1)) / M); };
  const total = counts.reduce((a, b) => a + b, 0) || 1; let f = 0; const raw = counts.map((c) => { const a = level(f / total); f += c; return level(f / total) - a; }), thin = raw.map((h) => h < least), room = 1 - gap * (k - 1) - least * thin.filter(Boolean).length, thick = raw.reduce((a, h, i) => a + (thin[i] ? 0 : h), 0) || 1;
  const p = Math.sqrt((Math.PI * 2 * tall * R * (sum[M] / M / R)) / Math.max(1, n)), rows = [], bands = []; let u = 0;
  raw.forEach((h, g) => {
    const high = thin[g] ? least : (h * room) / thick, many = Math.max(1, Math.min(dots[g] || 1, Math.round((high * tall) / (p * 0.86)))), at = Array.from({ length: many }, (_, i) => u + (high * (i + 0.5)) / many);
    share(dots[g], at.map(wide)).forEach((c, i) => c && rows.push({ g, u: at[i], c, y: top + at[i] * tall, w: wide(at[i]), v: 0.42 * (R / wide(at[i])) ** 0.62 })); bands.push({ from: u, to: u + high }); u += high + gap;
  });
  const rad = new Float32Array(n), ang = new Float32Array(n), row = new Float32Array(n), grp = new Float32Array(n), high = new Float32Array(n), s = new Float32Array(n), rand = random(43); let j = 0;
  // A few dots in each row fly a little wide of it.
  rows.forEach((r, q) => { for (let i = 0; i < r.c; i++, j++) { const stray = rand() < 0.07 ? 1 + 0.45 * rand() ** 2 : 1 - 0.05 * rand(); rad[j] = r.w * stray; ang[j] = (((i + (q * 0.618) % 1) / r.c) * TAU) % TAU; row[j] = q; grp[j] = r.g; high[j] = 1 - r.u; out.hot[j] = r.g === 0 ? 1 : 0; } });
  const mid = box.x + box.w / 2, put = (T, lean = () => 0, grow = 1) => { const xs = rows.map((r) => mid + lean(r.u)); for (let i = 0; i < n; i++) { const q = T.row[i], a = Math.sin(T.ang[i]), w = T.rad[i] * grow; T.x[i] = xs[q] + Math.cos(T.ang[i]) * w; T.y[i] = rows[q].y + a * w * tilt; T.s[i] = 1 + 0.5 * a; } };
  Object.assign(out, { rad, ang, row, grp, high, s }); put(out); out.r = Math.max(0.5, Math.min(8, p * 0.36));
  return { ...out, deep: true, rows, bands, put, wide, R, tilt, top, tall, mid, cx: mid, cy: top };
}

/** One cluster per count, packed together. Returns the circles too, so they can be labelled. */
export function clusters(n, box, counts) {
  const out = blank(n), dots = share(n, counts), gap = 0.06, wideness = Math.max(0.6, Math.min(1.8, box.w / box.h));
  const cs = []; const biggest = Math.sqrt(counts[0] || 1);
  counts.forEach((c, i) => {
    const r = Math.max(Math.sqrt(c), biggest * 0.045) + biggest * gap;
    if (!cs.length) return cs.push({ x: 0, y: 0, r, i });
    let best = null; const fits = (x, y) => cs.every((o) => (o.x - x) ** 2 + (o.y - y) ** 2 >= (o.r + r) ** 2 - 1e-6);
    const consider = (x, y) => { const d = (x / wideness) ** 2 + (y * wideness) ** 2 * 0.6 + (x * x + y * y) * 0.4; if ((!best || d < best.d) && fits(x, y)) best = { x, y, d }; };
    for (const a of cs) {
      for (let q = 0; q < 24; q++) consider(a.x + (a.r + r) * Math.cos(q * 0.2618), a.y + (a.r + r) * Math.sin(q * 0.2618));
      for (const b of cs) { if (a === b) continue; const A = a.r + r, B = b.r + r, dx = b.x - a.x, dy = b.y - a.y, D = Math.hypot(dx, dy); if (D > A + B) continue; const t = (A * A - B * B + D * D) / (2 * D), hh = A * A - t * t; if (hh < 0) continue; const s = Math.sqrt(hh); consider(a.x + (dx * t - dy * s) / D, a.y + (dy * t + dx * s) / D); }
    }
    cs.push({ x: best.x, y: best.y, r, i });
  });
  const x0 = Math.min(...cs.map((c) => c.x - c.r)), x1 = Math.max(...cs.map((c) => c.x + c.r)), y0 = Math.min(...cs.map((c) => c.y - c.r)), y1 = Math.max(...cs.map((c) => c.y + c.r));
  const k = Math.min(box.w / (x1 - x0), box.h / (y1 - y0)), ox = box.x + (box.w - (x1 - x0) * k) / 2, oy = box.y + (box.h - (y1 - y0) * k) / 2, order = shuffled(n, 5);
  let j = 0; const who = new Float32Array(n), midX = new Float32Array(n), midY = new Float32Array(n);
  out.r = Math.min(24, ((cs[0].r - biggest * gap) * k / Math.sqrt(dots[0] || 1)) * 0.74);
  const circles = cs.map((c) => {
    const X = ox + (c.x - x0) * k, Y = oy + (c.y - y0) * k, R = Math.max(1, (c.r - biggest * gap) * k), m = dots[c.i];
    for (let q = 0; q < m; q++) { const d = m === 1 ? 0 : (R - out.r) * Math.sqrt((q + 0.5) / m), a = q * GOLDEN, id = order[j++]; out.x[id] = X + d * Math.cos(a); out.y[id] = Y + d * Math.sin(a); out.hot[id] = c.i === 0 ? 1 : 0; who[id] = c.i; midX[id] = X; midY[id] = Y; }
    return { x: X, y: Y, r: R, i: c.i };
  });
  return { ...out, circles, who, grp: who, ox: midX, oy: midY };
}

/** Columns of dots standing on a base line. The hot ones go from one to another, and the last of them is where it lands hardest. */
export function columns(n, box, counts, first, hot = first) {
  const out = blank(n), dots = share(n, counts), most = Math.max(...dots, 1), slot = box.w / counts.length, inner = slot * 0.82;
  let p = Math.min(slot * 0.82, 26); const wide = Math.ceil(Math.sqrt(most / 3)), across = () => Math.max(1, Math.min(wide, Math.floor(inner / p + 1e-6))); while (p > 0.3 && Math.ceil(most / across()) * p > box.h) p *= 0.985;
  const cols = across(), order = shuffled(n, 9), col = new Float32Array(n), lvl = new Float32Array(n); let j = 0;
  dots.forEach((m, c) => { for (let q = 0; q < m; q++) { const id = order[j++]; out.x[id] = box.x + slot * c + (slot - (cols - 1) * p) / 2 + (q % cols) * p; out.y[id] = box.y + box.h - p / 2 - Math.floor(q / cols) * p; out.hot[id] = c >= first && c <= hot ? 1 : 0; col[id] = c; lvl[id] = q; } });
  out.r = Math.max(0.4, p * 0.36); return { ...out, col, grp: col, lvl, most, tops: dots.map((m) => box.y + box.h - Math.ceil(m / cols) * p), bars: counts.length, left: box.x, sky: box.y - 4, hotCol: hot, slot, peak: hot >= 0 ? box.y + box.h - Math.ceil(Math.max(...dots.slice(first, hot + 1)) / cols) * p : 0 };
}

/** Counts around a circle, midnight at the top. The hot hours go from one to another. */
export function clock(n, box, counts, first, hot = first) {
  const out = blank(n), dots = share(n, counts), R = Math.min(box.w, box.h) / 2, r0 = R * 0.44, cx = box.x + box.w / 2, cy = box.y + box.h / 2, wedge = (Math.PI * 2) / counts.length, open = wedge * 0.84;
  const place = (p, put) => { let far = r0; dots.forEach((m, h) => { let q = 0, r = r0; while (q < m) { const row = Math.min(m - q, Math.max(1, Math.floor((r * open) / p))), full = Math.max(1, Math.floor((r * open) / p)); for (let s = 0; s < row; s++) put?.(h, r, (h - 0.5) * wedge - Math.PI / 2 + wedge / 2 - open / 2 + (open * (s + 0.5)) / full); q += row; r += p; } if (r > far) far = r; }); return far; };
  let p = Math.min(30, R * 0.2, 1.7 * (R / Math.sqrt(n))); while (p > 0.3 && place(p) > R) p *= 0.985;
  const order = shuffled(n, 13), ang = new Float32Array(n), rad = new Float32Array(n), grp = new Float32Array(n); let j = 0;
  place(p, (h, r, a) => { const id = order[j++]; grp[id] = h; out.x[id] = cx + r * Math.cos(a); out.y[id] = cy + r * Math.sin(a); out.hot[id] = h >= first && h <= hot ? 1 : 0; ang[id] = (a + Math.PI / 2 + TAU) % TAU; rad[id] = r; });
  out.r = Math.max(0.4, p * 0.36); return { ...out, ang, rad, grp, cx, cy, R, r0 };
}

/**
 * A river that runs from the first month to the last. Each band is a server, as wide as its part of the calls at that point, and the
 * river is wider when there were more calls. The dots of a band run through it, slower where there were many calls, so that each stretch
 * always holds as many dots as it had calls. The band that led at a point is the hot one.
 */
export function river(n, box, { rows, rest, lead }) {
  const G = 256, Q = 512, out = blank(n), bands = [...rows, { n: rest }].filter((b) => b.n.some(Boolean)), S = bands.length, K = lead.length, slot = box.w / K, own = share(n, bands.map((b) => b.n.reduce((x, y) => x + y, 0))), rand = random(23), ids = shuffled(n, 19);
  const middle = (b) => b.n.reduce((x, v, i) => x + v * i, 0) / b.n.reduce((x, v) => x + v, 0), order = bands.map((_, i) => i).sort((p, q) => (p >= rows.length ? 1 : q >= rows.length ? -1 : middle(bands[p]) - middle(bands[q])));
  const at = (v, g) => { const x = (g / (G - 1)) * K - 0.5, i = Math.max(0, Math.min(K - 1, Math.floor(x))), j = Math.min(K - 1, i + 1), f = Math.max(0, Math.min(1, x - i)), e = f * f * (3 - 2 * f); return v[i] + (v[j] - v[i]) * e; };
  const all = Array.from({ length: K }, (_, i) => bands.reduce((x, b) => x + b.n[i], 0)), most = Math.max(...all), gap = Math.min(5, box.h * 0.012), tall = box.h - gap * (S - 1), cy = box.y + box.h / 2;
  // Where each band lies at each of G places, and how far along each of Q equal parts of its calls is.
  const top = bands.map(() => new Float32Array(G)), wide = bands.map(() => new Float32Array(G)), along = bands.map(() => new Float32Array(Q + 1)); let area = 0;
  for (let g = 0; g < G; g++) { const sum = at(all, g), h = Math.max(0.05, Math.sqrt(sum / most)) * tall; let y = cy - (h + gap * (S - 1)) / 2; for (const s of order) { const w = Math.max(1.5, (h * at(bands[s].n, g)) / Math.max(sum, 1e-6)); top[s][g] = y; wide[s][g] = w; y += w + gap; area += (w * box.w) / G; } }
  bands.forEach((b, s) => { const d = Float64Array.from({ length: G }, (_, g) => at(b.n, g)), floor = Math.max(...d) * 0.004; let sum = 0; const c = d.map((v) => (sum += v + floor)); let g = 0; for (let q = 0; q <= Q; q++) { const to = (sum * q) / Q; while (g < G - 1 && c[g] < to) g++; const was = g ? c[g - 1] : 0; along[s][q] = (g + Math.min(1, (to - was) / (c[g] - was))) / G; } });
  const band = new Float32Array(n), q = new Float32Array(n), u = new Float32Array(n); let j = 0; own.forEach((m, s) => { for (let i = 0; i < m; i++) { const id = ids[j++]; band[id] = s; q[id] = (i + 0.2 + rand() * 0.6) / m; u[id] = (i * 0.6180339887 + rand() * 0.04) % 1; } });
  out.r = Math.min(13, Math.sqrt(area / Math.max(1, n)) * 0.4); const left = box.x, inset = Math.min(out.r, 3);
  const deep = (s, v, x) => { const g = Math.max(0, Math.min(G - 1.001, ((x - left) / box.w) * G - 0.5)), k = Math.floor(g), f = g - k, w = wide[s][k] + (wide[s][k + 1] - wide[s][k]) * f, t = top[s][k] + (top[s][k + 1] - top[s][k]) * f, e = Math.min(inset, w / 2); return t + e + (w - 2 * e) * v; };
  /** Puts a dot where it belongs at this point of its run. */
  const put = (T, i) => { const s = band[i], p = T.q[i] * Q, k = Math.min(Q - 1, p | 0), x = left + (along[s][k] + (along[s][k + 1] - along[s][k]) * (p - k)) * box.w; T.x[i] = x; T.y[i] = deep(s, T.u[i], x); T.hot[i] = lead[Math.max(0, Math.min(K - 1, ((x - left) / slot) | 0))] === s ? 1 : 0; };
  Object.assign(out, { q, u, band, grp: band }); for (let i = 0; i < n; i++) put(out, i);
  const bandAt = (x, y) => bands.findIndex((_, s) => y >= deep(s, 0, x) - 4 - gap / 2 && y <= deep(s, 1, x) + 4 + gap / 2);
  return { ...out, bands, put, deep, bandAt, left, wide: box.w, slot, steps: K, rows: Array.from({ length: 6 }, (_, i) => ({ y: box.y + (box.h * i) / 6, h: box.h / 6 })) };
}

/** A pile along the bottom with an uneven top. */
export function pile(n, box, hot = 0) {
  const out = blank(n), order = shuffled(n, 23), hill = (u) => 0.55 + 0.25 * Math.sin(u * 5.1 + 0.6) + 0.2 * Math.sin(u * 11.7 + 2);
  const fill = (p, put) => { let c = 0; for (let x = p / 2; x < box.w; x += p) { const tall = Math.floor((box.h * hill(x / box.w)) / p); for (let r = 0; r < tall; r++, c++) put?.(x, r); } return c; };
  let p = Math.min(30, 1.05 * Math.sqrt((box.w * box.h) / n)); while (p > 0.4 && fill(p) < n) p *= 0.998;
  const spots = []; fill(p, (x, r) => spots.push([x, r])); spots.sort((a, b) => a[1] - b[1]);
  for (let i = 0; i < n; i++) { const [x, r] = spots[i % spots.length]; out.x[order[i]] = box.x + x; out.y[order[i]] = box.y + box.h - p / 2 - r * p; if (i >= n - hot) out.hot[order[i]] = 1; }
  out.r = Math.max(0.4, p * 0.4); return { ...out, bottom: box.y + box.h, tall: box.h, left: box.x, wide: box.w, pitch: p };
}

/** An app's window. Its frame is made of the ordinary calls, and the hot ones are the big dots inside. With none, the dots fill the window. */
export function pane(n, box, hot = 0) {
  const out = blank(n), w = Math.min(box.w, box.h * 1.3), h = w / 1.3, x0 = box.x + (box.w - w) / 2, y0 = box.y + (box.h - h) / 2, bar = h * 0.17, edge = w * 0.05, round = w * 0.05, m = n - hot, s = new Float32Array(n).fill(1), grp = new Float32Array(n), nth = new Float32Array(n);
  const inner = { x: x0 + edge, y: y0 + bar, w: w - edge * 2, h: h - bar - edge }, buttons = [0, 1, 2].map((i) => [x0 + edge + bar * (0.24 + i * 0.46), y0 + bar / 2]), hole = (bar * 0.15) ** 2;
  const solid = (x, y) => {
    const dx = Math.max(x0 + round - x, x - x0 - w + round, 0), dy = Math.max(y0 + round - y, y - y0 - h + round, 0); if (dx * dx + dy * dy > round * round) return false;
    if (y < y0 + bar) return buttons.every(([a, b]) => (x - a) ** 2 + (y - b) ** 2 > hole);
    return hot ? x < inner.x || x > inner.x + inner.w || y > inner.y + inner.h : y > y0 + bar + h * 0.025;
  };
  const grid = (p) => { const pts = []; let row = 0; for (let y = y0 + p / 2; y < y0 + h; y += p * 0.866, row++) for (let x = x0 + p / 2 + (row % 2 ? p / 2 : 0); x < x0 + w; x += p) if (solid(x, y)) pts.push(x, y); return pts; };
  const area = hot ? w * h - inner.w * inner.h : w * h, guess = Math.sqrt(area / Math.max(1, m) / 0.866); let lo = guess * 0.6, hi = guess * 1.25, pts = [];
  if (m) { for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2, g = grid(mid); if (g.length / 2 > m) lo = mid; else { hi = mid; pts = g; } } if (!pts.length) pts = [x0 + w / 2, y0 + bar / 2]; }
  const order = shuffled(n, 29), have = pts.length / 2, mix = shuffled(have, 31); out.r = Math.max(0.45, Math.min(14, (m ? hi : 20) * 0.42));
  for (let i = 0; i < m; i++) { const id = order[i], j = mix[i % have]; out.x[id] = pts[j * 2]; out.y[id] = pts[j * 2 + 1]; }
  let cell = 0, big = 1;
  if (hot) {
    // Near the best number of columns, the one that leaves the fewest gaps in the last row.
    const best = Math.max(1, Math.min(hot, Math.round(Math.sqrt((hot * inner.w) / inner.h)))), cols = [0, 1, -1, 2, -2].map((d) => best + d).filter((c) => c > 0 && c <= hot).map((c) => [(Math.ceil(hot / c) * c - hot) / c + Math.abs(c - best) * 0.12, c]).sort((a, b) => a[0] - b[0])[0][1], rows = Math.ceil(hot / cols), q = Math.min(inner.w / (cols + 0.6), inner.h / (rows + 0.6), 76), size = Math.min(q * 0.4, 28) / out.r; cell = { q }; big = size;
    for (let i = 0; i < hot; i++) { const id = order[m + i], r = Math.floor(i / cols), long = Math.min(cols, hot - r * cols); out.x[id] = inner.x + inner.w / 2 + ((i % cols) - (long - 1) / 2) * q; out.y[id] = inner.y + inner.h / 2 + (r - (rows - 1) / 2) * q; out.hot[id] = 1; s[id] = size; grp[id] = 1; nth[id] = i + 1; }
  }
  return { ...out, s, nth, size: big, inner, cell, cx: x0 + w / 2, cy: y0 + h / 2, w, h, x0, y0, ...(hot && { grp }) };
}

// The MCP logo: three lines with round ends, on a square of 180. Two of them share a stretch in the official drawing, so here the second starts where it leaves the first.
const LOGO = { thick: 11.0667, x: 18.07, y: 10.64, w: 143.08, h: 159.15, lines: [
  [[23.5996, 85.2532], [86.2021, 22.6507], [94.8457, 14.0071, 108.86, 14.0071, 117.503, 22.6507], [126.147, 31.2942, 126.147, 45.3083, 117.503, 53.9519], [70.2254, 101.23]],
  [[117.504, 53.952], [126.148, 45.3083, 140.163, 45.3083, 148.806, 53.952], [149.132, 54.278], [157.776, 62.9216, 157.776, 76.9357, 149.132, 85.5792], [92.5139, 142.198], [89.6327, 145.079, 89.6327, 149.75, 92.5139, 152.631], [104.14, 164.257]],
  [[101.853, 38.3013], [55.553, 84.6011], [46.9094, 93.2447, 46.9094, 107.258, 55.553, 115.902], [64.1966, 124.546, 78.2106, 124.546, 86.8543, 115.902], [133.154, 69.6025]],
] };
/** A line as points a short step apart, and the place at a distance along it and to its side. Past its ends it goes straight on. */
function track([[x0, y0], ...parts]) {
  const pts = [[x0, y0]]; for (const c of parts) { const [a, b] = pts.at(-1), end = c.slice(-2), m = Math.ceil(Math.hypot(end[0] - a, end[1] - b) / 0.8); for (let i = 1; i <= m; i++) { const t = i / m, q = 1 - t; pts.push(c.length === 2 ? [a + (c[0] - a) * t, b + (c[1] - b) * t] : [0, 1].map((k) => q ** 3 * [a, b][k] + 3 * q * q * t * c[k] + 3 * q * t * t * c[k + 2] + t ** 3 * c[k + 4])); } }
  const far = [0]; for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const at = (d, side, from = 0) => { let i = from; while (i < pts.length - 2 && far[i + 1] < d) i++; const [a, b] = pts[i], [c, e] = pts[i + 1], l = far[i + 1] - far[i], ux = (c - a) / l, uy = (e - b) / l, q = d - far[i]; return [a + ux * q - uy * side, b + uy * q + ux * side, i]; };
  return { pts, long: far.at(-1), at };
}

/**
 * How to get into the logo and along it: tube is where the drawing sits on the page. There are two ways in. The first line forks,
 * and what goes to the second one runs through the first. place() finds where on a way a spot is, and at() gives the spot
 * at a distance from the way's mouth. Before the mouth a way goes straight on, so that dots come in along the line.
 */
export function ways({ k, ox, oy }) {
  const [one, two, three] = LOGO.lines.map(track), [fx, fy] = two.pts[0], fork = one.pts.reduce((best, [x, y], i) => { const d = Math.hypot(x - fx, y - fy); return d < best.d ? { d, i } : best; }, { d: 1e9, i: 0 }).i;
  const list = [one.pts, [...one.pts.slice(0, fork), ...two.pts], three.pts].map((pts, l) => { const far = new Float32Array(pts.length); for (let i = 1; i < pts.length; i++) far[i] = far[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) * k; return { pts: pts.map(([x, y]) => [ox + x * k, oy + y * k]), far, long: far[pts.length - 1], mouth: l === 2 ? 1 : 0, own: l === 1 ? fork : 0 }; });
  // Places along a way in even steps, so that a frame only has to look between two of them.
  const STEP = 2; for (const w of list) { const m = Math.ceil(w.long / STEP) + 2; w.xs = new Float32Array(m); w.ys = new Float32Array(m); w.ux = new Float32Array(m); w.uy = new Float32Array(m); let i = 0; for (let j = 0; j < m; j++) { const d = j * STEP; while (i < w.pts.length - 2 && w.far[i + 1] < d) i++; const [a, b] = w.pts[i], [c, e] = w.pts[i + 1], l = w.far[i + 1] - w.far[i] || 1, ux = (c - a) / l, uy = (e - b) / l; w.xs[j] = a + ux * (d - w.far[i]); w.ys[j] = b + uy * (d - w.far[i]); w.ux[j] = ux; w.uy[j] = uy; } }
  return {
    list, half: (LOGO.thick / 2) * k,
    place(x, y) { let best = 1e18, l = 0, at = 0; list.forEach((w, j) => { for (let i = w.own; i < w.pts.length; i++) { const d = (w.pts[i][0] - x) ** 2 + (w.pts[i][1] - y) ** 2; if (d < best) { best = d; l = j; at = i; } } }); return { l, d: list[l].far[at] }; },
    at(l, d, side, out) { const w = list[l], q = Math.max(0, d / STEP), i = Math.min(w.xs.length - 2, q | 0), f = Math.min(1, q - i), ux = w.ux[i], uy = w.uy[i], back = d < 0 ? d : 0; out[0] = w.xs[i] + (w.xs[i + 1] - w.xs[i]) * f + ux * back - uy * side; out[1] = w.ys[i] + (w.ys[i + 1] - w.ys[i]) * f + uy * back + ux * side; },
  };
}

/** The MCP logo, with the dots running along its lines. most is how many lanes a line may have. Without a limit each dot has a place of its own, and with one a bead can be a few of them. */
export function logo(n, box, hot = 0) {
  if (n < 40) return disc(n, box, hot);
  const k = Math.min(box.w / LOGO.w, box.h / LOGO.h), ox = box.x + (box.w - LOGO.w * k) / 2 - LOGO.x * k, oy = box.y + (box.h - LOGO.h * k) / 2 - LOGO.y * k, half = LOGO.thick / 2, tracks = LOGO.lines.map(track), FINE = 0.4;
  const lay = (m) => {
    const wide = LOGO.thick / m, lanes = []; let beads = 0;
    tracks.forEach((t, l) => { for (let i = 0; i < m; i++) {
      const side = (i - (m - 1) / 2) * wide, cap = Math.sqrt(Math.max(0, half * half - side * side)) - wide * 0.4; let from = -cap;
      if (l === 1) for (from = 0; from < 60; from += 0.5) { const [x, y] = t.at(from, side); if (tracks[0].pts.every(([a, b]) => (a - x) ** 2 + (b - y) ** 2 > (half - wide * 0.2) ** 2)) break; }
      const long = t.long + cap - from, c = Math.max(1, Math.round(long / wide)); lanes.push({ t, side, from, long, c, first: beads, step: long / c, off: (i % 2) / 2, joins: l === 1 }); beads += c;
    } });
    return { lanes, beads, wide };
  };
  let m = Math.max(1, Math.floor(Math.sqrt(n / 60))), plan = lay(m); while (plan.beads < n) plan = lay(++m);
  // With fewer dots than places they stand further apart.
  if (plan.beads > n) { const c = share(n, plan.lanes.map((l) => l.c)); let first = 0; plan.lanes.forEach((l, i) => { l.c = c[i]; l.step = l.long / Math.max(1, l.c); l.first = first; first += l.c; }); plan.beads = n; }
  const { lanes, beads, wide } = plan, out = blank(n), px = new Float32Array(beads), py = new Float32Array(beads), ps = new Float32Array(beads), bead = new Float32Array(n), s = new Float32Array(n), lit = new Uint8Array(beads), mix = shuffled(beads, 47); let went = 0;
  for (let i = 0; i < Math.round((beads * hot) / n); i++) lit[mix[i]] = 1;
  // Each lane as places a short step apart, so that a frame only has to look between two of them.
  for (const l of lanes) { const q = Math.ceil(l.long / FINE) + 2; l.xs = new Float32Array(q); l.ys = new Float32Array(q); let near = 0; for (let i = 0; i < q; i++) { const [x, y, seg] = l.t.at(l.from + i * FINE, l.side, near); near = seg; l.xs[i] = ox + x * k; l.ys[i] = oy + y * k; } }
  const move = (d) => { went += d; for (const l of lanes) { if (!l.c) continue; const w = went / l.step + l.off, whole = Math.floor(w), on = w - whole; for (let i = 0, b = (((-whole) % l.c) + l.c) % l.c; i < l.c; i++, b = b + 1 === l.c ? 0 : b + 1) { const u = (i + on) * l.step, v = u / FINE, g = v | 0, f = v - g, z = l.first + b; px[z] = l.xs[g] + (l.xs[g + 1] - l.xs[g]) * f; py[z] = l.ys[g] + (l.ys[g + 1] - l.ys[g]) * f; ps[z] = Math.min(1, 0.25 + Math.min(l.joins ? l.step : u, l.long - u) / l.step); } } };
  const put = (T) => { for (let i = 0; i < n; i++) { const b = T.bead[i]; T.x[i] = px[b]; T.y[i] = py[b]; T.s[i] = ps[b]; } };
  for (let i = 0; i < n; i++) { bead[i] = i % beads; out.hot[i] = lit[i % beads]; } Object.assign(out, { s, bead }); move(0); put(out);
  out.key = Float32Array.from(bead, (b) => { const l = lanes.findLast((q) => q.first <= b); return tracks.indexOf(l.t) * 1000 + ((b - l.first) / l.c) * 999; });
  return { ...out, r: Math.max(0.6, wide * Math.sqrt(plan.lanes[0].step / wide) * k * 0.43), beads, tube: { k, ox, oy }, cx: box.x + box.w / 2, cy: box.y + box.h / 2, run: move, put, step(dt, T) { move(dt * 9); put(T); } };
}

// How deep a place is inside the logo's lines, as a fine grid over the drawing. Outside them it is below zero.
const FINE = 0.5, MIDDLE = [LOGO.x + LOGO.w / 2, LOGO.y + LOGO.h / 2]; let deep = null;
function depths() {
  if (deep) return deep; const half = LOGO.thick / 2, edge = half + 1.5, x0 = LOGO.x - 3, y0 = LOGO.y - 3, w = Math.ceil((LOGO.w + 6) / FINE) + 2, h = Math.ceil((LOGO.h + 6) / FINE) + 2, near = new Float32Array(w * h).fill(edge); let reach = 0;
  for (const [x, y] of LOGO.lines.flatMap((l) => track(l).pts)) {
    reach = Math.max(reach, Math.hypot(x - MIDDLE[0], y - MIDDLE[1]) + half);
    for (let j = Math.max(0, Math.floor((y - edge - y0) / FINE)); j <= Math.min(h - 1, (y + edge - y0) / FINE); j++) for (let i = Math.max(0, Math.floor((x - edge - x0) / FINE)); i <= Math.min(w - 1, (x + edge - x0) / FINE); i++) { const d = Math.hypot(x0 + i * FINE - x, y0 + j * FINE - y); if (d < near[j * w + i]) near[j * w + i] = d; }
  }
  return (deep = { reach, at(u, v) { const a = (u + MIDDLE[0] - x0) / FINE, b = (v + MIDDLE[1] - y0) / FINE, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return -1; const f = a - i, g = b - j, q = j * w + i; return half - ((near[q] * (1 - f) + near[q + 1] * f) * (1 - g) + (near[q + w] * (1 - f) + near[q + w + 1] * f) * g); } });
}

/** How many particles the MCP logo is made of. With more calls than that, a particle holds several. */
export const PARTICLES = 1450;
/** How deep inside the lines a particle has to stand, in particles, and how small the ones at the edge are. */
const EDGE = [0.15, 0.7];
/**
 * The MCP logo, built of particles. They stand in the same pattern as the dots of disc(), but each one has a place of its own
 * inside the logo's lines, and floats around it a little. The first dots are the ones you see, and the others wait inside them.
 * many is how many dots a particle holds. Too few dots to fill the lines stand along them instead.
 */
export function emblem(n, box, hot = 0) {
  if (n < 700) return logo(n, box, hot);
  const [edge, least] = EDGE, count = Math.min(n, PARTICLES), inside = depths(), R = Math.min(box.w, box.h) / 2, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  // A circle with enough places inside the lines. The ones closest to the edge are left out when there are too many.
  let m = Math.round(count * 3), d, spots, k; do { m = Math.ceil(m * 1.02); d = disc(m, { x: cx - R, y: cy - R, w: R * 2, h: R * 2 }); k = (d.R + d.r) / inside.reach; spots = []; for (let j = 0; j < m; j++) { const deep = (inside.at((d.x[j] - cx) / k, (d.y[j] - cy) / k) * k) / d.r; if (deep > edge) spots.push([j, deep]); } } while (spots.length < count);
  spots.sort((a, b) => b[1] - a[1]).length = count; spots.sort((a, b) => a[0] - b[0]);
  const out = blank(n), s = new Float32Array(n), key = new Float32Array(n), homeX = new Float32Array(n), homeY = new Float32Array(n), own = new Float32Array(n), lit = new Uint8Array(count), mix = shuffled(count, 47), r = d.r * 1.08; let time = 0, left = hot;
  for (let i = 0; i < Math.min(count, Math.max(hot > 0 ? 1 : 0, Math.round((count * hot) / n))); i++) { lit[mix[i]] = 1; left--; }
  for (let i = 0; i < n; i++) { const p = i % count, [j, deep] = spots[p]; out.x[i] = homeX[i] = d.x[j]; out.y[i] = homeY[i] = d.y[j]; out.hot[i] = i < count ? lit[p] : 0; key[i] = d.key[j]; own[i] = (p * GOLDEN) % TAU; s[i] = i < count ? Math.min(1, least + (1 - least) * ((deep - edge) / 0.9)) : 0; }
  // As many dots are hot as there should be, the ones inside a hot particle first.
  for (const want of [1, 0]) for (let i = count; i < n && left > 0; i++) if (lit[i % count] === want) { out.hot[i] = 1; left--; }
  const size = s.slice(), run = (by) => { time += by * 0.2; }, put = (T) => { for (let i = 0; i < n; i++) { T.s[i] = T.size[i]; if (!T.size[i]) { T.x[i] = T.homeX[i]; T.y[i] = T.homeY[i]; continue; } const a = T.own[i] + time * (0.8 + T.own[i] * 0.12); T.x[i] = T.homeX[i] + Math.cos(a) * r * 0.22; T.y[i] = T.homeY[i] + Math.sin(a) * r * 0.22; } };
  return { ...out, s, key, homeX, homeY, own, size, r, cx, cy, R: d.R, beads: count, many: n / count, tube: { k, ox: cx - MIDDLE[0] * k, oy: cy - MIDDLE[1] * k }, run, put, step(dt, T) { run(dt * 5); put(T); } };
}
