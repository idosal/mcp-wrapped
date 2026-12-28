// One page next to the totals of all shared pages, in numbers and sentences. No browser code here.
import { LABELS } from "../../plugin/scripts/catalog.mjs";
import { archetype, num, percent, plural } from "./story.js";
import { POINTS, readTotals, rough } from "./totals.js";

const MEASURES = [["calls", "calls", (s) => s.calls], ["servers", "servers", (s) => s.serverCount], ["tools", "tools", (s) => s.tools], ["activeDays", "active days", (s) => s.activeDays]];

/** Which part of the people have less, from 0 to 100. Only five points of the spread are known, so between them it is an estimate, and past them it is 5 or 95. */
export function rank(v, spread) {
  const less = spread.filter((x) => x < v).length, upTo = spread.filter((x) => x <= v).length;
  if (!upTo) return 5; if (less === spread.length) return 95; if (less !== upTo) return (POINTS[less] + POINTS[upTo - 1]) / 2;
  const [a, b] = [spread[less - 1], spread[less]].map((x) => Math.log(x + 1)); return POINTS[less - 1] + ((POINTS[less] - POINTS[less - 1]) * (Math.log(v + 1) - a)) / (b - a);
}
const near = (r) => (r > 90 ? "90%" : `about ${Math.round(r / 5) * 5}%`);
const words = (r, what) => (r > 55 ? `More ${what} than ${near(r)} of people` : r < 45 ? `Fewer ${what} than ${near(100 - r)} of people` : `About as many ${what} as most people`);

export const TOO_FEW = (year) => `There will be something to compare with once more people have shared their ${year} page.`;

/** Null when the totals aren't totals of that year, or there are too few pages for any. */
export function against(s, t) {
  if (!readTotals(t, s.year)?.enough) return null;
  const rows = MEASURES.map(([k, what, of]) => { const v = of(s), r = rank(rough(v), t.spread[k]); return { k, what, v, r, usual: t.spread[k][2], text: words(r, what) }; }), best = rows.reduce((a, b) => (b.r > a.r ? b : a));
  const mine = new Set(s.servers.map((x) => x.s).filter(Boolean)), servers = t.servers.filter(([k, n]) => Object.hasOwn(LABELS, k) && n > 0).slice(0, 12).map(([k, n]) => ({ s: k, label: LABELS[k], n, p: n / t.pages, mine: mine.has(k) })), both = servers.filter((x) => x.mine).length, type = archetype(s).name, alike = t.types.find(([k]) => k === type)?.[1];
  return { pages: t.pages, rows, best, servers, big: best.r > 55 ? `${best.r > 90 ? 90 : Math.round(best.r / 5) * 5}%` : null, say: {
    top: best.r < 45 ? "A quieter year than most" : best.text, who: `Compared with the ${plural(t.pages, "page")} people have shared for ${s.year}.`,
    usual: `Half of the people made ${num(t.spread.calls[2])} calls or more. You made ${num(s.calls)}.`, type: alike ? `${percent(alike, t.pages)} of them are ${type}, like you.` : "",
    servers: !servers.length ? "" : servers.length === 1 ? (both ? `You use ${servers[0].label}, like many others` : `Many people use ${servers[0].label}`) : both ? `You use ${both === servers.length ? "all" : both} of the ${servers.length} most common servers` : "None of your top servers are common ones",
    common: servers.length ? `${servers[0].label} is in the top eight of ${percent(servers[0].p, 1)} of people.` : "" } };
}
