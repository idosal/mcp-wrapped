import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../page/src/sample.js";
import { cardNumbers, compare } from "../page/src/pairing.js";
import { between, fromTo, mirror, twoDays } from "../page/src/duo.js";
import { meet } from "../page/src/moves.js";
import * as L from "../page/src/layouts.js";
import { check } from "../page/src/payload.js";
import { startSite } from "./server.mjs";

const at = (o) => Array.from({ length: 24 }, (_, h) => o[h] ?? 0), one = sample(2026);
/** A small page with everything that a comparison reads. */
const page = (o = {}) => ({ ...one, calls: 100, failed: 0, sessions: 4, tools: 5, serverCount: 3, activeDays: 2, streak: 2, once: 0, from: "2026-05-01", to: "2026-05-10", agents: ["claude-code"], contributor: false, servers: [{ s: "github", n: 60 }, { s: "linear", n: 30 }, { s: null, n: 10 }], days: [50, 0, 0, 0, 0, 0, 0, 0, 0, 50], hours: at({ 9: 100 }), actions: [{ a: "look", n: 100 }], busiest: { d: "2026-05-01", n: 50 }, features: [], apps: 0, first: { s: "github", d: "2026-05-01" }, newest: { s: "linear", d: "2026-05-10" }, pair: null, ...o });
const texts = (c) => [...Object.values(c.say), ...cardNumbers(c).flat()].join(" ");

