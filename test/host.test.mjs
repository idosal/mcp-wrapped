// Asking MCP servers for the pages of their apps.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { scan } from "../plugin/scripts/collect.mjs";
import { ask } from "../plugin/scripts/host.mjs";
import { replays } from "../plugin/scripts/replay.mjs";
import { at, codexCall } from "./home.mjs";

const APP = "text/html;profile=mcp-app", stops = [];
test.after(() => stops.forEach((f) => f()));
const folder = (files = {}) => { const home = mkdtempSync(join(tmpdir(), "mcp-wrapped-host-")); stops.push(() => rmSync(home, { recursive: true, force: true })); for (const [p, v] of Object.entries(files)) { mkdirSync(dirname(join(home, p)), { recursive: true }); writeFileSync(join(home, p), typeof v === "string" ? v : JSON.stringify(v)); } return home; };
const page = (uri, name) => ({ contents: [{ uri, mimeType: APP, text: `<html><body>${name}</body></html>` }] });

/** An MCP server over HTTP. "old" wants the handshake and a session, and answers in a stream. "new" has neither. */
async function serve(kind, give = page) {
  const seen = [], s = createServer(async (q, r) => {
    let body = ""; for await (const c of q) body += c; const m = body ? JSON.parse(body) : {}; seen.push({ m, method: q.method, headers: q.headers });
    const json = (x, status = 200) => { r.writeHead(status, { "content-type": "application/json" }); r.end(JSON.stringify({ jsonrpc: "2.0", id: m.id ?? null, ...x })); };
    if (kind === "new") return m.method === "resources/read" && q.headers["mcp-protocol-version"] === "2026-07-28" && q.headers["mcp-method"] === m.method && q.headers["mcp-name"] === m.params.uri && m.params._meta["io.modelcontextprotocol/protocolVersion"] === "2026-07-28" ? json({ result: give(m.params.uri, "NEW") }) : json({ error: { code: -32601, message: "no" } }, 404);
    if (q.method === "DELETE") { r.writeHead(200); return r.end(); }
    if (m.method === "initialize") { r.setHeader("mcp-session-id", "s-1"); return json({ result: { protocolVersion: "2025-06-18", capabilities: { resources: {} }, serverInfo: { name: "t", version: "1" } } }); }
    if (q.headers["mcp-session-id"] !== "s-1") return json({ error: { code: -32000, message: "no session" } }, 400);
    if (m.id === undefined) { r.writeHead(202); return r.end(); }
    r.writeHead(200, { "content-type": "text/event-stream" }); r.write(`event: message\ndata: {"jsonrpc":"2.0","method":"notifications/message","params":{}}\n\n`); r.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: m.id, result: give(m.params.uri, "OLD") })}\n\n`); // The stream stays open.
  });
  await new Promise((d) => s.listen(0, "127.0.0.1", d)); stops.push(() => { s.closeAllConnections(); s.close(); }); return { url: `http://127.0.0.1:${s.address().port}/mcp`, seen };
}
const want = (key, uri = `ui://${key}/view.html`) => ({ key, uri, label: key, n: 1 });

