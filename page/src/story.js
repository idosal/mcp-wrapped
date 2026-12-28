// Turns the numbers into sentences. No page or browser code here: the preview image uses it too.
import { LABELS } from "../../plugin/scripts/catalog.mjs";

export const COLORS = {
  cover: { ground: "#ff5a1f", text: "#1a0b12", dot: "#1a0b12", hot: "#fff1e2" },
  total: { ground: "#c9b6ff", text: "#1a0b12", dot: "#1a0b12", hot: "#e5290b" },
  apps: { ground: "#45dd8c", text: "#07261a", dot: "#07261a", hot: "#4a12c4" },
  servers: { ground: "#0b3b2e", text: "#fff4cf", dot: "#ffe36e", hot: "#ff8557" },
  year: { ground: "#ffe36e", text: "#1a0b12", dot: "#1a0b12", hot: "#d6006f" },
  clock: { ground: "#17124a", text: "#e4f3ff", dot: "#9ad7ff", hot: "#ffe36e" },
  river: { ground: "#9ad7ff", text: "#17124a", dot: "#17124a", hot: "#e5290b" },
  features: { ground: "#2a35ff", text: "#f3f1ff", dot: "#cdd3ff", hot: "#ffe36e", soft: "100%" },
  extras: { ground: "#c40064", text: "#fff0f7", dot: "#ffb9dc", hot: "#ffe36e", soft: "100%" },
  maker: { ground: "#fff1dc", text: "#1a0b12", dot: "#1a0b12", hot: "#ff5a1f" },
  card: { ground: "#1a0b12", text: "#fff1e2", dot: "#1a0b12", hot: "#fff1e2", off: "#ffb9dc" },
};
/** The color sets a chapter goes through when an empty spot is clicked. The green one is only for its own chapter: its dots and its highlight are too much alike. */
export const SETS = ["cover", "year", "servers", "total", "river", "clock", "maker", "extras", "features"];
/** The next set for a chapter that wears one now, past the ones next to it. */
export function nextSet(id, now = id, near = []) { const all = SETS.includes(id) ? SETS : [id, ...SETS]; let i = all.indexOf(now); do i = (i + 1) % all.length; while (near.includes(all[i])); return all[i]; }
export { AGENTS, EXTENSIONS, FEATURE_TEXT } from "../../plugin/scripts/catalog.mjs";
export const DOT_CAP = 50000;

export const num = (n) => n.toLocaleString("en-US");
export const plural = (n, one, many = one + "s") => `${num(n)} ${n === 1 ? one : many}`;
export const percent = (a, b) => { const p = (100 * a) / (b || 1); return p > 0 && p < 1 ? "under 1%" : `${Math.round(p)}%`; };
const MONTHS = "January February March April May June July August September October November December".split(" ");
export const date = (d) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
/** Months as people say them: "January and July to December". */
export function spans(months) { const runs = []; for (const m of months) if (runs.at(-1)?.at(-1) === m - 1) runs.at(-1).push(m); else runs.push([m]); return list(runs.flatMap((r) => (r.length > 2 ? [`${MONTHS[r[0] - 1]} to ${MONTHS[r.at(-1) - 1]}`] : r.map((m) => MONTHS[m - 1])))); }
/** A number that isn't exact, with two digits that count. */
export function roughly(n) { const k = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return num(Math.round(n / k) * k); }
/** Which of Claude Code's conversations are missing. Its terminal's list of prompts tells how many, and otherwise its own count tells the months. */
export function missing({ gone, lost }) {
  if (gone) return `${gone.n < 100 ? num(gone.n) : `About ${roughly(gone.n)}`} conversations from Claude Code's terminal are no longer on this computer${gone.months.length ? `, ${gone.all ? "" : "mostly "}from ${spans(gone.months)}` : ""}.`;
  return lost?.length ? `Claude Code's conversations from ${spans(lost)} are no longer on this computer.` : "";
}
/** How many calls those probably were. */
export const guessed = ({ guess: g }) => (g ? `Estimated ${roughly(g.n)} more from Claude Code.` : "");
/** How many of Claude Code's tool calls went to a server, or null when there is too little to say. */
export function portionOf(x) { if (!x || !x.n || x.of < 100) return null; const k = x.of / x.n; return k < 1.5 ? percent(x.n, x.of) : `1 in ${num(Math.round(k))}`; }
export const hour = (h) => (h === 0 ? "midnight" : h === 12 ? "noon" : `${h % 12} ${h < 12 ? "am" : "pm"}`);
export const list = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
export const serverName = (id) => LABELS[id] ?? "A private server";

