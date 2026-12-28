// What the page says about the numbers has to be true for a year, a month and a day.
import test from "node:test";
import assert from "node:assert/strict";
import { COLORS, SETS, archetype, headline, longestRun, nextSet, period, portion, weekend } from "../page/src/story.js";
import { sample } from "../page/src/sample.js";

const over = (from, to) => period({ year: 2026, from, to });
test("a year is only called a year when it is one", () => {
  const p = over("2026-01-09", "2026-12-24"); assert.ok(p.whole && !p.short && !p.late); assert.equal(p.title, "2026 in MCP"); assert.equal(p.stamp, "2026 in MCP"); assert.equal(p.big, "2026");
  const late = over("2026-02-03", "2026-12-22"); assert.ok(!late.whole && !late.short && late.late); assert.equal(late.title, "2026 in MCP"); assert.equal(late.stamp, "3 Feb to 22 Dec 2026");
});
test("a few weeks are called by their days", () => {
  const p = over("2026-11-27", "2026-12-24"); assert.ok(p.short); assert.equal(p.title, "28 days in MCP"); assert.equal(p.titled, "28 days in MCP"); assert.equal(p.big, "28"); assert.equal(p.stamp, "27 Nov to 24 Dec 2026");
  const one = over("2026-12-24", "2026-12-24"); assert.equal(one.title, "day in MCP"); assert.equal(one.titled, "a day in MCP"); assert.equal(one.stamp, "24 Dec 2026");
  const early = over("2026-01-02", "2026-02-10"); assert.ok(early.short && !early.late); assert.equal(early.title, "40 days in MCP");
});
test("a part is put in words only when it is close to them", () => { for (const [a, want] of [[50, "half"], [49, "almost half"], [51, "over half"], [25, "a quarter"], [23.8, "almost a quarter"], [33.3, "a third"], [20, "a fifth"], [62, "62%"], [15, "15%"], [0.4, "under 1%"]]) assert.equal(portion(a, 100), want); });
test("the longest run of days", () => { assert.deepEqual(longestRun([1, 1, 0, 2, 3, 4, 0, 1]), [3, 5]); assert.deepEqual(longestRun([5]), [0, 0]); assert.deepEqual(longestRun([0, 1, 1]), [1, 2]); });
test("a headline takes the unusual fact, and the plain one when there is none", () => {
  const hours = (night, day) => Array.from({ length: 24 }, (_, h) => (h < 6 ? night : h === 16 ? day + 1 : day));
  assert.equal(headline.clock({ hours: hours(20, 20) }).text, "A quarter of the calls came after midnight"); assert.equal(headline.clock({ hours: hours(1, 20) }).text, "The rush hour is 4 pm"); assert.equal(headline.clock({ hours: [3, ...Array(23).fill(0)] }).text, "The rush hour is midnight");
  const busiest = { d: "2026-10-09", n: 200 }; assert.equal(headline.year({ calls: 6000, streak: 92, busiest }).text, "92 days without a day off"); assert.equal(headline.year({ calls: 400, streak: 9, busiest }).text, "The biggest day was 9 October"); assert.equal(headline.year({ calls: 6000, streak: 4, busiest }).text, "The biggest day was 9 October");
  const a = (n) => ({ label: "Claude Code", n }), b = (n) => ({ label: "Codex", n }); assert.deepEqual(headline.agents([a(520), b(480)], 1000), { text: "Claude Code just beat Codex", close: 40 }); assert.equal(headline.agents([a(500), b(500)], 1000).text, "Claude Code made 50% of the calls"); assert.equal(headline.agents([a(900), b(100)], 1000).text, "Claude Code made 90% of the calls");
  assert.equal(headline.servers({ serverCount: 14, calls: 1000 }, { label: "GitHub", n: 620 }).text, "GitHub took 62% of the calls"); assert.equal(headline.servers({ serverCount: 14, calls: 1000 }, null).text, "14 servers answered"); assert.equal(headline.servers({ serverCount: 14, calls: 1000 }, { label: "GitHub", n: 300 }).text, "14 servers answered");
});
test("who led when", () => {
  const r = (lead, by = "month", steps = ["2026-08", "2026-09", "2026-10", "2026-11"]) => headline.race({ by, steps, rows: [{ label: "GitHub" }, { label: "PostHog" }], lead });
  assert.equal(r([0, 0, -1, 0]), "GitHub was your top server throughout"); assert.equal(r([0, -1, 1, 1]), "PostHog became your top server in October"); assert.equal(r([0, 1, 0, 0]), "Your top server changed twice"); assert.equal(r([0, 1, 0, 1]), "Your top server changed 3 times"); assert.equal(r([0, 1, 1], "week", ["2026-11-27", "2026-12-04", "2026-12-11"]), "PostHog became your top server in the week of 4 December");
});
test("every chapter goes through all the colors, without matching the ones beside it, and all of them can be read", () => {
  const light = (rgb) => { const [r, g, b] = rgb.match(/\w\w/g).map((h) => { const v = parseInt(h, 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, apart = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const id of Object.keys(COLORS)) { const near = ["year", "clock"].filter((o) => o !== id), seen = new Set(); let now = id; for (let i = 0; i < 20; i++) { const was = now; now = nextSet(id, now, near); assert.notEqual(now, was); assert.ok(!near.includes(now)); seen.add(now); } assert.ok(seen.size >= SETS.length - 3, id); }
  for (const id of SETS) { const c = COLORS[id]; assert.ok(apart(c.text, c.ground) >= 4.5, `${id} text ${apart(c.text, c.ground)}`); }
});
test("weekends are only worth a word when they are unusual", () => { const from = "2026-01-05", days = (work, off) => Array.from({ length: 70 }, (_, i) => (i % 7 > 4 ? off : work)), of = (d) => weekend({ from, days: d, calls: d.reduce((a, b) => a + b) }); assert.equal(of(days(10, 10)), null); assert.equal(of(days(10, 0)), 0); assert.ok(of(days(10, 30)) > 0.5); assert.equal(weekend({ from, days: [0, 0, 0, 0, 0, 9], calls: 9 }), null); });
test("many MCP Apps, or work on MCP itself, can be what somebody is known for", () => {
  const s = sample(2026), apps = (n, used) => ({ ...s, apps: n, features: [{ f: "apps", n: used }] }), type = (o) => archetype(o).name;
  assert.deepEqual(archetype(apps(13, 940)), { name: "The App Fan", why: "Used 13 MCP Apps, 940 times." }); assert.equal(type(apps(3, 4000)), "The App Fan", "a few, all the time"); assert.notEqual(type(apps(1, 8000)), "The App Fan", "one app is a server like any other"); assert.notEqual(type(apps(2, 30)), "The App Fan", "two, now and then");
  assert.deepEqual(archetype({ ...s, contributor: true }), { name: "The Contributor", why: "Contributed to MCP's own repositories in 2026." }); assert.equal(type({ ...apps(13, 940), contributor: true }), "The Contributor");
  assert.equal(type({ ...s, contributor: true, serverCount: 94 }), "The Collector", "something that extreme still wins"); assert.equal(type({ ...s, contributor: true, calls: 12 }), "The Contributor", "nobody who works on MCP is new to it"); assert.equal(type({ ...apps(4, 9), calls: 12 }), "The Newcomer");
});
test("each type is for what is unusual, given how many servers and days there were", () => {
  const spread = Array.from({ length: 24 }, (_, h) => (h > 8 && h < 18 ? 100 : 0)), s = (o = {}) => ({ ...sample(2026), calls: 900, from: "2026-05-01", to: "2026-05-30", serverCount: 3, activeDays: 14, servers: [{ s: "github", n: 500 }], hours: spread, busiest: { d: "2026-05-04", n: 130 }, actions: [{ a: "run", n: 700 }, { a: "look", n: 200 }], features: [], apps: 0, contributor: false, ...o }), type = (o) => archetype(s(o)).name.slice(4), first = (n) => ({ servers: [{ s: "github", n }] });
  assert.equal(type({ serverCount: 9, ...first(720) }), "Loyalist"); assert.notEqual(type({ serverCount: 2, ...first(720), activeDays: 27 }), "Loyalist", "80% is nothing special with two servers"); assert.equal(type({ serverCount: 2, ...first(895) }), "Loyalist");
  assert.equal(type({ serverCount: 9 }), "Collector"); assert.equal(type({ activeDays: 28 }), "Regular"); assert.equal(type({ busiest: { d: "2026-05-04", n: 500 } }), "Sprinter"); 
  const half = { busiest: { d: "2026-05-04", n: 500 }, actions: [{ a: "run", n: 450 }, { a: "look", n: 450 }] }; assert.equal(type(half), "Sprinter"); assert.equal(type({ ...half, activeDays: 4 }), "Researcher", "half of it on one of four days is nothing special");
  assert.equal(type({ actions: [{ a: "run", n: 720 }, { a: "make", n: 180 }] }), "Maker"); assert.equal(type({ actions: [{ a: "run", n: 300 }, { a: "search", n: 600 }] }), "Researcher"); assert.equal(type({ actions: [{ a: "run", n: 300 }, { a: "drive", n: 600 }] }), "Driver"); assert.equal(type({ hours: Object.assign([...spread], { 2: 350 }) }), "Night Shift");
});
test("nobody is left without a type", () => {
  for (let calls = 1; calls < 400; calls += 7) for (const days of [1, 2, 5, 9, 13, 14, 60]) for (const servers of [1, 2, 3, 5, 8]) {
    const n = Math.ceil(calls / servers), used = Math.min(days, calls), to = new Date(Date.parse("2026-03-01") + (days - 1) * 864e5).toISOString().slice(0, 10), t = archetype({ ...sample(2026), calls, from: "2026-03-01", to, serverCount: servers, activeDays: used, servers: [{ s: null, n }], hours: Array(24).fill(0), busiest: { d: "2026-03-01", n: Math.ceil(calls / used) }, actions: [{ a: "run", n: calls }], features: [], apps: 0, contributor: false });
    assert.match(t.name, /^The [A-Z]/); assert.ok(t.why && !/undefined|NaN/.test(t.why), t.why);
  }
});
test("the title on the card fits a few weeks too", () => { const s = { ...sample(2026), from: "2026-11-27", to: "2026-12-24", serverCount: 60, activeDays: 20 }; assert.equal(archetype(s).why, "60 different servers answered your agents in 28 days."); assert.match(archetype({ ...s, from: "2026-01-02" }).why, /this year\.$/); });
