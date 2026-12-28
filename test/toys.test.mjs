// Whatever somebody does to the dots, there is still one for each call afterwards, and all of them are on the page.
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../page/src/layouts.js";
import * as T from "../page/src/toys.js";
import { pitch, step } from "../page/src/sound.js";
import { hands } from "../page/src/hands.js";
import { tree } from "../page/src/tree.js";

const box = { x: 600, y: 60, w: 760, h: 780 }, hours = Array.from({ length: 24 }, (_, i) => (i * 7) % 5), F = 1 / 60;
const kit = (dots = {}) => { const said = [], notes = []; return { said, notes, dots: { still: { matches: false }, wake() {}, ...dots }, sound: { start() {}, play: (f) => notes.push(f) }, point() {}, pin(h) { said.push(h); }, later: (fn) => fn() }; };
const run = (t, s, D) => { let went = 0; for (let i = 0; i < s / F; i++) if (t.step(F, t, D) !== false) went++; return went; };
/** Runs a pointer over a toy, one event a frame. */
const brush = (t, toy, [x0, y0], [x1, y1], speed, D) => { if (!toy.brush) return; const m = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / speed / F)); for (let i = 0; i < m; i++) { const at = (q) => [x0 + ((x1 - x0) * q) / m, y0 + ((y1 - y0) * q) / m]; toy.brush(...at(i), ...at(i + 1), F); run(t, F, D); } };
const sound = (t, what) => assert.ok(t.x.every(Number.isFinite) && t.y.every(Number.isFinite), what);

for (const n of [1, 2, 12, 5000]) test(`${n} dots go through every toy and stay whole`, () => {
  const toys = {
    total: T.centrifuge({ ...L.emblem(n, box, Math.floor(n / 20)), big: 1.9 }, n, box), apps: T.whirl(L.twister(n, box, [60, 30, 9, 1]), n, () => null), river: T.currents(L.river(n, box, { rows: [{ n: [40, 0, 3, 9] }, { n: [1, 0, 30, 2] }], rest: [2, 0, 0, 5], lead: [0, -1, 1, 0] }), n), maker: tree(n, box, [15, 11, 2].map((m) => ({ name: "one", l: Array.from({ length: m }, (_, i) => ({ g: i % 2, hot: true, d: `2026-0${1 + (i % 9)}-10` })) })), 2),
    servers: T.balls(L.clusters(n, box, [50, 20, 10, 5, 5, 1, 1]), n, { plates: {}, walls: () => ({ x: 0, y: 0, w: 1440, h: 900 }), open() {} }), clock: T.musicBox(L.clock(n, box, hours, 4), n, { hours, ticks: [], text: () => [] }),
  };
  for (const [name, t] of Object.entries(toys)) {
    const k = kit(), toy = t.toy(k), hot = t.hot.length, D = {}; assert.equal(toy.play, undefined, "nothing needs a button"); brush(t, toy, [box.x, box.y + 200], [box.x + box.w, box.y + 420], 2200, D); run(t, 1, D); sound(t, `${name} after a swipe`); for (let i = 0; i < 12; i++) { toy.scroll?.(i < 8 ? 60 : -60); run(t, F, D); } run(t, 2, D); sound(t, `${name} after scrolling`);
    const at = [t.x[0], t.y[0]], g = toy.grab(...at); if (g) { for (let i = 0; i < 20; i++) { g.move(at[0] + i * 12, at[1] + i * 3, F); run(t, F * 1.5, D); } g.drop?.(900, -300); } run(t, 3, D); sound(t, `${name} after a throw`); assert.equal(t.hot.length, hot);
  }
});

