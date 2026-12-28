// MCP's extensions, in each form an app leaves behind, and how servers sign in.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { scan, summarize, toShare } from "../plugin/scripts/collect.mjs";
import { signInLine } from "../plugin/scripts/catalog.mjs";
import { codexServers, kindOf } from "../plugin/scripts/signin.mjs";
import { rows } from "../plugin/scripts/sqlite.mjs";
import { at, claudeCall, claudeResult, codexCall } from "./home.mjs";

const mac = process.platform === "darwin", home = mkdtempSync(join(tmpdir(), "mcp-wrapped-ext-")); test.after(() => rmSync(home, { recursive: true, force: true }));
const put = (path, lines) => { const p = join(home, path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, lines.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n") + "\n"); return p; };
const apps = mac ? "Library/Application Support" : process.platform === "win32" ? "AppData/Roaming" : ".config", caches = mac ? "Library/Caches/claude-cli-nodejs" : process.platform === "win32" ? "AppData/Local/claude-cli-nodejs/Cache" : ".cache/claude-cli-nodejs";
const when = at("05-04"), ID = "1b2c3d4e-0000-4000-8000-00000000abcd", ok = (id, name) => [claudeCall(id, when, name), claudeResult(id, when)], bad = (id, name) => [claudeCall(id, when, name), claudeResult(id, when, { is_error: true })];

put(".claude/projects/p/s1.jsonl", [
  ...ok("e1", "mcp__alerts__watch_event"), ...ok("e2", "mcp__alerts__unwatch_event"), ...bad("e3", "mcp__alerts__watch_event"),
  ...ok("k1", "mcp__mcp-skills__load_skill"), ...ok("k2", "mcp__tickets__sk_load_skill"), ...ok("k3", "mcp__tickets__make_skill"), ...bad("k4", "mcp__mcp-skills__load_skill"),
  ...ok("t1", "mcp__mcp-tasks__run_task"), ...ok("t2", "mcp__builds__run_task"), ...ok("t3", "mcp__mcp-tasks__reply_to_task_choice"),
  { type: "attachment", uuid: "n1", timestamp: when, attachment: { type: "queued_command", prompt: "SECRET-PROMPT", origin: { kind: "task-notification", mcpTask: { description: "SECRET-TASK" } } } },
  { type: "user", uuid: "n2", timestamp: when, message: { role: "user", content: 'they wrote "mcpTask":{ in prose' } },
  ...ok("f1", "mcp__files__call_file_tool"), ...ok("c1", "mcp__mcp-server-cards__discover_mcp_servers"),
  ...ok("r1", "ReadMcpResourceTool"), ...bad("r2", "ReadMcpResourceTool"), ...ok("r3", "ReadMcpResourceDirTool"), ...ok("r4", "ListMcpResourcesTool"),
  ...ok("a1", `mcp__${ID}__find`), ...ok("a2", "mcp__claude_ai_Whiteboard__find"), ...ok("o1", "mcp__plugin_metrics_metrics__find"), ...ok("w1", "mcp__weather__find"), ...ok("l1", "mcp__localdb__find"), ...ok("h1", "mcp__house__find"),
]);
put(".codex/sessions/2026/05/04/r.jsonl", [
  codexCall("x1", when, "docs", "read_mcp_resource"), codexCall("x2", when, "docs", "list_mcp_resources"), codexCall("x3", when, "docs", "read_mcp_resource", { status: "failed" }),
  codexCall("x4", when, "codex_apps", "google_drive.upload_file"), codexCall("x5", when, "codex_apps", "gmail.send_email"), codexCall("x6", when, "printer", "print"),
  { timestamp: when, type: "event_msg", payload: { type: "mcp_tool_call_end", call_id: "x7", invocation: { server: "printer", tool: "status" }, result: { Ok: { content: [] } } } },
]);
const needs = (k, mark = {}) => ({ type: "object", properties: { [k]: { type: "string", ...mark } }, required: [k] });
put(".codex/cache/codex_apps_tools/a.json", [{ tools: [
  { server_name: "codex_apps", tool: { name: "google_drive.upload_file", inputSchema: needs("file_uri"), _meta: { "openai/fileParams": ["file_uri"] } } },
  { server_name: "codex_apps", tool: { name: "gmail.send_email", inputSchema: needs("to"), _meta: { "openai/fileParams": ["attachments"] } } },
  { server_name: "printer", tool: { name: "print", inputSchema: needs("file", { "x-mcp-file": { accept: ["application/pdf"] } }) } }] }]);
put(`${apps}/Code/User/workspaceStorage/w/chatSessions/c.json`, [{ requests: [{ timestamp: Date.parse(when), response: [
  { kind: "elicitationSerialized", title: { value: "Request for input" }, subtitle: "forms (MCP Server)", message: { value: "SECRET-QUESTION" }, state: "accepted" },
  { kind: "elicitationSerialized", title: { value: "Run a command outside the sandbox?" }, subtitle: "", message: { value: "" }, state: "rejected" }] }] }]);

try {
  const db = join(home, ".codex", "logs_2.sqlite"), line = (id) => `INSERT INTO logs VALUES (NULL, ${Math.floor(Date.parse(when) / 1000)}, 5000000, 'codex_core::session::handlers', 'operation="resolve_elicitation" id=String("${id}"), decision: Accept SECRET-ANSWER')`;
  const sql = ["CREATE TABLE logs (id INTEGER PRIMARY KEY, ts INTEGER, ts_nanos INTEGER, target TEXT, feedback_log_body TEXT)", line("codex-mcp-elicitation-1"), line("mcp_tool_call_approval_call_9")];
  try { const { DatabaseSync } = await import("node:sqlite"); const d = new DatabaseSync(db); sql.forEach((q) => d.exec(q)); d.close(); } catch { execFileSync("sqlite3", [db, sql.join(";")]); }
  rows(db, "SELECT 1");
} catch { rmSync(join(home, ".codex", "logs_2.sqlite"), { force: true }); }
const asked = (t, content) => `${t} info [x] Sending server response id=1 method=mcpServer/elicitation/request response={"action":"accept","content":${content},"_meta":null}`;
put("Library/Logs/com.openai.codex/2026/05/04/codex-desktop-1-t0-i1.log", [asked(when, '{"decision":"SECRET-ANSWER"}'), asked(at("05-04", 12), '{"size":"SECRET-ANSWER"}'), asked(at("05-04", 13), "null")]);

const log = (server, n, ...lines) => put(`${caches}/-proj/mcp-logs-${server}/2026-05-0${n}.jsonl`, lines.map((debug) => ({ debug, timestamp: when })));
const via = (t) => `Successfully connected (transport: ${t}) in 20ms`;
log("plugin-metrics-metrics", 1, "Returning tokens", via("http")); log("plugin-metrics-metrics", 2, via("http")); log("weather", 1, "No token data found", via("http"));
log("alerts", 1, 'HTTP transport options: {"url":"https://SECRET-HOST","headers":{"Authorization":"[REDACTED]"}}', via("http")); log("localdb", 1, via("stdio")); log("never-called", 1, via("stdio"));
put(".claude.json", [{ mcpServers: { house: { url: "https://SECRET-HOST/mcp?api_key=SECRET-KEY" }, localdb: { command: "db", env: { DB_PATH: "SECRET-PATH" } } } }]);
put(".codex/config.toml", ['model = "x"', "[mcp_servers.printer]", 'command = "SECRET-COMMAND"', "[mcp_servers.printer.env]", 'PRINTER_API_KEY = "SECRET-KEY"']);

const found = await scan({ home, env: {}, threads: 1 }), s = summarize(found, 2026), n = Object.fromEntries(s.features.map((x) => [x.f, x.n]));
test("reads everything", () => assert.equal(found.unreadable, 0));
test("events and skills count on any server that offers them, once for each that worked", () => { assert.equal(n.events, 1); assert.equal(n.skills, 2); assert.ok(s.servers.some((x) => x.label === "mcp-skills")); });
test("tasks count from Claude Code's own notes and from a tasks plugin", () => assert.equal(n.tasks, 2));
test("only the MCP extension's uploads count, not a ChatGPT connector's own", () => { assert.equal(n.files, 2); assert.ok(found.calls.some((c) => c.tool === "upload_file")); });
test("resources, folders of resources and Server Cards", () => { assert.equal(n.resources, 2); assert.equal(n.filesystem, 1); assert.equal(n.cards, 1); });
test("reading a resource is not a tool call", () => assert.ok(!s.servers.some((x) => x.label === "docs")));
test("a server's question counts once, and an app's own questions don't", () => assert.equal(n.elicitation, 4));
test("nothing uses an app here", () => assert.equal(n.apps, undefined));
test("sign-in counts only servers that were called, each once", () => assert.deepEqual(Object.fromEntries(s.signIn.map((x) => [x.k, x.n])), { oauth: 1, key: 3, account: 4, none: 1, local: 1 }));
test("sign-in stays off a shared page", () => assert.doesNotMatch(JSON.stringify(toShare(s)), /signIn|oauth/i));
test("keeps no secrets", () => assert.doesNotMatch(JSON.stringify([found, s]), /SECRET/));
test("says how servers sign in", () => {
  const say = (o) => signInLine(Object.entries(o).map(([k, n]) => ({ k, n })));
  assert.equal(say({ oauth: 1, key: 9, account: 17, none: 7, local: 12 }), "17 servers sign in through Claude or ChatGPT, 9 with a key or token and 1 with OAuth. 19 ask for no sign-in, 12 of them on this computer.");
  assert.equal(say({ key: 1 }), "1 server signs in with a key or token."); assert.equal(say({ local: 1 }), "1 server asks for no sign-in, and runs on this computer."); assert.equal(say({ none: 2 }), "2 servers ask for no sign-in."); assert.equal(say({ oauth: 2, local: 3 }), "2 servers sign in with OAuth. 3 ask for no sign-in, all on this computer.");
});
test("tells the kind of sign-in from a settings entry", () => {
  for (const [v, k] of [[{ url: "https://a.example" }, null], [{ url: "https://a.example", headers: { "X-API-Key": "x" } }, "key"], [{ url: "https://a.example", headers: { Accept: "x" } }, null], [{ url: "https://a.example", oauth: {} }, "oauth"], [{ command: "x", env: { KEYBOARD: "us" } }, "local"], [{ command: "x", args: ["--api-key", "y"] }, "key"], [{}, null], [null, null]]) assert.equal(kindOf(v), k, JSON.stringify(v));
  const c = codexServers('[mcp_servers."my db"]\ncommand = "x"\nenv = { "DB_TOKEN" = "y" }\n[mcp_servers.web]\nurl = "https://a.example"\nbearer_token_env_var = "T"\n[other]\nurl = "z"');
  assert.deepEqual(Object.entries(c).map(([k, v]) => [k, kindOf(v)]), [["my db", "key"], ["web", "key"]]);
});