test("a server with the handshake gives its app's page, and its session is closed", async () => {
  const s = await serve("old"), home = folder({ ".claude.json": { mcpServers: { charts: { type: "http", url: s.url } } } }), got = await ask([want("charts")], { env: {}, home });
  assert.deepEqual(got, [{ uri: "ui://charts/view.html", html: "<html><body>OLD</body></html>" }]); assert.deepEqual(s.seen.map((x) => x.m.method ?? x.method), ["initialize", "notifications/initialized", "resources/read", "DELETE"]); assert.equal(s.seen[2].headers["mcp-protocol-version"], "2025-06-18");
});
test("a server without the handshake does too", async () => { const s = await serve("new"), home = folder({ ".cursor/mcp.json": { mcpServers: { charts: { url: s.url } } } }); assert.match((await ask([want("charts")], { env: {}, home }))[0].html, /NEW/); });
test("a server that runs as a command does too, and is stopped", async () => {
  const js = `process.stdin.on("data",(d)=>{for(const l of String(d).trim().split("\\n")){const m=JSON.parse(l);if(m.id===undefined)continue;console.log("starting up");console.log(JSON.stringify({jsonrpc:"2.0",id:m.id,result:m.method==="initialize"?{protocolVersion:"2025-11-25",capabilities:{},serverInfo:{name:"t",version:"1"}}:{contents:[{uri:m.params.uri,mimeType:"${APP}",blob:Buffer.from("<div>"+process.env.WHO+"</div>").toString("base64")}]}}))}});setInterval(()=>{},1000);require("fs").writeFileSync(process.env.PID_FILE,String(process.pid))`;
  const home = folder({ "server.cjs": js }), pid = join(home, "pid"); writeFileSync(join(home, ".claude.json"), JSON.stringify({ mcpServers: { charts: { command: process.execPath, args: [join(home, "server.cjs")], env: { WHO: "COMMAND", PID_FILE: pid } } } }));
  assert.equal((await ask([want("charts")], { env: {}, home }))[0].html, "<div>COMMAND</div>");
  const gone = () => { try { process.kill(Number(readFileSync(pid, "utf8")), 0); return false; } catch { return true; } }; for (let i = 0; i < 40 && !gone(); i++) await new Promise((d) => setTimeout(d, 50)); assert.ok(gone());
});
test("servers that need a key, are turned off, or come from a project are never asked", async () => {
  const s = await serve("old"), home = folder({ "work/.mcp.json": { mcpServers: { charts: { url: s.url } } }, ".claude.json": { projects: { "/x": { mcpServers: { charts: { url: s.url, headers: { Authorization: "Bearer SECRET" } } } } }, mcpServers: { charts: { url: s.url + "?api_key=SECRET" } } }, ".cursor/mcp.json": { mcpServers: { charts: { url: s.url, disabled: true } } }, ".codex/config.toml": `[mcp_servers.charts]\nurl = "${s.url}"\nbearer_token_env_var = "TOKEN"\n` });
  assert.deepEqual(await ask([want("charts")], { env: {}, home }), []); assert.equal(s.seen.length, 0);
});
test("only the server an app came from is asked, and only for that app", async () => {
  const a = await serve("old"), b = await serve("old"), home = folder({ ".codex/config.toml": `[mcp_servers.charts]\nurl = "${a.url}"\n[mcp_servers.maps]\nurl = "${b.url}"\n` });
  await ask([want("charts")], { env: {}, home }); assert.deepEqual(a.seen.filter((x) => x.m.method === "resources/read").map((x) => x.m.params), [{ uri: "ui://charts/view.html" }]); assert.equal(b.seen.length, 0);
});
test("a server named with --server is asked for everything that's missing, and the settings are left alone", async () => {
  const a = await serve("old"), b = await serve("old"), home = folder({ ".claude.json": { mcpServers: { charts: { url: a.url } } } });
  assert.equal((await ask([want("charts"), want("maps")], { extra: [b.url], settings: false, env: {}, home })).length, 2); assert.equal(a.seen.length, 0);
});
test("a dead server, or an answer that isn't an app, is skipped", async () => {
  const s = await serve("old", (uri) => ({ contents: [{ uri, mimeType: "text/html", text: "<html>PLAIN</html>" }] })), home = folder({ ".claude.json": { mcpServers: { charts: { url: s.url }, maps: { url: "http://127.0.0.1:9/mcp" }, games: { command: "no-such-command-here" } } } });
  assert.deepEqual(await ask([want("charts"), want("maps"), want("games")], { env: {}, home }), []); assert.ok(!existsSync(join(home, ".mcp-wrapped")));
});
test("a page it got is there on the next run, without asking", async () => {
  const s = await serve("new"), home = folder({ ".codex/sessions/2026/05/04/a.jsonl": JSON.stringify(codexCall("c1", at("05-04"), "charts", "draw_chart", { mcpAppResourceUri: "ui://charts/view.html", arguments: {}, result: { content: [{ type: "text", text: "ok" }], structuredContent: { points: [1, 2, 3] } } })) + "\n", ".claude.json": { mcpServers: { charts: { url: s.url } } } });
  const first = await scan({ env: {}, home }); assert.deepEqual((await replays(first, 2026)).missing.map((x) => x.uri), ["ui://charts/view.html"]);
  const got = await replays(first, 2026, (list) => ask(list, { env: {}, home })); assert.match(got.shown[0].html, /NEW/); assert.equal(got.missing.length, 0); assert.equal(readdirSync(join(home, ".mcp-wrapped", "apps")).length, 1);
  const n = s.seen.length, again = await replays(await scan({ env: {}, home }), 2026, () => assert.fail("asked again")); assert.match(again.shown[0].html, /NEW/); assert.equal(s.seen.length, n);
});