test("a swipe spins the calls that failed to the rim, and no others, and it closes into the logo by itself", () => {
  for (const [n, make] of [[6000, L.emblem], [900, L.emblem]]) {
    const p = T.centrifuge({ ...make(n, box, n / 20), big: 1.9 }, n, box), D = {}, toy = p.toy(kit()), shown = () => p.s.reduce((a, v) => a + (v > 0.5), 0); run(p, 3, D); assert.equal(p.state.goal, 0); const rest = shown(), whole = p.x.slice(), c = [p.cx, p.cy];
    brush(p, toy, [c[0] - 260, c[1] - 200], [c[0] + 260, c[1] - 180], 1500, D); assert.equal(p.state.goal, 1, "an ordinary swipe should be enough"); run(p, 1.6, D);
    const far = (i) => Math.hypot(p.x[i] - p.cx, p.y[i] - p.cy); let inner = 0, rim = 1e9; for (let i = 0; i < n; i++) p.hot[i] ? (rim = Math.min(rim, far(i))) : (inner = Math.max(inner, far(i))); assert.ok(rim > inner, `${rim} is not outside ${inner}`); assert.ok(p.x.every((_, i) => far(i) <= p.R + 0.5)); assert.equal(shown(), n, "all the dots should be out");
    run(p, 12, D); assert.equal(p.state.goal, 0); assert.ok(p.state.sort < 0.01 && p.state.flat < 0.01 && Math.abs(Math.sin(p.state.turn)) < 0.01 && Math.cos(p.state.turn) > 0.99, "upright again"); assert.ok(Math.abs(shown() - rest) < n * 0.03, `${shown()} of ${rest} show`);
  }
});

test("a finger's swipe across the logo on a phone is enough to send the errors to the rim", () => {
  const n = 6000, small = { x: 15, y: 300, w: 360, h: 360 }, D = {}, p = T.centrifuge({ ...L.emblem(n, small, 300), big: 1.9 }, n, small), y = p.cy - 60, g = p.toy(kit()).grab(p.cx - 125, y); for (let i = 1; i <= 18; i++) { g.move(p.cx - 125 + (i * 250) / 18, y, F); run(p, F, D); } g.drop(); run(p, 0.3, D); assert.equal(p.state.goal, 1); run(p, 12, D); assert.equal(p.state.goal, 0);
});

test("a slow pointer turns nothing over and knocks nothing away", () => {
  const n = 6000, D = {}, p = T.centrifuge({ ...L.emblem(n, box, 300), big: 1.9 }, n, box); brush(p, p.toy(kit()), [p.cx - 200, p.cy - 100], [p.cx + 200, p.cy - 100], 120, D); assert.ok(p.state.flat < 0.05 && p.state.goal === 0);
  const b = T.balls(L.clusters(n, box, [50, 20, 10, 5]), n, { plates: {}, walls: () => ({ x: 0, y: 0, w: 1440, h: 900 }), open() {} }); brush(b, b.toy(kit()), [box.x, box.y + 300], [box.x + box.w, box.y + 300], 500); assert.equal(b.state.live, false); brush(b, b.toy(kit()), [box.x, box.y + 300], [box.x + box.w, box.y + 300], 2000); assert.equal(b.state.live, true);
});

test("thrown servers never end up inside each other, and roll home", () => {
  const n = 3000, counts = [900, 700, 500, 300, 200, 100, 50, 20, 9, 3, 1], p = T.balls(L.clusters(n, box, counts), n, { plates: {}, walls: () => ({ x: 0, y: 0, w: 1440, h: 900 }), open() {} }), x0 = p.x.slice(), y0 = p.y.slice(), toy = p.toy(kit()); assert.equal(run(p, 1), 0, "it should rest at first");
  const c = p.circles[1], g = toy.grab(c.x, c.y); for (let i = 0; i < 40; i++) { g.move(c.hx + i * 9, c.hy - i * 6, F); run(p, F); } g.drop(2400, -1500); run(p, 0.5);
  for (const a of p.circles) { assert.ok(a.x > a.r - 2 && a.x < 1442 - a.r && a.y > a.r - 2 && a.y < 902 - a.r, "out of the page"); for (const b of p.circles) if (a.i < b.i) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > (a.r + b.r) * 0.86, `${a.i} is in ${b.i}`); }
  run(p, 30); assert.equal(p.state.live, false); assert.ok(p.x.every((x, i) => Math.hypot(x - x0[i], p.y[i] - y0[i]) < 0.5));
});

test("an opened server shows all of its dots by tool, and keeps the others", () => {
  const n = 2000, p = L.clusters(n, box, [1000, 600, 400]), v = T.tools(p, n, box, 1, [300, 200, 100]), got = {}; for (const g of v.grp) got[g] = (got[g] ?? 0) + 1;
  assert.deepEqual(got, { 0: 300, 1: 200, 2: 100, "-2": 1400 }); assert.ok(v.x.every((x, i) => x >= box.x - 1 && x <= box.x + box.w + 1 && v.y[i] >= box.y - 1 && v.y[i] <= box.y + box.h + 1 && v.s[i] > 0)); assert.equal(T.tools(L.clusters(1, box, [5, 1]), 1, box, 1, [1]), null);
});

