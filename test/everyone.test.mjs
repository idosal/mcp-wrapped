// One page compared with all the shared ones.
import test from "node:test";
import assert from "node:assert/strict";
import { against, rank } from "../page/src/crowd.js";
import { bands } from "../page/src/everyone.js";
import { sample } from "../page/src/sample.js";
import { ENOUGH, mark, rough, totals } from "../page/src/totals.js";

const s = sample(2026), one = mark(s), spread = [10, 25, 50, 75, 90], many = (change = () => ({}), n = 40) => totals(Array.from({ length: n }, (_, i) => ({ ...one, ...change(i) })), 2026);

test("the rank is exact on the known points, and stays between them elsewhere", () => {
  const l = [10, 100, 1000, 10000, 100000]; l.forEach((v, i) => assert.equal(rank(v, l), spread[i])); assert.equal(rank(1, l), 5); assert.equal(rank(1e6, l), 95);
  let was = 0; for (let v = 1; v < 2e5; v = Math.ceil(v * 1.3)) { const r = rank(v, l); assert.ok(r >= was && r >= 5 && r <= 95, `${v}: ${r}`); was = r; } assert.equal(rank(7, [7, 7, 7, 7, 7]), 50); assert.equal(rank(3, [1, 3, 3, 3, 9]), 50);
});
test("more, fewer and the middle each say so", () => {
  const top = against(s, many((i) => ({ c: 1 + i }))); assert.equal(top.rows[0].text, "More calls than 90% of people"); assert.equal(top.big, "90%"); assert.equal(top.say.top, "More calls than 90% of people");
  const low = against(s, many((i) => ({ c: s.calls * (2 + i), s: s.serverCount + 5 + i, t: s.tools + 5 + i, d: s.activeDays + 5 + i }))); assert.equal(low.rows[0].text, "Fewer calls than 90% of people"); assert.equal(low.say.top, "A quieter year than most"); assert.equal(low.big, null);
  const same = against(s, many()); assert.equal(same.say.top, "About as many calls as most people"); assert.equal(same.rows[0].usual, rough(s.calls)); assert.deepEqual([0, 7, 42, 365, 8412, 62068].map(rough), [0, 7, 42, 360, 8400, 62000]); assert.match(same.say.type, /^100% of them are The /);
});
test("too few pages, another year and made-up totals give nothing", () => {
  assert.equal(against(s, many(undefined, ENOUGH - 1)), null); assert.equal(against(s, many(undefined, ENOUGH)).pages, ENOUGH); assert.equal(against({ ...s, year: 2025 }, many()), null); for (const t of [null, {}, { ...many(), pages: "x" }]) assert.equal(against(s, t), null);
});
test("only well-known servers are named, and yours are the lit ones", () => {
  const known = s.servers.find((x) => x.s).s, c = against(s, { ...many((i) => ({ b: i % 2 ? [known, "sentry"] : ["sentry"] })), }); assert.deepEqual(c.servers.map((x) => [x.s, x.p, x.mine]), [["sentry", 1, s.servers.some((x) => x.s === "sentry")], [known, 0.5, true]]);
  const evil = many(); evil.servers = [["<b>x</b>", 40]]; assert.deepEqual(against(s, evil).servers, []); assert.equal(against({ ...s, servers: [{ s: null, n: s.calls }] }, many()).say.servers, "None of your top servers are common ones");
});
test("every dot is in its band, and the lit part is as long as the rank", () => {
  for (const box of [{ x: 10, y: 20, w: 700, h: 600 }, { x: 0, y: 0, w: 340, h: 380 }]) { const parts = [0.05, 0.5, 0.7, 0.95], q = bands(7000, box, parts); assert.ok(q.r >= 0.45); const lit = [0, 0, 0, 0], all = [0, 0, 0, 0];
    for (let i = 0; i < 7000; i++) { const g = q.grp[i], o = q.rows[g]; assert.ok(q.x[i] >= box.x && q.x[i] <= box.x + box.w && q.y[i] >= o.y && q.y[i] <= o.y + o.h); all[g]++; lit[g] += q.hot[i]; } parts.forEach((p, g) => assert.ok(Math.abs(lit[g] / all[g] - p) < 0.02, `${lit[g] / all[g]} for ${p}`)); }
});
