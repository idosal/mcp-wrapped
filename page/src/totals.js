// What all shared pages of a year have in common, and a page's numbers in words. The website counts with this, and the plugin's
// server reads the answer with it. Like a shared page, it has numbers, dates and names from the public lists, and no other text.
import { ACTIONS, FEATURES, FEATURE_TEXT, LABELS } from "../../plugin/scripts/catalog.mjs";
import { KINDS } from "./pairing.js";
import { AGENTS, archetype, serverName } from "./story.js";

/** Fewer pages than this say too much about each of them. A name is only listed when a few pages have it. */
export const ENOUGH = 5, FEW = 5;
/** Rounded down to two digits, so that the totals of a few pages don't have the exact numbers of any. */
export const rough = (v) => { const step = 10 ** Math.max(0, String(v).length - 2); return Math.floor(v / step) * step; };
export const POINTS = [10, 25, 50, 75, 90], MEASURES = { calls: "c", servers: "s", tools: "t", activeDays: "d" };
const TYPES = ["The Contributor", "The Newcomer", "The App Fan", "The Collector", "The Night Shift", "The Loyalist", "The Driver", "The Researcher", "The Maker", "The Sprinter", "The Regular"];

/** The few numbers of a page that the totals are made from. They are kept next to the page and go when it goes. */
export const mark = (s) => ({ y: s.year, c: s.calls, s: s.serverCount, t: s.tools, d: s.activeDays, x: TYPES.indexOf(archetype(s).name), b: [...new Set(s.servers.map((x) => x.s).filter(Boolean))], f: s.features.map((x) => FEATURES.indexOf(x.f)), a: s.agents });

export function totals(marks, year) {
  const all = marks.filter((m) => m?.y === year), n = all.length; if (n < ENOUGH) return { year, enough: false };
  const spread = (k) => { const l = all.map((m) => m[k]).sort((a, b) => a - b); return POINTS.map((p) => rough(l[Math.round(((n - 1) * p) / 100)])); };
  const count = (of) => { const m = new Map(); for (const x of all) for (const k of of(x)) m.set(k, (m.get(k) ?? 0) + 1); return [...m].filter(([, v]) => v >= FEW).sort((a, b) => b[1] - a[1]); };
  return { year, enough: true, pages: n, spread: Object.fromEntries(Object.entries(MEASURES).map(([k, at]) => [k, spread(at)])), types: count((m) => [TYPES[m.x]]), servers: count((m) => m.b).slice(0, 20), features: count((m) => m.f.map((i) => FEATURES[i])), agents: count((m) => m.a) };
}

/** Totals as they came from the website, rebuilt from known fields only, with names spelled out. Null when they aren't that. */
export function readTotals(t, year) {
  const int = (v) => Number.isSafeInteger(v) && v >= 0, share = (n) => `${Math.round((100 * n) / t.pages)}%`; if (t?.year !== year) return null; if (t.enough === false) return { year, enough: false };
  const spread = (l) => (Array.isArray(l) && l.length === POINTS.length && l.every(int) ? Object.fromEntries(POINTS.map((p, i) => [p === 50 ? "median" : `p${p}`, l[i]])) : null), named = (l, name) => Object.fromEntries((Array.isArray(l) ? l : []).slice(0, 40).filter((x) => Array.isArray(x) && int(x[1]) && x[1] <= t.pages && name(x[0])).map(([k, n]) => [name(k), share(n)]));
  if (t.enough !== true || !int(t.pages) || t.pages < 1) return null; const own = (o) => (k) => (typeof k === "string" && Object.hasOwn(o, k) ? o[k] : null), measured = Object.fromEntries(Object.keys(MEASURES).map((k) => [k, spread(t.spread?.[k])])); if (Object.values(measured).includes(null)) return null;
  return { year, enough: true, pages: t.pages, ...measured, types: named(t.types, (k) => (TYPES.includes(k) ? k : null)), serversInTopEight: named(t.servers, own(LABELS)), features: named(t.features, own(FEATURE_TEXT)), agents: named(t.agents, own(AGENTS)) };
}

/** A page's numbers with the names spelled out, for a model to read. */
export function inWords(s) {
  const months = {}; s.days.forEach((n, i) => { const m = new Date(Date.parse(s.from) + i * 864e5).toISOString().slice(0, 7); if (n) months[m] = (months[m] ?? 0) + n; });
  return { year: s.year, from: s.from, to: s.to, type: archetype(s).name, calls: s.calls, failed: s.failed, sessions: s.sessions, servers: s.serverCount, tools: s.tools, activeDays: s.activeDays, longestStreak: s.streak, busiestDay: s.busiest, topServers: s.servers.map((x) => ({ name: serverName(x.s), calls: x.n })), callsByMonth: months, callsByHour: s.hours, kinds: Object.fromEntries(ACTIONS.flatMap((a) => { const n = s.actions.find((x) => x.a === a)?.n; return n ? [[KINDS[a], n]] : []; })), features: Object.fromEntries(s.features.map((x) => [FEATURE_TEXT[x.f], x.n])), mcpApps: s.apps, agents: s.agents.map((a) => AGENTS[a]), contributedToMcp: s.contributor, ...(s.first && { firstServer: { name: serverName(s.first.s), on: s.first.d } }) };
}