test("sand is dug, shaken and carried without losing a grain", () => {
  for (const n of [1, 40, 6000]) {
    const p = T.sand(L.pile(n, { x: 0, y: 300, w: 1440, h: 500 }), n), D = { n, x: p.x.slice(), y: p.y.slice(), vx: new Float32Array(n), vy: new Float32Array(n), loose: new Uint8Array(n), t: p, still: { matches: false }, wake() {} }, toy = p.toy({ ...kit(), dots: D });
    const whole = () => { const all = p.state.piles.flat(); assert.equal(new Set(all).size, all.length); assert.equal(all.length + p.state.loose, n); };
    for (let i = 0; i < 10; i++) { toy.scroll(60); run(p, F, D); } whole(); assert.ok(n < 40 || p.state.loose > 0, "scrolling should shake it"); run(p, 12, D); whole(); brush(p, toy, [200, 780], [900, 740], 1500, D); whole(); run(p, 12, D); whole(); assert.equal(p.state.loose, 0); assert.equal(p.state.live, false);
    const g = toy.grab(300, 700); for (let i = 0; i < 30; i++) { g.move(300 + i * 20, 700 - i * 8, F); run(p, F, D); } whole(); for (let i = 0; i < Math.min(n, 50); i++) { p.lift(i, D); D.loose[i] = 0; } for (let i = 0; i < Math.min(n, 50); i++) p.spill(i, D); run(p, 14, D); whole(); assert.equal(p.state.loose, 0);
    const h = p.state.piles.map((c) => c.length); assert.ok(h.every((v, i) => !i || Math.abs(v - h[i - 1]) <= 2), "a slope is too steep"); assert.ok(p.x.every((x) => x >= 0 && x <= 1441) && p.y.every((y) => y <= 801));
  }
});

test("the music box plays the hours that pass the top when a hand turns it, and comes back upright", () => {
  const n = 2400, p = T.musicBox(L.clock(n, box, hours, 4), n, { hours, ticks: [], text: () => [] }), k = kit(), toy = p.toy(k), x0 = p.x.slice(), at = (a) => [p.cx + Math.cos(a) * 200, p.cy + Math.sin(a) * 200]; assert.equal(run(p, 1), 0); assert.equal(toy.playing, false);
  const g = toy.grab(...at(0)); for (let i = 1; i <= 120; i++) { g.move(...at((i / 120) * Math.PI * 2), F); run(p, F); } assert.equal(toy.playing, true); assert.ok(k.notes.length >= 15, `${k.notes.length} notes`); g.drop(900, 0);
  const was = p.state.turn; let far = 0; for (let i = 0; i < 240; i++) { run(p, F); if (!p.state.home) far = Math.abs(p.state.turn - was); } assert.ok(far > 0.2 && far < 2.2, `it coasts ${far}`); run(p, 10);
  assert.ok(Math.abs(Math.sin(p.state.turn)) < 1e-6); assert.ok(p.x.every((x, i) => Math.abs(x - x0[i]) < 0.5)); assert.equal(toy.playing, false);
  const c = k.notes.length, h = toy.grab(...at(0)); for (let i = 1; i <= 6; i++) { h.move(...at(i * 0.1), F); run(p, F); } h.drop(0, 0); assert.equal(p.state.w, 0, "a hand that stopped leaves it there"); run(p, 10); assert.ok(k.notes.length - c <= 3);
});

test("a mouse that crosses the music box, or the page scrolling, leaves it still and silent", () => {
  const n = 2400, p = T.musicBox(L.clock(n, box, hours, 4), n, { hours, ticks: [], text: () => [] }), k = kit(), toy = p.toy(k); assert.equal(toy.brush, undefined); for (let i = 0; i < 30; i++) { toy.scroll(80); assert.equal(run(p, F), 0); } assert.equal(toy.playing, false); assert.equal(k.notes.length, 0);
});

