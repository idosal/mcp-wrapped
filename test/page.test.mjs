import { readFileSync } from "node:fs";
// The page promises one dot for each call, so no move may lose one, double one, or leave it short of its place.
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../page/src/layouts.js";
import { centrifuge, currents } from "../page/src/toys.js";
import { MOVES } from "../page/src/moves.js";
import { tree } from "../page/src/tree.js";

const box = { x: 600, y: 60, w: 760, h: 780 }, hours = Array.from({ length: 24 }, (_, i) => (i * 7) % 5);
const pieces = (m, kinds = 4) => Array.from({ length: m }, (_, i) => ({ g: i % kinds, hot: i % kinds < 2, d: `2026-${String(1 + Math.floor((i * 12) / m)).padStart(2, "0")}-${String(1 + ((i * 7) % 28)).padStart(2, "0")}` })).sort((a, b) => (a.d < b.d ? -1 : 1));
const plans = {
  total: (n) => centrifuge({ ...L.emblem(n, box, Math.floor(n / 20)), big: 1.9 }, n, box), apps: (n) => L.twister(n, box, [60, 30, 9, 1]), servers: (n) => L.clusters(n, box, [50, 20, 10, 5, 5, 1, 1]), year: (n) => L.columns(n, box, [3, 0, 8, 1, 0, 0, 20, 4], 6),
  features: (n) => L.pane(n, box, Math.min(n, 1 + Math.floor(n / 60))), maker: (n) => tree(n, box, [15, 11, 2].map((m) => ({ name: "one", l: pieces(m) })), 4),
  clock: (n) => L.clock(n, box, hours, 4), river: (n) => L.river(n, box, { rows: [{ n: [40, 0, 3, 9] }, { n: [1, 0, 30, 2] }], rest: [2, 0, 0, 5], lead: [0, -1, 1, 0] }), extras: (n) => L.pile(n, box), card: (n) => L.emblem(n, box, Math.floor(n / 3)), cover: (n) => L.disc(n, box),
};
const dots = (n) => { const D = { n, w: 1440, hgt: 900, offset: 0 }; for (const [k, v] of [["x", 1440], ["y", 900]]) D[k] = Float32Array.from({ length: n }, () => Math.random() * v); D.h = new Float32Array(n); D.s = new Float32Array(n).fill(1); return D; };

for (const [name, plan] of Object.entries(plans)) for (const n of [1, 2, 12, 5000]) test(`${name}: ${n} dots all land in their own place`, () => {
  const D = dots(n), raw = plan(n), m = MOVES[name](D, raw, { first: name === "cover", days: [1, 0, 4, 2], card: { x: 700, y: 50, w: 600, h: 750 } });
  assert.deepEqual([...m.slot].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i));
  for (let t = 0; t < m.dur; t += 0.1) { m.frame(t); m.wipe?.inside(700, 400, t); assert.ok(D.x.every(Number.isFinite) && D.y.every(Number.isFinite) && D.h.every(Number.isFinite) && D.s.every(Number.isFinite), `at ${t.toFixed(1)} s`); }
  m.frame(m.dur); m.done?.();
  for (let i = 0; i < n; i++) assert.ok(Math.hypot(D.x[i] - m.T.x[i], D.y[i] - m.T.y[i]) < 0.5, `dot ${i} is ${Math.hypot(D.x[i] - m.T.x[i], D.y[i] - m.T.y[i]).toFixed(1)} px off`);
  assert.equal(m.T.hot.reduce((a, b) => a + b, 0), raw.hot.reduce((a, b) => a + b, 0));
});

test("a twister pours every call into its server, wherever the dots were before", () => {
  for (const n of [1, 12, 5000]) for (const last of [L.twister(n, box, [60, 30, 9, 1]), L.columns(n, box, [3, 0, 8, 1, 0, 0, 20, 4], 6)]) {
    const D = { ...dots(n), t: last, x: last.x.slice(), y: last.y.slice() }, raw = plans.servers(n), m = MOVES.servers(D, raw), start = D.x.slice(); m.frame(0); assert.ok(D.x.every((x, i) => Math.abs(x - start[i]) < 1), "the dots jump at the start");
    let x = D.x.slice(), y = D.y.slice(); for (let t = 1 / 60; t < m.dur; t += 1 / 60) { m.frame(t); for (let i = 0; i < n; i++) { const d = Math.hypot(D.x[i] - x[i], D.y[i] - y[i]); assert.ok(d < 190, `dot ${i} jumps ${d.toFixed(0)} px at ${t.toFixed(2)} s`); } x = D.x.slice(); y = D.y.slice(); }
    m.frame(m.dur); assert.ok(D.x.every((v, i) => Math.hypot(v - m.T.x[i], D.y[i] - m.T.y[i]) < 0.5));
  }
});

