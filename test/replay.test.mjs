// MCP Apps the page tries to show again: the page of the app, and the input and result of its calls, all from files on this computer.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { scan, summarize, toShare } from "../plugin/scripts/collect.mjs";
import { loads, replays, whole } from "../plugin/scripts/replay.mjs";
import { answer, aside, deal, rich } from "../page/src/replay.js";
import { share } from "../page/src/layouts.js";
import { at, claudeCall, claudeResult, codexCall } from "./home.mjs";

const home = mkdtempSync(join(tmpdir(), "mcp-wrapped-replay-")); test.after(() => rmSync(home, { recursive: true, force: true }));
const put = (path, lines) => { const p = join(home, path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, lines.map((l) => JSON.stringify(l)).join("\n") + "\n"); };
const when = at("05-04"), later = at("05-06"), ID = "1b2c3d4e-0000-4000-8000-00000000abcd";
const page = (uri, text, mimeType = "text/html;profile=mcp-app") => ({ contents: [{ uri, mimeType, text }] });
const read = (id, answer) => [{ ...claudeCall(id, when, "ReadMcpResourceTool"), message: { role: "assistant", content: [{ type: "tool_use", id, name: "ReadMcpResourceTool", input: { server: "x", uri: answer.contents[0].uri } }] } }, claudeResult(id, when, { content: JSON.stringify(answer) }, { toolUseResult: answer })];
const chart = '<html><head><script src="https://charts.example/app.js"></script></head><body>CHART-PAGE</body></html>';
const drew = (id, t, points, more = {}) => codexCall(id, t, "charts", "draw_chart", { mcpAppResourceUri: "ui://charts/view.html", arguments: { of: id }, result: { content: [{ type: "text", text: "ok" }], structuredContent: { points } }, ...more });

put(".codex/sessions/2026/05/04/a.jsonl", [drew("full", when, Array.from({ length: 60 }, (_, i) => [`day ${i}`, i % 5 ? 0 : i + 1])), drew("one", later, [169.7]), drew("empty", later, Array.from({ length: 60 }, (_, i) => [`day ${i}`, 0])), drew("broken", later, [7, 8, 9, 10, 11, 12], { status: "failed" }), codexCall("lost", when, "maps", "open_map", { mcpAppResourceUri: "ui://maps/view.html" })]);
const apps = process.platform === "darwin" ? "Library/Application Support" : process.platform === "win32" ? "AppData/Roaming" : ".config";
put(`${apps}/Claude/claude-code-sessions/a/b/local_1.json`, [{ remoteMcpServersConfig: [{ uuid: ID, name: "Whiteboard", tools: [{ name: "open_board", _meta: { ui: { resourceUri: "ui://board/app.html" } } }] }] }]);
put(".claude/projects/p/s1.jsonl", [
  claudeCall("b1", when, `mcp__${ID}__open_board`), claudeResult("b1", when, { content: [{ type: "text", text: "BOARD-RESULT" }] }, { mcpMeta: { structuredContent: { shapes: 4 } } }),
  ...read("r1", page("ui://charts/view.html", chart)), ...read("r2", page("ui://board/app.html", "<html><body>BOARD-PAGE</body></html>")), ...read("r3", page("ui://notes/plain.html", "<html>NOT-AN-APP</html>", "text/html")), ...read("r4", page("notes://today", "a real resource", "text/plain")),
]);
// Goose keeps its chats in a database, and the pages of apps in a folder.
const goose = process.platform === "win32" ? ["AppData/Roaming/Block/goose/data", "AppData/Roaming/Block/goose/config"] : [".local/share/goose", ".config/goose"];
mkdirSync(join(home, goose[0], "sessions"), { recursive: true }); const db = new DatabaseSync(join(home, goose[0], "sessions/sessions.db")); db.exec("CREATE TABLE messages (session_id TEXT, created_timestamp INTEGER, content_json TEXT)");
for (const m of [[{ type: "toolRequest", id: "g1", toolCall: { status: "success", value: { name: "finder__find_server", arguments: { q: "books" } } }, _meta: { ui: { resourceUri: "ui://finder/list.html" } } }], [{ type: "toolResponse", id: "g1", toolResult: { status: "success", value: { content: [{ type: "text", text: "GOOSE-RESULT" }], isError: false } } }]]) db.prepare("INSERT INTO messages VALUES (?, ?, ?)").run("20260504_1", Date.parse(when) / 1000, JSON.stringify(m)); db.close();
put(`${goose[1]}/mcp-apps-cache/finder_1.json`, [{ uri: "ui://finder/list.html", mimeType: "text/html;profile=mcp-app", text: "<html><body>GOOSE-PAGE</body></html>", mcpServers: ["finder"] }]);
const found = await scan({ env: {}, home }), s = summarize(found, 2026), got = await replays(found, 2026), by = (l) => got.shown.find((x) => x.tool === l);

