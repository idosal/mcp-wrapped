// Two shared pages next to each other: what is alike, what isn't, and the sentences that say so. No browser code here,
// because the website's preview picture uses it too. A page only has numbers, dates and names from the public list, and so does this.
import { ACTIONS } from "../../plugin/scripts/catalog.mjs";
import { AGENTS, archetype, date, hour, list, num, percent, period, plural, serverName } from "./story.js";

const DAY = 864e5, sum = (a) => a.reduce((x, y) => x + y, 0), parts = (a) => { const all = sum(a); return a.map((v) => v / (all || 1)); };
/** How much two ways to divide something have in common: 1 when they are the same, 0 when nothing of one is in the other. */
const overlap = (p, q) => p.reduce((t, v, i) => t + Math.min(v, q[i]), 0);
const DOES = { look: "read", search: "search", drive: "click and type", run: "run things", make: "make things", change: "change things", remove: "delete things", talk: "send messages" };
export const KINDS = { look: "Reading", search: "Searching", drive: "Clicking and typing", run: "Running things", make: "Making things", change: "Changing things", remove: "Deleting things", talk: "Sending messages" };

/** The well-known servers of a page, as parts of all its calls. A server of the same name can be on the list more than once. */
function known(s) { const m = new Map(); for (const x of s.servers) if (x.s) m.set(x.s, (m.get(x.s) ?? 0) + x.n / s.calls); return m; }

/** A name in the middle of a sentence. */
export const inside = (name) => name.replace(/^The /, "the ");

/** The days both pages cover, when there are any. A day without calls still counts as covered. */
function sharedDays(a, b) {
  const at = (s, t) => s.days[(t - Date.parse(s.from)) / DAY] ?? 0, from = Math.min(Date.parse(a.from), Date.parse(b.from)), to = Math.max(Date.parse(a.to), Date.parse(b.to));
  if (a.year !== b.year || Math.min(Date.parse(a.to), Date.parse(b.to)) - Math.max(Date.parse(a.from), Date.parse(b.from)) < DAY) return null;
  const rows = [[], []]; let both = 0, best = null;
  for (let t = from; t <= to; t += DAY) { const x = at(a, t), y = at(b, t); rows[0].push(x); rows[1].push(y); if (!x || !y) continue; both++; const least = Math.min(x / a.calls, y / b.calls); if (!best || least > best.least) best = { d: new Date(t).toISOString().slice(0, 10), i: rows[0].length - 1, n: [x, y], least }; }
  return { from, rows, both, best };
}

/** The busiest hour of each. Someone can have more than one, and then it is the one they have in common, if there is one. */
function busiest(two) { const [p, q] = two.map((s) => { const most = Math.max(...s.hours); return s.hours.flatMap((v, h) => (v === most ? [h] : [])); }), both = p.find((h) => q.includes(h)); return both === undefined ? [p[0], q[0]] : [both, both]; }

/** you says that the first page belongs to whoever is looking. */
export function compare(a, b, you = false) {
  const two = [a, b], [ka, kb] = two.map(known), kind = two.map((s) => ACTIONS.map((k) => (s.actions.find((x) => x.a === k)?.n ?? 0) / s.calls)), timed = two.every((s) => sum(s.hours) > 0), hours = timed ? two.map((s) => parts(s.hours)) : null;
  const common = [...ka].filter(([s]) => kb.has(s)).map(([s, p]) => ({ s, label: serverName(s), p: [p, kb.get(s)] })).sort((x, y) => Math.min(...y.p) - Math.min(...x.p)), only = [[ka, kb], [kb, ka]].map(([m, o]) => [...m].filter(([s]) => !o.has(s)).map(([s, p]) => ({ s, label: serverName(s), p })));
  const same = { servers: sum(common.map((x) => Math.min(...x.p))), hours: hours && overlap(...hours), kinds: overlap(...kind) }, all = Object.values(same).filter((v) => v !== null), mean = sum(all) / all.length;
  const types = two.map((s) => archetype(s).name), names = types[0] === types[1] ? ["first", "second"].map((w) => types[0].replace("The ", `The ${w} `)) : types;
  const c = { two, you, names, alike: mean > 1 - 1e-9 ? 100 : Math.min(99, Math.round(mean * 100)), same, common, only, rest: [ka, kb].map((m) => Math.max(0, 1 - sum([...m.values()]))), hours, peaks: timed ? busiest(two) : null, kinds: ACTIONS.map((k, i) => ({ k, p: [kind[0][i], kind[1][i]] })).filter((x) => x.p[0] || x.p[1]), days: sharedDays(a, b) };
  return { ...c, say: sentences(c) };
}