test("the dots flow into the logo from where they are, and none jumps on the way", () => {
  for (const n of [40, 1450, 5000]) {
    const D = dots(n), raw = plans.total(n), m = MOVES.total(D, raw, {}), start = D.x.slice(); m.frame(0); assert.ok(D.x.every((x, i) => Math.abs(x - start[i]) < 1), "the dots jump at the start");
    let x = D.x.slice(), y = D.y.slice(), most = 0; for (let t = 1 / 60; t < m.dur; t += 1 / 60) { m.frame(t); for (let i = 0; i < n; i++) most = Math.max(most, Math.hypot(D.x[i] - x[i], D.y[i] - y[i])); x = D.x.slice(); y = D.y.slice(); } assert.ok(most < 130, `a dot jumps ${most.toFixed(0)} px`);
  }
});

test("with few calls, every one has a place of its own along the MCP logo", () => {
  for (const n of [40, 300, 699, 700, 1450]) { const p = L.emblem(n, box, Math.floor(n / 20)); assert.equal(p.beads, n); assert.equal(new Set([...p.x].map((x, i) => `${x.toFixed(1)} ${p.y[i].toFixed(1)}`)).size, n); assert.ok(p.s.every((v) => v > 0), "all of them should show"); assert.equal(p.hot.reduce((a, b) => a + b, 0), Math.floor(n / 20)); assert.ok(p.x.every((x, i) => x >= box.x - 1 && x <= box.x + box.w + 1 && p.y[i] >= box.y - 1 && p.y[i] <= box.y + box.h + 1)); }
});

test("every band, column and cluster gets its share of the dots", () => {
  for (const [make, counts] of [[(n, c) => L.twister(n, box, c), [700, 200, 99, 1]], [(n, c) => L.columns(n, box, c, 0), [5, 0, 995]], [(n, c) => L.clusters(n, box, c), [600, 300, 100]]]) {
    const got = counts.map(() => 0); for (const g of make(1000, counts).grp) got[g]++; assert.deepEqual(got, counts);
  }
});

const { Fill, left } = await import("../page/src/live.js");
test("while it reads, the year is written from left to right, and a dot that is in stays in", () => {
  const n = 400, p = L.disc(n, box), fill = new Fill(n), spot = fill.place(p); assert.ok(spot.s.every((s) => s > 0 && s < 0.5), "an empty place can be seen");
  const first = fill.set(0.25); assert.equal(first.length, 100); const then = fill.set(0.5); assert.equal(then.length, 100); assert.equal(new Set([...first, ...then]).size, 200); const key = p.key ?? p.x; assert.ok(Math.max(...first.map((i) => key[i])) <= Math.min(...then.map((i) => key[i]))); assert.equal(spot.s.filter((x) => x === 1).length, 200);
  assert.deepEqual(fill.set(0.3), [], "it never empties"); assert.equal(fill.place(L.disc(n, { ...box, w: box.w / 2 })).s.filter((x) => x === 1).length, 200, "another size keeps as many"); fill.set(1); assert.ok(fill.s.every((x) => x === 1));
});
const { grasp, ring } = await import("../page/src/app.js"), { SETS } = await import("../page/src/story.js");
test("each set of colors has its own notes, and the first slide sounds the same while it loads", () => {
  const heard = SETS.map((name) => { const notes = []; ring({ play: (f, loud, voice) => notes.push([f, voice]) }, name, (fn) => fn()); return notes; });
  assert.ok(heard.every((n) => n.length === 3 && n.every(([f, voice]) => f > 0 && voice === "chime"))); assert.equal(new Set(heard.map(String)).size, SETS.length);
});
test("more dots in the hand sound higher, the same number stays quiet, and letting go rings once", () => {
  const notes = [], fist = grasp({ play: (f) => notes.push(f) }, 1000); fist.release(); assert.equal(notes.length, 0, "an empty hand is silent");
  fist.more(10); fist.more(10); assert.equal(notes.length, 1); fist.more(400); assert.ok(notes[1] > notes[0]); fist.release(); assert.equal(notes.length, 5); fist.release(); assert.equal(notes.length, 5);
});
test("the time left is said loosely, and not too soon", () => { assert.equal(left(1, 100, 9000), ""); assert.equal(left(50, 100, 1000), ""); assert.equal(left(50, 100, 25000), "About 30 seconds to go."); assert.equal(left(20, 100, 60000), "About 4 minutes to go."); assert.equal(left(95, 100, 60000), "Almost there."); });
test("each stretch of the river keeps as many dots as it had calls, however long it runs", () => {
  const n = 6000, p = currents(L.river(n, box, { rows: [{ n: [300, 100, 500] }, { n: [100, 400, 200] }], rest: [50, 50, 50], lead: [0, 1, 0] }), n), slot = box.w / 3, held = () => { const c = [0, 0, 0]; for (let i = 0; i < n; i++) if (p.band[i] === 0) c[Math.min(2, Math.floor((p.x[i] - box.x) / slot))]++; return c.map((v) => v / n); }, first = held();
  assert.ok(first[2] > first[0] && first[0] > first[1]); for (let i = 0; i < 1500; i++) p.step(1 / 60, p); held().forEach((v, i) => assert.ok(Math.abs(v - first[i]) < 0.01, `${v} was ${first[i]}`));
  for (let i = 0; i < n; i++) { const at = Math.max(0, Math.min(2, Math.floor((p.x[i] - box.x) / slot))); assert.equal(p.hot[i], [0, 1, 0][at] === p.band[i] ? 1 : 0); assert.equal(p.bandAt(p.x[i], p.y[i]), p.band[i]); }
});