test("an app is shown with its page, and the input and result of its calls", () => {
  assert.equal(got.shown.length, 3); const b = by("open_board"); const [c] = b.calls; assert.match(b.html, /BOARD-PAGE/); assert.equal(b.label, "Whiteboard"); assert.equal(b.calls.length, 1); assert.equal(c.d, "2026-05-04"); assert.equal(c.result.structuredContent.shapes, 4); assert.equal(c.result.content[0].text, "BOARD-RESULT"); assert.equal(c.input.q, "SECRET-ARGUMENT"); assert.ok(s.opened.some((x) => x.key === c.key && x.tool === "open_board" && x.n === 1));
});
test("Goose's saved apps are shown too", () => { const g = by("find_server"); assert.match(g.html, /GOOSE-PAGE/); assert.deepEqual(g.calls[0].input, { q: "books" }); assert.equal(g.calls[0].result.content[0].text, "GOOSE-RESULT"); });
test("every chart is kept, the one with data first, and a failed one never shows", () => { const c = by("draw_chart").calls; assert.deepEqual(c[0].input, { of: "full" }); assert.equal(c[0].result.structuredContent.points.length, 60); assert.deepEqual(c.map((x) => x.input.of).sort(), ["empty", "full", "one"]); });
test("the code and styles an app names are put into its page, all of them or none", async () => {
  const files = { "https://a.example/x.js": "go('</script>', '$&')", "https://a.example/x.css": "b{color:red}" }, get = async (u) => files[u] ?? null, html = '<head><link rel="stylesheet" href="https://a.example/x.css"></head><script src="https://a.example/x.js"></script>', got = await whole(html, get);
  assert.deepEqual(loads(got), []); assert.match(got, /b\{color:red\}/); assert.ok(got.includes("'$&'")); assert.equal(got.match(/<\/script>/g).length, 1);
  for (const other of ['<script src="https://a.example/gone.js"></script>', '<script type="module" src="https://a.example/x.js"></script>']) assert.equal(await whole(other, get), other);
});
test("each big dot is a call of its own, and those that are saved come first", () => {
  const apps = [{ tool: "a", calls: [{ key: "a" }, { key: "a" }] }, { tool: "c", calls: [{ key: "c" }] }], d = deal(10, ["a", "b", "c"].map((k, i) => ({ key: k, tool: k, n: 50 - i * 15 - (i > 1 ? 0 : i * 5) })), share, apps);
  assert.deepEqual(d.map((x) => x.of.key).join(""), "aaaaabbbcc"); assert.deepEqual(d.map((x) => apps.flatMap((y) => y.calls).indexOf(x.call)), [0, 1, -1, -1, -1, -1, -1, -1, 2, -1]); assert.equal(d[2].app, apps[0]); assert.equal(d[5].app, null);
  // The same tool on a server with another name lends its call to a dot that has none, so that no app goes missing.
  const two = [{ tool: "get-budget-data", calls: [{ key: "y\nget-budget-data" }, { key: "y\nget-budget-data" }] }], e = deal(3, [{ key: "x\nget-budget-data", tool: "get-budget-data", n: 90 }, { key: "y\nget-budget-data", tool: "get-budget-data", n: 1 }], share, two); assert.deepEqual(e.map((x) => Boolean(x.call)), [true, false, true]);
});
test("the other dots make room for an open app and stay in the window", () => {
  const w = 600, h = 400, c = { x: 220, y: 150 }; for (let x = 5; x < w; x += 23) for (let y = 5; y < h; y += 23) { const [a, b, k] = aside(x, y, c, 180, 110, w, h); if (x === c.x && y === c.y) continue; assert.ok(Math.abs(a - c.x) >= 179.9 || Math.abs(b - c.y) >= 109.9, `${x},${y} is under the app`); assert.ok(a >= -0.1 && a <= w + 0.1 && b >= -0.1 && b <= h + 0.1 && k >= 0 && k <= 1); }
  assert.deepEqual(aside(10, 20, c, 0, 0, w, h), [10, 20, 1]);
});
test("an app whose page isn't here is listed", () => assert.deepEqual(got.missing.map((x) => [x.uri, x.n]), [["ui://maps/view.html", 1]]));
test("an app that repeats its call gets the saved result, and nothing else", () => {
  const app = { tool: "get_data", input: { metric: "retention" }, result: { content: [] } };
  assert.equal(answer(app, { name: "get_data", arguments: { metric: "retention", rows: 12 } }), app.result);
  for (const x of [{ name: "get_data", arguments: { metric: "revenue" } }, { name: "get_data" }, { name: "delete_data", arguments: { metric: "retention" } }, undefined]) assert.equal(answer(app, x), null);
});
test("arguments that a gateway wrapped are taken out", async () => {
  const c = { id: "cx:gw", agent: "codex", path: join(home, "gw.jsonl"), server: "charts", tool: "draw_chart", app: "ui://charts/view.html", t: Date.parse(when) }; put("gw.jsonl", [drew("gw", when, [1, 2, 3], { arguments: { tool_id: "tool::charts::draw_chart", arguments: { of: "wrapped" } } })]);
  assert.deepEqual((await replays({ calls: [c], pages: [{ uri: c.app, html: chart }] }, 2026)).shown[0].calls[0].input, { of: "wrapped" });
});
test("only pages marked as MCP Apps are kept", () => assert.deepEqual(found.pages.map((x) => x.uri).sort(), ["ui://board/app.html", "ui://charts/view.html", "ui://finder/list.html"]));
test("fetching an app's page isn't use of a resource", () => assert.equal(s.features.find((x) => x.f === "resources").n, 1));
test("a page says where its code comes from", () => { assert.deepEqual(loads(chart), ["https://charts.example"]); assert.deepEqual(loads('<script src="http://a.example/x.js"></script><img src="https://b.example/x.png"><link href=\'https://c.example/a.css\'><script src="https://c.example/b.js">'), ["https://c.example"]); });
test("nothing of it goes into a shared page, or into the numbers", () => { for (const x of [toShare(s), s]) assert.doesNotMatch(JSON.stringify(x), /PAGE|RESULT|ARGUMENT|ui:\/\/|mcp-wrapped-replay/); });