test("turned fast, the music box never plays more than about fourteen hours a second", () => {
  const all = Array(24).fill(5), p = T.musicBox(L.clock(900, box, all, 4), 900, { hours: all, ticks: [], text: () => [] }), k = kit(), g = p.toy(k).grab(p.cx + 200, p.cy); for (let i = 1; i <= 120; i++) { const a = i * 0.3; g.move(p.cx + Math.cos(a) * 200, p.cy + Math.sin(a) * 200, F); run(p, F); } assert.ok(k.notes.length > 8 && k.notes.length <= 29 + 9, `${k.notes.length} notes in two seconds`);
});

test("the year plays by itself from the first column to the last, and a click takes over from there", () => {
  const was = [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame]; let now = 0, next = null; const clock = performance.now; performance.now = () => now; globalThis.requestAnimationFrame = (f) => ((next = f), 1); globalThis.cancelAnimationFrame = () => (next = null); const pass = (s) => { for (let i = 0; i < s * 60; i++) { now += 1000 / 60; const f = next; next = null; f?.(); } };
  try {
    const bars = Array.from({ length: 50 }, (_, i) => (i % 7 ? i : 0)), p = L.columns(900, box, bars, 6), c = T.calendar(p, bars, { stretch: () => ({ text: ["", ""] }), one: (g) => ({ g }), monthOf: (g) => Math.floor(g / 4) }), said = [], begun = [], k = { ...kit({ hop() {} }), point: (h) => said.push(h?.g ?? null) }; k.sound.start = () => begun.push(1); const toy = c.toy(k);
    assert.ok(Math.abs(c.lasts - 9.5) < 0.01); assert.equal(toy.itself, -1); toy.begin(); pass(c.lasts / 2); assert.ok(toy.playing && toy.itself > 20 && toy.itself < 28); assert.equal(begun.length, 0, "only a hand may start the sound"); pass(c.lasts / 2 + 0.3); assert.equal(toy.playing, false); assert.deepEqual(said, [...bars.keys(), null]); assert.ok(k.notes.length >= bars.filter(Boolean).length);
    toy.begin(); pass(1); said.length = 0; toy.tap({ g: 40 }); assert.equal(begun.length, 1); pass(0.5); assert.ok(said.includes(40) && toy.itself === -1 && toy.playing); toy.tap({ g: 3 }); assert.equal(toy.playing, false); toy.begin(30); pass(0.3); assert.ok(toy.itself >= 30); toy.stop(); assert.equal(toy.itself, -1);
  } finally { performance.now = clock; [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame] = was; }
});

test("a dragged stretch of the calendar covers the columns between, whichever way it goes", () => {
  const bars = [3, 0, 8, 1, 0, 0, 20, 4], p = L.columns(400, box, bars, 6), c = T.calendar(p, bars, { stretch: (a, b) => ({ x: 0, y: 0, text: [`${a}-${b}`, ""] }), one: () => null, monthOf: () => 0 }), k = kit({ hop() {} }), at = (g) => p.left + (g + 0.5) * p.slot;
  const g = c.toy(k).grab(at(5), 500); g.move(at(2), 500, F); g.move(at(7) + 4000, 500, F); assert.deepEqual(k.said.map((h) => [h.g, h.to]), [[2, 5], [5, 7]]);
});

test("a band of the river pulls the others along, and slows down again", () => { const n = 900, p = T.currents(L.river(n, box, { rows: [{ n: [40, 0, 3, 9] }, { n: [1, 0, 30, 2] }], rest: [2, 0, 0, 5], lead: [0, -1, 1, 0] }), n), g = p.toy(kit()).grab(box.x + 40, (p.deep(0, 0, box.x + 40) + p.deep(0, 1, box.x + 40)) / 2); g.move(box.x + 240, 0, F); g.drop(3000); run(p, 0.5); assert.ok(p.v[0] > 1000 && p.v[1] > 100); run(p, 14); assert.ok(p.v.every((v) => Math.abs(v) < 40)); assert.ok(p.x.every((x) => x >= box.x - 1 && x <= box.x + box.w + 1)); });
test("a hand says how many calls it holds", () => { assert.deepEqual(T.inHand(10, 100, 2, 199), ["20", "calls"]); assert.deepEqual(T.inHand(100, 100, 2, 199), ["All 199", "calls"]); assert.deepEqual(T.inHand(1, 9, 1, 9), ["1", "call"]); });
test("more calls play a higher note, on one scale", () => { assert.ok(pitch(5) / pitch(0) === 2 && pitch(-5) * 2 === pitch(0)); assert.equal(step(0, 50), 0); assert.equal(step(50, 50), 11); assert.ok(step(5, 50) < step(20, 50)); });

