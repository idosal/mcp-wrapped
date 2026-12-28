import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan, summarize, toShare } from "../plugin/scripts/collect.mjs";
import { actionOf, resolveServer } from "../plugin/scripts/catalog.mjs";
import { check } from "../page/src/payload.js";
import { makeHome } from "./home.mjs";

const home = makeHome(); test.after(() => rmSync(home, { recursive: true, force: true }));
const found = await scan({ since: new Date(2026, 0, 1).getTime(), env: {}, home, threads: 2 });
const s = summarize(found, 2026), by = Object.fromEntries(s.servers.map((x) => [x.label, x]));

test("counts each call once, from every agent", () => {
  assert.equal(s.calls, 12); assert.equal(found.unreadable, 0);
  assert.deepEqual(Object.fromEntries(s.agents.map((x) => [x.a, x.n])), { "claude-code": 6, codex: 4, copilot: 1, cursor: 1 });
  assert.equal(by.GitHub.n, 5); assert.equal(by.Playwright.n, 2);
});
test("reads names out of ids, plugins and routed connectors", () => { for (const l of ["Linear", "Context7", "Google Drive", "Figma"]) assert.equal(by[l]?.n, 1, l); });
test("counts errors, and leaves out calls the person refused", () => { assert.equal(s.failed, 4); assert.equal(s.denied, 1); assert.equal(by.GitHub.tools, 5); });
test("leaves out the apps' own servers and other years", () => { assert.equal(s.housekeeping, 2); assert.equal(s.from, "2026-03-02"); assert.equal(s.to, "2026-03-09"); });
test("days, streak and hours add up", () => {
  assert.equal(s.days.reduce((a, b) => a + b), s.calls); assert.deepEqual(s.days, [2, 1, 1, 2, 0, 4, 1, 1]);
  assert.equal(s.activeDays, 7); assert.deepEqual(s.streak, { n: 4, from: "2026-03-02", to: "2026-03-05" }); assert.deepEqual(s.busiest, { d: "2026-03-07", n: 4 });
  assert.equal(s.hours.reduce((a, b) => a + b), s.calls - 1, "Cursor's call has no hour"); assert.equal(s.hours[23], 1);
});
test("keeps nothing but names, times and ids from a transcript", () => { assert.doesNotMatch(JSON.stringify(s), /SECRET/); for (const c of found.calls) assert.deepEqual(Object.keys(c).filter((k) => !["id", "t", "server", "tool", "session", "agent", "failed", "denied", "dayOnly", "app", "linked", "path", "ms", "w"].includes(k)), []); for (const c of found.calls) { assert.ok(c.linked === undefined || c.linked === true); assert.ok(c.app === undefined || c.app === true || c.app.startsWith("ui://")); } });
test("the shared version has no private names, tools or paths, and passes the site's check", () => {
  const share = toShare(s), text = JSON.stringify(share);
  assert.doesNotMatch(text, /SECRET|acme|payroll|salary|search_issues|browser_click|someone/i);
  assert.ok(share.servers.some((x) => x.s === null)); assert.deepEqual(check(share), { ok: true, share });
});
test("a history that is kept somewhere else, with a link to it, is read too", async () => {
  const away = mkdtempSync(join(tmpdir(), "mcp-wrapped-link-")); try {
    mkdirSync(join(away, ".claude")); symlinkSync(join(home, ".claude", "projects"), join(away, ".claude", "projects"), "junction");
    const linked = summarize(await scan({ since: new Date(2026, 0, 1).getTime(), env: {}, home: away, threads: 1 }), 2026); assert.equal(linked.calls, s.agents.find((x) => x.a === "claude-code").n);
  } finally { rmSync(away, { recursive: true, force: true }); }
});
test("the page is as strict in a browser as it is in a chat, so what works in one works in the other", () => {
  const at = (f) => readFileSync(new URL(`../plugin/assets/${f}`, import.meta.url), "utf8"); assert.match(at("app.html"), /<script type="module">/); assert.match(at("wrapped.html"), /<script>"use strict";/);
});
test("an empty year has no calls", async () => { const e = summarize(found, 2024); assert.equal(e.calls, 0); assert.deepEqual(e.days, []); assert.equal((await scan({ env: {}, home: "/nonexistent" })).calls.length, 0); });