function sentences({ two: [a, b], you, names, alike, same, common, hours, peaks, kinds, days }) {
  const low = names.map(inside), who = you ? ["You", "They"] : names, then = you ? ["you", "they"] : low, of = you ? ["your calls", "theirs"] : [`${low[0]}'s calls`, `${low[1]}'s`], both = you ? "You both" : "Both", p = (v) => percent(v, 1), say = {};
  const each = (x, y) => `${p(x)} of ${of[0]} and ${p(y)} of ${of[1]}`;
  say.alike = you ? `You're ${alike}% alike` : `${alike}% alike`;
  const three = [[same.servers, "servers"], [same.hours, "hours"], [same.kinds, "kinds of calls"]].filter(([v]) => v !== null);
  say.why = `It's the average of ${three.length === 3 ? "three" : "two"} overlaps: ${list(three.map(([v, t]) => `${p(v)} for ${t}`))}.`;

  const more = a.calls >= b.calls ? 0 : 1, times = Math.max(a.calls, b.calls) / Math.min(a.calls, b.calls), by = times >= 10 ? num(Math.round(times)) : String(+times.toFixed(1));
  say.calls = times < 1.05 ? `${both} made about as many calls` : `${who[more]} made ${times >= 1.95 ? (by === "2" ? "twice" : `${by} times`) + " as many calls" : `${Math.round((times - 1) * 100)}% more calls`}`;
  const when = (s) => { const y = a.year === b.year ? "" : ` ${s.year}`; return s.from === s.to ? `on ${date(s.from)}${y}` : `from ${date(s.from)} to ${date(s.to)}${y}`; };
  say.made = a.from === b.from && a.to === b.to ? `${who[0]} made ${num(a.calls)} and ${then[1]} made ${num(b.calls)}, ${when(a)}.` : `${who[0]} made ${num(a.calls)} ${when(a)}, and ${then[1]} made ${num(b.calls)} ${when(b)}.`;
  const agents = a.agents.filter((x) => b.agents.includes(x)).map((x) => AGENTS[x]); say.agents = [agents.length > 0 && `${both} use ${list(agents)}.`, a.contributor && b.contributor && `${both} contributed to MCP.`].filter(Boolean).join(" ");

  say.servers = !common.length ? `None of ${you ? "your" : "their"} top servers match` : common.length < 4 ? `${both} use ${list(common.map((x) => x.label))}` : `${you ? "You have " : ""}${common.length} servers in common`;
  say.top = common.length ? `${common[0].label} got ${each(...common[0].p)}.` : "";

  const [f, g] = [a, b].map((s) => s.first?.s && serverName(s.first.s)); say.first = !f || !g ? "" : f === g ? `${f} was the first server called by both` : you ? `Your first server was ${f}, and theirs was ${g}` : `${names[0]}'s first server was ${f}, and ${low[1]}'s was ${g}`;
  // A history that starts later in the year only has the first one since then.
  if (say.first) say.first += [a, b].some((s) => period(s).late) ? ", as far back as these pages go." : ".";

  if (hours) {
    say.hours = peaks[0] === peaks[1] ? `${both} peak at ${hour(peaks[0])}` : `${who[0]} ${you ? "peak" : "peaks"} at ${hour(peaks[0])}, ${then[1]}${you ? " peak" : ""} at ${hour(peaks[1])}`;
    const night = hours.map((h) => sum(h.slice(0, 6))); say.night = Math.max(...night) >= 0.02 && Math.min(...night) >= 0.005 ? `Between midnight and 6 am: ${each(...night)}.` : "";
  }
  const gap = kinds.map((x) => x.p[0] - x.p[1]), i = gap.indexOf(Math.max(...gap)), j = gap.indexOf(Math.min(...gap)), far = same.kinds < 0.95;
  say.kinds = !far ? `${you ? "Your agents both" : "Both"} do the same kinds of work` : you ? `Your agents ${DOES[kinds[i].k]} more, theirs ${DOES[kinds[j].k]} more` : `${names[0]}'s agents ${DOES[kinds[i].k]} more, ${low[1]}'s ${DOES[kinds[j].k]} more`;

  if (days) {
    say.days = !days.both ? "Never on the same day" : `${both} used MCP on ${days.both === 1 ? date(days.best.d) : plural(days.both, "day")}`;
    say.best = days.best ? `${days.both > 1 ? `The biggest day in common was ${date(days.best.d)}: ` : "That day had "}${you ? `${plural(days.best.n[0], "call")} of yours and ${num(days.best.n[1])} of theirs` : `${num(days.best.n[0])} and ${plural(days.best.n[1], "call")}`}.` : "";
  }
  say.names = `${names[0]} and ${low[1]}`;
  return say;
}

/** The numbers on the card. What there is none of isn't on it. */
export const cardNumbers = ({ common, days, same }) => [common.length && [num(common.length), common.length === 1 ? "shared server" : "shared servers"], days?.both && [num(days.both), days.both === 1 ? "shared day" : "shared days"], same.hours >= 0.005 && [percent(same.hours, 1), "shared hours"], same.kinds >= 0.005 && [percent(same.kinds, 1), "shared work"]].filter(Boolean).slice(0, 3);