test("a finger scrolls when it goes up or down, takes hold when it goes sideways, and gathers when it waits", async () => {
  const on = {}, did = [], was = globalThis.addEventListener; globalThis.addEventListener = (type, f) => (on[type] = f);
  try {
    const tool = { move: () => did.push("move"), drop: () => did.push("drop") }, dots = { offset: 0, still: { matches: false }, wake() {}, hold: () => (did.push("hold"), true), letGo: () => did.push("let go") };
    const hand = hands(dots, { toy: () => ({ grab: () => (did.push("grab"), tool) }) }), target = { closest: () => null, setPointerCapture() {} };
    const at = (type, x, y, pointerType = "touch") => on[type]({ pointerId: 1, isPrimary: true, button: 0, pointerType, clientX: x, clientY: y, target }), stopped = () => { let stop = false; on.touchmove({ preventDefault: () => (stop = true) }); return stop; };
    const go = (x, y, kind) => { did.length = 0; at("pointerdown", 100, 400, kind); at("pointermove", x, y, kind); const held = hand.busy, stop = stopped(); at("pointerup", x, y, kind); return [held, stop, did.join(" ")]; };
    assert.deepEqual(go(104, 360), [false, false, ""], "up: the page scrolls");
    assert.deepEqual(go(140, 404), [true, true, "grab move drop"], "sideways: the toy moves and the page stays");
    assert.deepEqual(go(104, 360, "mouse"), [true, true, "grab move drop"], "a mouse can take it any way");
    did.length = 0; at("pointerdown", 100, 400); await new Promise((r) => setTimeout(r, 320)); at("pointermove", 100, 330); assert.equal(stopped(), true); at("pointerup", 100, 330); assert.deepEqual(did, ["hold", "hold", "let go"], "after a wait it holds the dots, whichever way it goes");
    did.length = 0; at("pointerdown", 100, 400); hand.leave(); await new Promise((r) => setTimeout(r, 320)); at("pointerup", 100, 400); assert.deepEqual(did, [], "turning the page gathers nothing");
  } finally { globalThis.addEventListener = was; }
});

test("every toy that answers to a passing mouse can be heard", () => {
  const n = 2000, toys = {
    total: T.centrifuge({ ...L.emblem(n, box, 100), big: 1.9 }, n, box), apps: T.whirl(L.twister(n, box, [60, 30, 9, 1]), n, () => null), river: T.currents(L.river(n, box, { rows: [{ n: [40, 0, 3, 9] }, { n: [1, 0, 30, 2] }], rest: [2, 0, 0, 5], lead: [0, -1, 1, 0] }), n),
    maker: tree(n, box, [15, 11, 2].map((m) => ({ name: "one", l: Array.from({ length: m }, (_, i) => ({ g: i % 2, hot: true, d: `2026-0${1 + (i % 9)}-10` })) })), 2), servers: T.balls(L.clusters(n, box, [50, 20, 10, 5, 5, 1, 1]), n, { plates: {}, walls: () => ({ x: 0, y: 0, w: 1440, h: 900 }), open() {} }),
  };
  for (const [name, t] of Object.entries(toys)) { const k = kit(), D = {}, toy = t.toy(k); run(t, 1, D); brush(t, toy, [box.x + 40, box.y + 60], [box.x + box.w - 40, box.y + 120], 1800, D); brush(t, toy, [box.x + 300, box.y + 60], [box.x + 320, box.y + box.h - 60], 1800, D); run(t, 1, D); assert.ok(k.notes.length, `${name} stays silent`); assert.ok(k.notes.every((f) => Number.isFinite(f) && f > 0), `${name} plays notes that exist`); }
});