const DAY = 864e5, brief = (d) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1].slice(0, 3)}`;
/** What the numbers cover. Transcripts get deleted, so for many people that is a few weeks, and then it isn't called a year. */
export function period(s) {
  const days = Math.round((Date.parse(s.to) - Date.parse(s.from)) / DAY) + 1, late = s.from.slice(5) > "01-15", whole = !late && s.to.slice(5) >= "12-01", short = !whole && days < 100;
  const title = !short ? `${s.year} in MCP` : days === 1 ? "day in MCP" : `${days} days in MCP`, dates = days === 1 ? `${brief(s.from)} ${s.year}` : `${brief(s.from)} to ${brief(s.to)} ${s.year}`;
  return { days, late, whole, short, title, titled: short && days > 1 ? title : `a ${title}`, big: short ? String(days) : String(s.year), dates, stamp: whole ? `${s.year} in MCP` : dates };
}
/** A part of the whole in plain words when it is close to one of them, and in percent when it isn't. */
export function portion(a, b) {
  const p = a / (b || 1), near = [[1 / 2, "half"], [1 / 3, "a third"], [1 / 4, "a quarter"], [1 / 5, "a fifth"]].find(([q]) => Math.abs(p - q) < 0.016);
  return near ? `${p < near[0] - 0.004 ? "almost " : p > near[0] + 0.004 ? "over " : ""}${near[1]}` : percent(a, b);
}
const upper = (t) => t[0].toUpperCase() + t.slice(1);
/** The longest run of days with a call, as the first and the last place in the list of days. */
export function longestRun(days) { let best = [0, -1], from = 0; days.forEach((n, i) => { if (!n) from = i + 1; else if (i - from > best[1] - best[0]) best = [from, i]; }); return best; }

/** The headlines. Each chapter leads with the most unusual thing in it that is true, and falls back to the plain one. */
export const headline = {
  agents(rows, calls) { const [a, b] = rows; return b.n >= a.n * 0.85 && a.n > b.n && calls >= 100 ? { text: `${a.label} just beat ${b.label}`, close: a.n - b.n } : { text: `${a.label} made ${percent(a.n, calls)} of the calls` }; },
  servers(s, top) { const big = top && s.serverCount > 1 && top.n / s.calls >= 0.48; return { text: big ? `${top.label} took ${portion(top.n, s.calls)} of the calls` : `${plural(s.serverCount, "server")} answered`, big: Boolean(big) }; },
  year(s) { const run = s.streak >= 7 && s.streak / 21 > s.busiest.n / s.calls / 0.2; return { text: run ? `${s.streak} days without a day off` : `The biggest day was ${date(s.busiest.d)}`, run }; },
  clock(s) { const all = s.hours.reduce((a, b) => a + b, 0), late = s.hours.slice(0, 6).reduce((a, b) => a + b, 0), night = all >= 50 && late / all >= 0.12, peak = s.hours.indexOf(Math.max(...s.hours)); return { text: night ? `${upper(portion(late, all))} of the calls came after midnight` : `The rush hour is ${hour(peak)}`, night, late, all, peak }; },
  race(r) {
    const when = (i) => (r.by === "month" ? `in ${MONTHS[+r.steps[i].slice(5) - 1]}` : `in the week of ${date(r.steps[i])}`), turns = []; let was = -1; r.lead.forEach((l, i) => { if (l < 0) return; if (was >= 0 && l !== was) turns.push(i); was = l; });
    return turns.length === 0 ? `${r.rows[was].label} was your top server throughout` : turns.length === 1 ? `${r.rows[was].label} became your top server ${when(turns[0])}` : `Your top server changed ${turns.length === 2 ? "twice" : `${turns.length} times`}`;
  },
};
/** The part of the calls that came on a Saturday or a Sunday, when it is far from the two days in seven anyone would expect. */
export function weekend(s) { const p = s.days.reduce((a, n, i) => a + (new Date(Date.parse(s.from) + i * DAY).getUTCDay() % 6 ? 0 : n), 0) / s.calls; return s.days.length >= 56 && (p > 0.38 || p < 0.1) ? p : null; }

/** How far something is above the usual. 0 is what most people have, and 1 is what about one in ten have. A count is compared by how many times over it is. */
const above = (v, usual, high) => (v - usual) / (high - usual), times = (n, usual, high) => Math.log(n / usual) / Math.log(high / usual);

/** The one line people will remember. The trait that is furthest above the usual wins. */
export function archetype(s) {
  const act = Object.fromEntries(s.actions.map((x) => [x.a, x.n])), of = (...k) => k.reduce((n, a) => n + (act[a] ?? 0), 0) / s.calls;
  const timed = s.hours.reduce((a, b) => a + b, 0) || 1, night = s.hours.slice(0, 6).reduce((a, b) => a + b, 0) / timed, top = (s.servers[0]?.n ?? 0) / s.calls, busy = (s.busiest?.n ?? 0) / s.calls, span = period(s);
  const opened = s.features.find((x) => x.f === "apps")?.n ?? 0, drive = of("drive"), find = of("look", "search"), make = of("make", "change");
  const builder = { name: "The Contributor", why: `Contributed to MCP's own repositories in ${s.year}.` };
  // Any habit looks extreme in a handful of calls.
  if (s.calls < 50) return s.contributor ? builder : { name: "The Newcomer", why: `${plural(s.calls, "call")} so far. Everybody's list starts somewhere.` };
  // With few servers one of them always gets most of the calls, and with few days one of them always has most.
  const one = 1 / (1 + 0.15 * (s.serverCount - 1)), day = Math.min(1, 1.5 * s.activeDays ** -0.6);
  const all = [
    // Fewer people work on MCP than have any of these habits, so only an extreme one comes before it.
    [s.contributor, 2.5, builder.name, builder.why],
    [s.apps > 1, Math.max(times(s.apps, 1, 3), above(opened / s.calls, 0.01, 0.12)), "The App Fan", `Used ${s.apps} MCP Apps, ${num(opened)} times.`],
    [s.serverCount > 5, times(s.serverCount, 3, 10), "The Collector", `${s.serverCount} different servers answered your agents ${span.short ? (span.days === 1 ? "in one day" : `in ${span.days} days`) : "this year"}.`],
    [night >= 0.15, above(night, 0.06, 0.28), "The Night Shift", `${percent(night, 1)} of the calls came between midnight and 6 am.`],
    [top >= 0.5, s.serverCount > 1 ? above(top, one, one + one * (1 - one)) : 0.5, "The Loyalist", `${percent(top, 1)} of everything went to a single server.`],
    [drive >= 0.3, above(drive, 0.25, 0.6), "The Driver", `${percent(drive, 1)} of the calls clicked, typed or scrolled something.`],
    [find >= 0.4, above(find, 0.25, 0.56), "The Researcher", `${percent(find, 1)} of the calls went to finding things out.`],
    [make >= 0.1, above(make, 0.02, 0.14), "The Maker", `${percent(make, 1)} of the calls made or changed something.`],
    [busy >= 0.15, above(busy, day, 1.6 * day), "The Sprinter", `${percent(busy, 1)} of the calls came on one day.`],
    // This one always fits, for whoever has no other. A few days in a row are no habit yet.
    [true, span.days > 13 ? above(s.activeDays / span.days, 0.6, 0.95) : -9, "The Regular", `MCP was in use on ${s.activeDays} of ${span.days} days.`],
  ].filter(([fits]) => fits).sort((a, b) => b[1] - a[1])[0];
  return { name: all[2], why: all[3] };
}
/** The mark in the corner of the card, unless the type says the same. */
export const badge = (s, type) => (s.contributor && type.name !== "The Contributor" ? "MCP contributor" : null);

export function dotCount(s) { const per = Math.max(1, Math.ceil(s.calls / DOT_CAP)); return { per, n: Math.ceil(s.calls / per) }; }