test("the contributor's tree has a bead for each piece of work, in order, and none on top of another", () => {
  for (const [b, near] of [[box, 15], [{ x: 20, y: 300, w: 353, h: 390 }, 11], [{ x: 20, y: 300, w: 280, h: 245 }, 9]]) for (const counts of [[53, 20, 4], [1], [30, 2, 2, 1, 1, 1]]) {
    const p = tree(6000, b, counts.map((m, j) => ({ name: `repository-${j}`, l: pieces(m) })), 4), all = counts.reduce((a, c) => a + c, 0); assert.equal(p.total, all); assert.equal(p.spots.length, all, `${counts} in ${b.w}`); assert.equal(p.signs.length, counts.length);
    p.spots.forEach((q, i) => { assert.ok(q.x > b.x && q.x < b.x + b.w && q.y > b.y && q.y < b.y + b.h, "a bead is off the page"); for (let j = 0; j < i; j++) { const d = Math.hypot(q.x - p.spots[j].x, q.y - p.spots[j].y); assert.ok(d > near, `two beads are ${d.toFixed(1)} px apart with ${counts} in ${b.w}`); } });
    for (const f of p.arms) { assert.ok(f.at.every((d, i) => !i || d > f.at[i - 1])); assert.ok(f.on.every((it, i) => !i || it.d >= f.on[i - 1].d)); } assert.ok([...p.x].every((x) => x > b.x - 2 && x < b.x + b.w + 2) && [...p.y].every((y) => y > b.y - 2 && y < b.y + b.h + 2));
  }
});

test("a tree with more than it has room for keeps a bead for some of it, and says how much there is", () => {
  const p = tree(6000, { x: 20, y: 300, w: 353, h: 390 }, [400, 120, 60, 20, 9, 2].map((m) => ({ name: "one", l: pieces(m) })), 4); assert.equal(p.total, 611); assert.ok(p.spots.length > 60 && p.spots.length < 300); assert.ok(p.arms.every((f) => f.on.length));
});

test("a branch uncurls when it is dragged, and curls up again by itself", () => {
  const p = tree(3000, box, [40, 9].map((m) => ({ name: "one", l: pieces(m) })), 4), f = p.arms[0], rest = p.x.slice(), D = { still: { matches: true } }, notes = [], toy = p.toy({ sound: { start() {}, play: (v) => notes.push(v) }, dots: { wake() {} } }), g = toy.grab(f.x, f.y), wide = () => { let a = 1e9, z = -1e9; for (const x of f.px) { a = Math.min(a, x); z = Math.max(z, x); } return z - a; }, before = wide();
  for (let i = 1; i <= 20; i++) { g.move(f.x + f.s * i * 14, f.y); p.step(1 / 60, p, D); } assert.ok(wide() > before * 1.25, `${before} to ${wide()}`); assert.ok(notes.length > 3); let still = 0; for (let i = 0; i < 900 && !still; i++) if (p.step(1 / 60, p, D) === false) still = i; assert.ok(still, "it comes to rest"); assert.ok(p.x.every((x, i) => Math.abs(x - rest[i]) < 1.5));
});

test("the tree holds still for a mouse on a bead, and a mouse that passes by hardly moves it", () => {
  const p = tree(3000, box, [40, 9].map((m) => ({ name: "one", l: pieces(m) })), 4), q = p.spots[12], toy = p.toy({ sound: { start() {}, play() {} }, dots: { wake() {} } }); for (let i = 0; i < 30; i++) p.step(1 / 60, p, {});
  const from = [q.x, q.y]; for (let i = 0; i < 10; i++) { toy.brush(from[0] - 500 + i * 50, from[1], from[0] - 450 + i * 50, from[1]); p.step(1 / 60, p, {}); } assert.ok(Math.hypot(q.x - from[0], q.y - from[1]) < 24, "it is still under the mouse");
  const D = { pointer: { x: q.x, y: q.y } }; for (let i = 0; i < 12; i++) p.step(1 / 60, p, D); const at = [q.x, q.y]; for (let i = 0; i < 120; i++) p.step(1 / 60, p, D); assert.ok(Math.hypot(q.x - at[0], q.y - at[1]) < 0.5, "it holds still");
});

test("the color stays when an app clears the page's own background, and the way to full screen is an icon", () => {
  for (const page of ["app", "wrapped"]) { const css = readFileSync(new URL(`../plugin/assets/${page}.html`, import.meta.url), "utf8"), layer = css.match(/body::?before\s*\{([^}]*)\}/)?.[1] ?? "", label = css.match(/\.full span\s*\{([^}]*)\}/g) ?? [];
    for (const x of [/position:\s*fixed/, /inset:\s*0/, /z-index:\s*-1/, /background:\s*var\(--ground\)/]) assert.match(layer, x, page);
    assert.equal(label.length, 1, page); assert.match(label[0], /clip-path/, page); }
});