test("a twister has a band for each agent, the biggest on top, and hangs straight again after a whip", () => {
  const n = 6000, p = L.twister(n, box, [600, 300, 90, 9, 1]), t = T.whirl(p, n, (g) => ({ g })), toy = t.toy(kit()); for (let g = 1; g < 5; g++) assert.ok(p.bands[g].from > p.bands[g - 1].to && p.bands[g].to - p.bands[g].from > 0.02);
  for (let g = 0; g < 5; g++) assert.equal(t.at(box.x + box.w / 2 + t.lean((p.bands[g].from + p.bands[g].to) / 2), p.top + p.tall * ((p.bands[g].from + p.bands[g].to) / 2))?.g, g);
  const off = () => Math.max(...Array.from({ length: n }, (_, i) => Math.abs(t.x[i] - box.x - box.w / 2))), g = toy.grab(box.x + box.w / 2, p.top + p.tall * 0.7); assert.ok(g); for (let i = 0; i < 20; i++) { g.move(box.x + box.w / 2 - i * 15, 0, F); run(t, F); } assert.ok(t.lean(0.7) < -150); g.drop(-3000); run(t, 14); assert.ok(Math.abs(t.lean(0.7)) < p.R * 0.24); assert.ok(off() < p.R * 1.75); assert.ok(t.state.open < 0.02);
  assert.equal(toy.grab(box.x + box.w - 2, p.top + p.tall), null);
});

test("the logo keeps every dot on its lines while they run, and as many bright ones as there should be", () => {
  // The three lines of the official drawing, as rough points on its square of 180.
  const near = (x, y) => { const at = (a, b, c, d) => { const l = (c - a) ** 2 + (d - b) ** 2, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l)); return Math.hypot(x - a - (c - a) * t, y - b - (d - b) * t); }; return Math.min(at(23.6, 85.25, 86.2, 22.65), Math.abs(Math.hypot(x - 101.85, y - 38.3) - 22.1), at(117.5, 53.95, 70.2, 101.2), Math.abs(Math.hypot(x - 133.2, y - 69.6) - 22.1), at(149.1, 85.6, 92.5, 142.2), Math.abs(Math.hypot(x - 97.7, y - 147.4) - 7.4), at(92.5, 152.6, 104.1, 164.3), at(101.85, 38.3, 55.55, 84.6), Math.abs(Math.hypot(x - 71.2, y - 100.25) - 22.1), at(86.85, 115.9, 133.15, 69.6)); };
  for (const n of [40, 300, 2200, 30000]) {
    const p = L.logo(n, box, Math.floor(n / 5)), k = Math.min(box.w / 143.08, box.h / 159.15), x0 = box.x + (box.w - 143.08 * k) / 2 - 18.07 * k, y0 = box.y + (box.h - 159.15 * k) / 2 - 10.64 * k, on = () => { for (let i = 0; i < n; i++) assert.ok(near((p.x[i] - x0) / k, (p.y[i] - y0) / k) < 6.6, `dot ${i} of ${n} is off the logo`); };
    on(); for (let i = 0; i < 400; i++) p.step(F, p); on(); const hot = p.hot.reduce((a, b) => a + b, 0) / n; assert.ok(Math.abs(hot - 0.2) < 0.04, `${hot} bright`); assert.ok(p.beads <= n && new Set(p.bead).size === p.beads);
  }
});

test("the logo is made of whole particles that stay where they are, and holds every call", () => {
  for (const n of [700, 900, 1450, 5200, 30840]) {
    const hot = Math.round(n / 20), p = L.emblem(n, box, hot), D = {}, x0 = p.x.slice(), y0 = p.y.slice(), s0 = p.s.slice(), count = Math.min(n, L.PARTICLES); assert.equal(p.beads, count); assert.ok(Math.abs(p.many * count - n) < 1e-6);
    assert.equal(p.hot.reduce((a, b) => a + b, 0), hot, "as many red dots as errors"); assert.ok(Math.abs(p.hot.slice(0, count).reduce((a, b) => a + b, 0) / count - 0.05) < 0.01, "and as large a part of the particles");
    for (let i = 0; i < n; i++) i < count ? assert.ok(p.s[i] >= 0.7 && p.s[i] <= 1, `particle ${i} is ${p.s[i]}`) : assert.equal(p.s[i], 0);
    let close = 1e9; for (let i = 0; i < Math.min(count, 400); i++) for (let j = 0; j < i; j++) close = Math.min(close, Math.hypot(x0[i] - x0[j], y0[i] - y0[j]) - p.r * (p.s[i] + p.s[j])); assert.ok(close > 0, `particles overlap by ${-close}`);
    for (let i = 0; i < 1200; i++) p.step(F, p, D); assert.deepEqual(p.s, s0, "none should come or go"); assert.ok(p.x.every((x, i) => Math.hypot(x - x0[i], p.y[i] - y0[i]) < p.r * 0.3), "they should only float around their places");
  }
});
