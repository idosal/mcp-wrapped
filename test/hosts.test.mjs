import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { scan, summarize, toShare } from "../plugin/scripts/collect.mjs";
import { resolveServer } from "../plugin/scripts/catalog.mjs";
import { check } from "../page/src/payload.js";
import { makeHosts } from "./hosts.mjs";

const home = makeHosts(); test.after(() => rmSync(home, { recursive: true, force: true }));
process.env.XDG_CONFIG_HOME = join(home, ".config");
const found = await scan({ since: new Date(2026, 0, 1).getTime(), env: {}, home, threads: 2 }), s = summarize(found, 2026);
const of = (agent) => found.calls.filter((c) => c.agent === agent && !c.denied && !c.own).map((c) => `${c.server}/${c.tool}${c.failed ? " failed" : ""}${c.dayOnly ? " no hour" : ""}`).sort();

test("reads every file", () => assert.equal(found.unreadable, 0));
for (const [agent, want] of Object.entries({
  cowork: ["linear/list_issues", "notion/search failed"],
  cursor: ["figma/get_design no hour", "my-docs/find no hour", "notion/search no hour", "plugin-posthog-posthog/query no hour", "posthog/query", "posthog/query", "posthog/query failed"],
  vscode: ["github-mcp-server/get_me", "playwright/browser_click", "sentry/find_errors failed", "stripe/list_prices"],
  cline: ["sentry/find_errors"], antigravity: ["github/get_me", "my_docs/find failed"], kiro: ["context7/query-docs"], goose: ["stripe/list_prices failed"],
  opencode: ["my-files/open", "supabase/execute_sql failed", "supabase/list_tables", "supabase/list_tables"], hermes: ["github/get_me"],
  gemini: ["github/get_me", "my_docs/find_page failed"], qwen: ["sentry/find_errors failed"], openclaw: ["linear/get_issue", "linear/list_issues failed"], kilo: ["my-files/open failed", "sentry/find_errors"],
  crush: ["stripe/get_price", "stripe/list_prices failed"], kimi: ["notion/search failed"], droid: ["linear/list_issues", "sentry/find_errors failed"], amp: ["context7/query_docs failed"], continue: ["GitHub/get_me failed no hour"], grok: ["github/get_me failed", "linear/list_issues no hour"],
})) test(`reads ${agent}`, () => assert.deepEqual(of(agent), want));
test("a call Cursor saved twice counts once, on the day of its chat", () => { const c = found.calls.find((x) => x.id.startsWith("cu:") && x.tool === "query"); assert.equal(new Date(c.t).getDate(), 3); assert.equal(new Date(found.calls.find((x) => x.tool === "get_design").t).getDate(), 4); });
test("refused calls and the apps' own tools stay out", () => { assert.equal(s.denied, 5); assert.equal(s.housekeeping, 2); });
test("says when each app's part starts", () => assert.equal(s.agents.find((x) => x.a === "goose").from, "2026-04-09"));
test("keeps no prompts, arguments, results or paths, and the shared version passes the site's check", () => { assert.doesNotMatch(JSON.stringify([s, found.calls.map(({ session, id, ...c }) => c)]), /SECRET/); const share = toShare(s); assert.deepEqual(check(share), { ok: true, share }); assert.equal(share.agents.length, 19); });
test("leaves nothing beside another app's database", () => { for (const d of [process.platform === "win32" ? "AppData/Roaming/Block/goose/data/sessions" : ".local/share/goose/sessions", ".local/share/opencode", ".local/share/kilo", ".openclaw/agents/main/agent", "work/.crush", ".cursor/chats/h/44444444", ".hermes/profiles/work"]) assert.equal(readdirSync(join(home, d)).length, 1, d); });
test("works the same through the sqlite3 command", { skip: spawnSync("sqlite3", ["--version"]).error && "no sqlite3 here" }, () => {
  const r = spawnSync(process.execPath, ["--no-experimental-sqlite", fileURLToPath(new URL("../plugin/scripts/cli.mjs", import.meta.url)), "--year", "2026", "--json"], { encoding: "utf8", env: { PATH: process.env.PATH, HOME: home, USERPROFILE: home } });
  assert.equal(r.status, 0, r.stderr); const j = JSON.parse(r.stdout); assert.equal(j.unreadable, 0); assert.deepEqual(j.agents, s.agents);
});
test("one server with a new random ending each time is one server", () => { const k = (n) => resolveServer(n).key; assert.equal(k("demoserverd511a839"), k("demoservera9596fd3")); assert.equal(k("preview-0a1b2c3d"), "preview"); for (const n of ["deadbeef", "database", "chrome-devtools", "api-20261224"]) assert.equal(k(n), n); });
test("Cursor's own browser counts, its other built-in servers do not", () => { assert.equal(resolveServer("cursor-ide-browser").id, "cursor-browser"); assert.equal(resolveServer("cursor-app-control").housekeeping, true); });