test("only two pages with everything in common are 100% alike", () => {
  const open = page({ servers: [{ s: "github", n: 60 }, { s: "linear", n: 40 }] }); assert.equal(compare(open, open).alike, 100);
  const c = compare(one, one); assert.ok(c.alike < 100, "nobody knows whether two private servers are the same"); assert.deepEqual(c.only, [[], []]); assert.notEqual(c.names[0], c.names[1]); assert.equal(c.days.both, one.activeDays);
  const near = compare(page(), page({ servers: [{ s: "github", n: 60 }, { s: "linear", n: 29 }, { s: null, n: 11 }] })); assert.equal(near.alike, 96);
});
test("each overlap is what both have, and the total is their average", () => {
  const c = compare(page(), page({ calls: 200, servers: [{ s: "github", n: 40 }, { s: "figma", n: 100 }, { s: null, n: 60 }], hours: at({ 9: 100, 14: 100 }), actions: [{ a: "look", n: 50 }, { a: "run", n: 150 }] }));
  assert.deepEqual([c.same.servers, c.same.hours, c.same.kinds].map((v) => +v.toFixed(4)), [0.2, 0.5, 0.25]); assert.equal(c.alike, 32);
  assert.deepEqual(c.common.map((x) => [x.s, ...x.p]), [["github", 0.6, 0.2]]); assert.deepEqual(c.only.map((l) => l.map((x) => x.s)), [["linear"], ["figma"]]); assert.deepEqual(c.rest.map((v) => +v.toFixed(3)), [0.1, 0.3]);
  assert.match(c.say.why, /20% for servers, 50% for hours and 25% for kinds of calls/); assert.equal(c.say.servers, "Both use GitHub"); assert.match(c.say.calls, / made twice as many calls$/);
});
test("private servers are never shared, even when both have some", () => {
  const hidden = { servers: [{ s: null, n: 70 }, { s: null, n: 30 }] }, c = compare(page(hidden), page(hidden), true); assert.equal(c.same.servers, 0); assert.deepEqual(c.common, []); assert.deepEqual(c.rest, [1, 1]); assert.equal(c.say.servers, "None of your top servers match"); assert.equal(c.say.top, "");
  assert.ok(!cardNumbers(c).some(([, t]) => /server/.test(t)));
});
test("days only count where both pages have them", () => {
  const c = compare(page(), page({ from: "2026-05-10", to: "2026-05-12", days: [20, 30, 50] })); assert.equal(c.days, null, "one day in common isn't a stretch");
  const d = compare(page(), page({ from: "2026-05-08", to: "2026-05-12", days: [10, 0, 20, 0, 70] }), true); assert.equal(d.days.both, 1); assert.deepEqual(d.days.rows.map((r) => r.length), [12, 12]); assert.deepEqual(d.days.best.n, [50, 20]); assert.equal(d.say.days, "You both used MCP on 10 May"); assert.equal(d.say.best, "That day had 50 calls of yours and 20 of theirs.");
  const never = compare(page(), page({ days: [0, 50, 0, 0, 0, 0, 0, 0, 50, 0] })); assert.equal(never.say.days, "Never on the same day"); assert.equal(never.say.best, ""); assert.ok(!cardNumbers(never).some(([, t]) => /day/.test(t)));
  assert.equal(compare(page(), page({ year: 2025, from: "2025-05-01", to: "2025-05-10" })).days, null);
});
test("a page without hours is compared by the rest", () => {
  const c = compare(page(), page({ hours: at({}) })); assert.equal(c.hours, null); assert.equal(c.same.hours, null); assert.match(c.say.why, /average of two overlaps/); assert.equal(c.say.hours, undefined); assert.equal(c.alike, 95);
});
test("the night is only mentioned when both were up", () => {
  assert.equal(compare(page({ hours: at({ 2: 30, 9: 70 }) }), page(), true).say.night, ""); assert.equal(compare(page({ hours: at({ 2: 30, 9: 70 }) }), page({ hours: at({ 3: 10, 9: 90 }) }), true).say.night, "Between midnight and 6 am: 30% of your calls and 10% of theirs.");
});
test("the first servers are only named when both are well known", () => {
  const with_ = (x, from) => page({ from, days: Array(Math.round((Date.parse("2026-05-10") - Date.parse(from)) / 864e5) + 1).fill(0), first: { s: x, d: from } }), say = (x, y, you, from = "2026-01-02") => compare(with_(x, "2026-01-02"), with_(y, from), you).say.first;
  assert.equal(say("github", "linear", true, "2026-05-01"), "Your first server was GitHub, and theirs was Linear, as far back as these pages go.");
  assert.equal(say("github", "linear", true), "Your first server was GitHub, and theirs was Linear."); assert.equal(say("github", "github", true), "GitHub was the first server called by both."); assert.match(say("github", "linear"), /'s first server was GitHub, and the .*'s was Linear\.$/); for (const x of [say("github", null, true), say(null, "github"), say(null, null, true)]) assert.equal(x, "");
});
test("the same kinds of work means that nearly all of it is", () => {
  const rest = ["search", "drive", "run", "make", "change", "remove", "talk"], b = page({ calls: 10000, actions: [{ a: "look", n: 6640 }, ...rest.map((k) => ({ a: k, n: 480 }))] }), a = page({ calls: 10000, actions: [{ a: "look", n: 10000 }] });
  assert.match(compare(a, b, true).say.kinds, /^Your agents read more, theirs \w+/); assert.match(compare(b, a, true).say.kinds, /, theirs read more$/);
  const near = page({ actions: [{ a: "look", n: 97 }, { a: "run", n: 3 }] }); assert.equal(compare(page(), near, true).say.kinds, "Your agents both do the same kinds of work");
});
test("an hour that is the busiest of both is the one that counts", () => {
  const a = page({ calls: 2, hours: at({ 2: 1, 6: 1 }) }), b = page({ calls: 3, hours: at({ 6: 3 }) }); assert.equal(compare(a, b, true).say.hours, "You both peak at 6 am"); assert.equal(compare(b, a, true).say.hours, "You both peak at 6 am");
  assert.equal(compare(a, page({ hours: at({ 9: 100 }) }), true).say.hours, "You peak at 2 am, they peak at 9 am");
});
test("the same facts are told from either side", () => {
  const big = page({ calls: 1000, servers: [{ s: "github", n: 600 }, { s: "linear", n: 400 }], hours: at({ 9: 1000 }), actions: [{ a: "run", n: 1000 }], days: [500, 0, 0, 0, 0, 0, 0, 0, 0, 500] }), x = compare(page(), big, true), y = compare(big, page(), true); assert.equal(x.alike, y.alike); assert.equal(x.say.calls, "They made 10 times as many calls"); assert.equal(y.say.calls, "You made 10 times as many calls"); assert.equal(x.say.kinds, "Your agents read more, theirs run things more"); assert.equal(y.say.kinds, "Your agents run things more, theirs read more");
  for (const c of [x, y, compare(big, page()), compare(one, page()), compare(page(), one, true)]) assert.ok(!/undefined|NaN|null|Infinity|\[object/.test(texts(c)), texts(c));
  assert.ok(!/\b(you|your|yours)\b/i.test(texts(compare(big, page()))), "somebody else's comparison isn't addressed to its reader");
});

const box = { x: 40, y: 60, w: 700, h: 500 }, phone = { x: 20, y: 220, w: 350, h: 420 }, c = compare(one, page(), true), N = [2, 40, 900, 9000], inside = (p, b, slack, what) => p.x.forEach((x, i) => assert.ok(x > b.x - slack && x < b.x + b.w + slack && p.y[i] > b.y - slack && p.y[i] < b.y + b.h + slack, `${what}: dot ${i} at ${x}, ${p.y[i]}`));
const balls = [...c.common.map((x) => ({ side: 0, p: x.p })), ...c.only[0].map((x) => ({ side: -1, p: [x.p, 0] })), ...c.only[1].map((x) => ({ side: 1, p: [0, x.p] })), { side: -1, p: [c.rest[0], 0] }, { side: 1, p: [0, c.rest[1]] }].map((x) => ({ ...x, v: x.p[0] + x.p[1], part: x.p[0] / (x.p[0] + x.p[1]) })).sort((a, b) => b.v - a.v);
test("servers of both stand between those of each, and none covers another", () => {
  for (const b of [box, phone]) for (const n of N) {
    const p = between(n, b, balls), axis = p.flat ? "x" : "y", mid = (s) => { const l = p.circles.filter((o) => balls[o.i].side === s); return l.reduce((t, o) => t + o[axis] * o.r ** 2, 0) / l.reduce((t, o) => t + o.r ** 2, 0); }; assert.equal(p.x.length, n); inside(p, b, 3, "servers"); assert.ok(mid(-1) < mid(0) && mid(0) < mid(1), "the sides are mixed up");
    p.circles.forEach((q, i) => p.circles.slice(i + 1).forEach((o) => assert.ok(Math.hypot(q.x - o.x, q.y - o.y) > (q.r + o.r) * 0.985, "two servers overlap")));
    if (n >= 900) { const ours = p.hot.reduce((t, v) => t + v, 0) / n; assert.ok(Math.abs(ours - 0.5) < 0.02, `one of them got ${ours} of the dots`); }
  }
});
test("a lone server, or none in common, still makes a picture", () => { for (const l of [[{ side: 0, p: [1, 1], v: 2, part: 0.5 }], [{ side: -1, p: [1, 0], v: 1, part: 1 }, { side: 1, p: [0, 1], v: 1, part: 0 }]]) for (const n of N) { const p = between(n, box, l); inside(p, box, 3, "few servers"); assert.equal(p.hot.reduce((t, v) => t + v, 0), n / 2); } });
test("the clock gives both the same number of dots, side by side", () => {
  for (const b of [box, phone]) for (const n of N) { const p = twoDays(n, b, c.hours); inside(p, b, 14, "clock"); assert.ok(p.grp.every((g) => g >= 0 && g < 24)); if (n >= 900) assert.ok(Math.abs(p.hot.reduce((t, v) => t + v, 0) / n - 0.5) < 0.02); }
});
test("the river turns from one person's color to the other's", () => {
  for (const n of N) { const p = fromTo(n, box, c.kinds); p.x.forEach((x, i) => { assert.ok(Number.isFinite(x) && Number.isFinite(p.y[i])); if (x < p.left + p.wide * 0.4) assert.equal(p.hot[i], 1); if (x > p.left + p.wide * 0.6) assert.equal(p.hot[i], 0); }); }
});
test("one's days stand on the line and the other's hang from it", () => {
  for (const b of [box, phone]) for (const n of N) { const weeks = c.days.rows.map((r) => { const o = Array(Math.ceil(r.length / 7)).fill(0); r.forEach((v, i) => (o[Math.floor(i / 7)] += v)); return o; }), p = mirror(n, b, weeks, 3); inside(p, b, 3, "days"); p.hot.forEach((h, i) => assert.ok(h ? p.y[i] < p.line : p.y[i] > p.line)); assert.ok(Math.abs(p.hot.reduce((t, v) => t + v, 0) - n / 2) <= 0.5); }
});
test("both clouds meet, and every dot ends in its place", () => {
  for (const n of [2, 300, 5000]) for (const first of [true, false]) {
    const f = () => new Float32Array(n), D = { n, w: 1200, hgt: 800, x: f(), y: f(), h: f(), s: new Float32Array(n).fill(1), r: 2, t: null }, raw = { ...L.disc(n, box), hot: Float32Array.from({ length: n }, (_, i) => (i < n / 3 ? 1 : 0)) }, m = meet(D, raw, { first }); for (let t = 0; t < m.dur; t += 0.05) { m.frame(t); assert.ok(D.x.every(Number.isFinite) && D.y.every(Number.isFinite)); }
    m.frame(m.dur); D.x.forEach((x, i) => assert.ok(Math.abs(x - m.T.x[i]) < 0.5 && Math.abs(D.y[i] - m.T.y[i]) < 0.5 && Math.abs(D.h[i] - m.T.hot[i]) < 0.01, `dot ${i} isn't home`));
  }
});

const site = await startSite(), { origin } = site; test.after(() => site.stop());
const post = async (body) => { const r = await fetch(`${origin}/api/wrapped`, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) }); assert.equal(r.status, 201, await r.clone().text()); return r.json(); };
const data = (html) => JSON.parse(html.match(/type="application\/json">(.*?)<\/script>/s)[1]), get = (p, o) => fetch(origin + p, o);
test("two published pages have a comparison, until one of them is deleted", async () => {
  const mine = page(); assert.ok(check(mine).ok, JSON.stringify(check(mine))); const a = await post(one), b = await post(mine), path = `/w/${a.id}/with/${b.id}`, r = await get(path), html = await r.text(); assert.equal(r.status, 200); assert.equal(r.headers.get("x-robots-tag"), "noindex");
  assert.deepEqual(data(html), { a: { id: a.id, share: one }, b: { id: b.id, share: check(mine).share } }); assert.ok(!html.includes(a.key) && !html.includes(b.key)); assert.match(html, new RegExp(`<title>${compare(one, mine).alike}% alike: `)); assert.ok(html.includes(`${origin}/og/${a.id}/${b.id}.png`));
  for (let i = 0; i < 2; i++) { const og = await get(`/og/${a.id}/${b.id}.png`), buf = Buffer.from(await og.arrayBuffer()); assert.equal(og.status, 200); assert.equal(og.headers.get("content-type"), "image/png"); assert.deepEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], [1200, 630]); }
  // The other one's numbers never come here: the page only says whose comparison it is.
  const half = await get(`/w/${a.id}/with`); assert.equal(half.status, 200); assert.deepEqual(data(await half.text()), { a: { id: a.id, share: one }, b: null });
  const same = await get(`/w/${a.id}/with/${a.id}`, { redirect: "manual" }); assert.equal(same.status, 302); assert.equal(same.headers.get("location"), `/w/${a.id}`);
  assert.equal((await get(`/w/${a.id}/with/aaaaaaaaaaaa`)).status, 404); assert.equal((await get("/w/aaaaaaaaaaaa/with")).status, 404);
  assert.equal((await get(`/api/wrapped/${b.id}`, { method: "DELETE", headers: { authorization: `Bearer ${b.key}` } })).status, 200);
  for (const p of [path, `/w/${b.id}/with/${a.id}`, `/og/${a.id}/${b.id}.png`]) assert.equal((await get(p)).status, 404, p); assert.equal((await get(`/w/${a.id}`)).status, 200);
});