test("server names", () => {
  const id = (n) => resolveServer(n).id;
  for (const [raw, want] of [["github", "github"], ["GitHub", "github"], ["mcp-server-github", "github"], ["claude_ai_Notion", "notion"], ["plugin_posthog_posthog", "posthog"], ["plugin:cloudflare:cloudflare-docs", "cloudflare"], ["github-acme-internal", "github"], ["user-service", null], ["plugin-posthog-posthog", "posthog"], ["plugin-chrome-devtools-mcp-chrome-devtools", "chrome-devtools"], ["acme", null], ["hubsp0t-x", null]]) assert.equal(id(raw), want, raw);
  assert.equal(resolveServer("github-acme-internal").label, "GitHub"); assert.equal(resolveServer("cursor-origin").housekeeping, true);
});
test("actions come from the tool's name", () => { for (const [t, a] of [["search_issues", "search"], ["browser_click", "drive"], ["createPage", "make"], ["delete_file", "remove"], ["send_message", "talk"], ["get_me", "look"], ["frobnicate", "run"]]) assert.equal(actionOf(t), a, t); });
const call = (id, d, server, session = "s", tool = "do") => ({ id: String(id), t: new Date(2026, +d.slice(0, 2) - 1, +d.slice(3), 10).getTime(), server, tool, session, agent: "codex" });
test("test servers count, but are nobody's first, newest or favorite", () => {
  const calls = [call(1, "01-02", "uitest"), call(2, "01-03", "acme"), call(3, "01-04", "acme"), ...["02-01", "02-02", "02-03"].map((d, i) => call(10 + i, d, "kept")), call(20, "03-01", "orchard-demo-files"), call(21, "03-02", "brief")], x = summarize({ calls }, 2026);
  assert.equal(x.servers.length, 5); assert.equal(x.first.label, "acme"); assert.equal(x.first.d, "2026-01-03"); assert.equal(x.newest.label, "kept"); assert.equal(x.once, 1); assert.equal(x.trials, 2); assert.deepEqual(check(toShare(x)), { ok: true, share: toShare(x) });
  for (const name of ["latest", "attestation", "contest", "democracy"]) assert.equal(summarize({ calls: [call(1, "01-02", name)] }, 2026).trials, 0, name);
});
test("a server is only new when it turned up well after the history starts", () => {
  const days = (server, l) => l.map((d) => call(`${server}${d}`, d, server)), at = (extra) => summarize({ calls: [...days("github", ["11-29", "11-30", "12-20"]), ...days("linear", ["11-29", "12-01", "12-02"]), ...days("sentry", ["12-08", "12-09", "12-10"]), ...extra] }, 2026).newest;
  assert.equal(at([]), null); assert.deepEqual([at(days("postgres", ["12-13", "12-14", "12-15"])).d, at(days("postgres", ["12-12", "12-14", "12-15"]))], ["2026-12-13", null]); assert.equal(at(days("postgres", ["12-20", "12-21"])), null, "two days is a try");
});
test("the first server is the one called first, not the busiest of that day", () => {
  const at = (id, hour, server) => ({ ...call(id, "01-02", server), t: new Date(2026, 0, 2, hour).getTime() }), calls = [at(1, 12, "github"), at(2, 13, "github"), at(3, 9, "linear")];
  for (const l of [calls, calls.toReversed?.() ?? [...calls].reverse()]) assert.equal(summarize({ calls: l }, 2026).first.label, "Linear");
});
test("the longest session, and who led when", () => {
  const many = (n, d, server, session) => Array.from({ length: n }, (_, i) => call(`${server}${d}${i}`, d, server, session)), calls = [...many(9, "01-05", "one", "a"), ...many(2, "02-05", "one", "b"), ...many(5, "02-06", "two", "b"), ...many(1, "04-06", "three", "c"), ...many(30, "04-07", "two", "d")], x = summarize({ calls }, 2026);
  assert.deepEqual([x.longest.n, x.longest.label, x.longest.of, x.longest.from, x.longest.a], [30, "two", 30, "2026-04-07", "codex"]);
  assert.equal(x.race.by, "month"); assert.deepEqual(x.race.steps, ["2026-01", "2026-02", "2026-03", "2026-04"]); assert.deepEqual(x.race.lead.map((i) => x.race.rows[i]?.label ?? null), ["one", "two", null, "two"]); assert.equal(x.race.rows.reduce((a, r) => a + r.n.reduce((p, q) => p + q), 0) + x.race.rest.reduce((p, q) => p + q), x.calls);
  const weeks = summarize({ calls: [...many(3, "12-01", "one", "a"), ...many(3, "12-09", "two", "a"), ...many(3, "12-20", "one", "a")] }, 2026).race; assert.equal(weeks.by, "week"); assert.deepEqual(weeks.steps, ["2026-12-01", "2026-12-08", "2026-12-15"]);
  assert.equal(summarize({ calls: many(3, "12-01", "one", "a") }, 2026).race, null); for (const k of ["race", "longest", "trials"]) assert.ok(!(k in toShare(x)));
});
