// The shape of a shared page. The preview and the server both use this check, and it rebuilds the
// object from known fields only, so text of any kind has no way in.
import { ACTIONS, FEATURES, LABELS } from "../../plugin/scripts/catalog.mjs";
import { AGENTS } from "./story.js";

const DAY = 864e5;
class Bad extends Error {}
const need = (ok, what) => { if (!ok) throw new Bad(what); };
const int = (v, min, max, what) => { need(Number.isInteger(v) && v >= min && v <= max, what); return v; };
const sum = (a) => a.reduce((x, y) => x + y, 0);

export function check(p) {
  try {
    need(p && typeof p === "object" && p.v === 1, "version");
    const year = int(p.year, 2024, 2100, "year"), calls = int(p.calls, 1, 1e8, "calls");
    const day = (d, what) => { need(typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && d.startsWith(`${year}-`), what); const t = Date.parse(d); need(!Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d, what); return t; };
    const from = day(p.from, "from"), to = day(p.to, "to"), span = (to - from) / DAY + 1; need(span >= 1, "dates");
    const inside = (d, what) => { const t = day(d, what); need(t >= from && t <= to, what); return d; };
    const id = (s, what, open = true) => { need((open && s === null) || (typeof s === "string" && Object.hasOwn(LABELS, s)), what); return s; };
    need(Array.isArray(p.days) && p.days.length === span, "days"); const days = p.days.map((n) => int(n, 0, calls, "days")); need(sum(days) === calls, "days");
    need(Array.isArray(p.hours) && p.hours.length === 24, "hours"); const hours = p.hours.map((n) => int(n, 0, calls, "hours")); need(sum(hours) <= calls, "hours");
    const serverCount = int(p.serverCount, 1, 5000, "servers");
    need(Array.isArray(p.servers) && p.servers.length === Math.min(8, serverCount), "servers");
    const servers = p.servers.map((x) => ({ s: id(x?.s, "servers"), n: int(x.n, 1, calls, "servers") }));
    need(servers.every((x, i) => !i || x.n <= servers[i - 1].n), "servers");
    const rest = calls - sum(servers.map((x) => x.n)); need(serverCount <= 8 ? rest === 0 : rest >= serverCount - 8, "servers");
    const activeDays = int(p.activeDays, 1, span, "days"); need(days.filter(Boolean).length === activeDays, "days");
    const busiest = { d: inside(p.busiest?.d, "busiest"), n: int(p.busiest?.n, 1, calls, "busiest") }; need(days[(Date.parse(busiest.d) - from) / DAY] === busiest.n && Math.max(...days) === busiest.n, "busiest");
    need(Array.isArray(p.actions) && p.actions.length >= 1 && p.actions.length <= ACTIONS.length, "actions");
    const actions = p.actions.map((x) => { need(ACTIONS.includes(x?.a), "actions"); return { a: x.a, n: int(x.n, 1, calls, "actions") }; });
    need(new Set(actions.map((x) => x.a)).size === actions.length && sum(actions.map((x) => x.n)) === calls && actions.every((x, i) => !i || x.n <= actions[i - 1].n), "actions");
    need(Array.isArray(p.features) && p.features.length <= FEATURES.length, "features");
    const features = p.features.map((x) => { need(FEATURES.includes(x?.f), "features"); return { f: x.f, n: int(x.n, 1, ["apps", "events", "files", "cards"].includes(x.f) ? calls : 1e8, "features") }; }); need(new Set(features.map((x) => x.f)).size === features.length, "features");
    const apps = int(p.apps, 0, serverCount, "apps"), opened = features.find((x) => x.f === "apps")?.n ?? 0; need(apps <= opened && (apps > 0) === (opened > 0), "apps");
    need(typeof p.contributor === "boolean", "contributor");
    need(Array.isArray(p.agents) && p.agents.length >= 1 && p.agents.every((a) => typeof a === "string" && Object.hasOwn(AGENTS, a)) && new Set(p.agents).size === p.agents.length, "agents");
    const debut = (x, what) => (x == null ? null : { s: id(x.s, what), d: inside(x.d, what) });
    const pair = p.pair == null ? null : { a: id(p.pair.a, "pair", false), b: id(p.pair.b, "pair", false), n: int(p.pair.n, 1, calls, "pair") };
    return { ok: true, share: { v: 1, year, from: p.from, to: p.to, calls, failed: int(p.failed, 0, calls, "failed"), sessions: int(p.sessions, 1, calls, "sessions"), tools: int(p.tools, 1, calls, "tools"), serverCount, activeDays, streak: int(p.streak, 1, activeDays, "streak"), once: int(p.once, 0, serverCount, "once"), servers, days, hours, busiest, actions, features, apps, contributor: p.contributor, agents: [...p.agents], first: debut(p.first, "first"), newest: debut(p.newest, "newest"), pair } };
  } catch (e) { if (e instanceof Bad || e instanceof TypeError) return { ok: false, field: e instanceof Bad ? e.message : "shape" }; throw e; }
}