const cli = (...more) => { const out = join(home, "page.html"), r = spawnSync(process.execPath, [fileURLToPath(new URL("../plugin/scripts/cli.mjs", import.meta.url)), "--no-open", "--year", "2026", "--out", out, ...more], { env: { PATH: process.env.PATH, HOME: home, USERPROFILE: home }, encoding: "utf8" }); return { ...r, page: readFileSync(out, "utf8"), rule: /Content-Security-Policy" content="([^"]*)"/.exec(readFileSync(out, "utf8"))[1] }; };
test("the page may load code from the apps in it and nowhere else, and can't send anything", () => {
  const r = cli(); assert.equal(r.status, 0, r.stderr); assert.match(r.page, /CHART-PAGE/); assert.match(r.stdout, /App page not on this computer: ui:\/\/maps\/view\.html/);
  assert.match(r.rule, /default-src 'none'; script-src 'unsafe-inline' https:\/\/charts\.example;/); assert.deepEqual([...new Set(r.rule.match(/https?:[^ ;]+/g))], ["https://charts.example", "https://mcpwrapped.dev/api/compare", "https://mcpwrapped.dev/api/totals"]); assert.match(r.rule, /connect-src https:\/\/mcpwrapped\.dev\/api\/compare https:\/\/mcpwrapped\.dev\/api\/totals$/); assert.doesNotMatch(r.rule, /frame-src/);
  assert.doesNotMatch(r.page.slice(r.page.indexOf('id="data"')), new RegExp(home.replace(/[\\/.]/g, ".")));
});
test("--no-apps leaves them out", () => { const r = cli("--no-apps"); assert.equal(r.status, 0, r.stderr); assert.doesNotMatch(r.page, /CHART-PAGE|BOARD-RESULT|charts\.example/); });
test("the call with the most in it comes first", () => { const r = (x) => rich({ structuredContent: x }); assert.ok(r({ a: [1, 2, 3, 4] }) > r({ a: [1, 1, 1, 0] })); assert.ok(r({ a: [0, 0, 0] }) < r({ a: [0, 7] })); assert.ok(r({ found: "three different words here" }) > r({ found: "nothing" })); assert.equal(rich(undefined), 0); assert.ok(rich({ content: [{ type: "text", text: "some words here" }] }) > 0); });
