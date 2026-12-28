// What can be seen while the history is still being read, in the browser and in a chat.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { scan, summarize, toShare } from "../plugin/scripts/collect.mjs";
import { together } from "../page/src/app.js";
import { follow as numbers } from "../page/src/live.js";
import { livePage } from "../plugin/scripts/make.mjs";
import { at, claudeCall, claudeResult, codexCall, makeHome } from "./home.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url)), homes = []; test.after(() => { for (const h of homes) rmSync(h, { recursive: true, force: true }); });
const home = () => { const h = makeHome(); homes.push(h); return h; }, blank = () => { const h = mkdtempSync(join(tmpdir(), "mcp-wrapped-live-")); homes.push(h); return h; };
const env = (h) => ({ PATH: process.env.PATH, HOME: h, USERPROFILE: h, BROWSER: "none" });
const put = (h, name, lines) => { const p = join(h, ".claude/projects/p", name); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, lines.map((l) => JSON.stringify(l)).join("\n") + "\n"); return p; };

test("the numbers grow while it reads, and never pass the final ones", async () => {
  const h = blank(), when = at("05-04"); for (let i = 0; i < 3000; i++) put(h, `${i}.jsonl`, [claudeCall(`c${i}`, when, `mcp__s${i % 9}__do`)]);
  const seen = [], r = await scan({ env: {}, home: h, every: 0, threads: 2, onPartial: (so, read, total) => seen.push([so.calls.length, read, total]) });
  assert.equal(r.calls.length, 3000); assert.ok(seen.length > 1); seen.reduce((a, b) => { assert.ok(b[0] >= a[0] && b[1] >= a[1] && b[1] <= b[2]); return b; });
});
test("stopping keeps what was read, and the next run reads only the rest", async () => {
  const h = blank(), when = at("05-04"), keep = join(h, "k", "read.json.gz"), stop = new AbortController(); for (let i = 0; i < 400; i++) put(h, `${i}.jsonl`, [claudeCall(`c${i}`, when, "mcp__a__do")]);
  const all = readdirSync(join(h, ".claude/projects/p")).reduce((n, f) => n + statSync(join(h, ".claude/projects/p", f)).size, 0);
  await assert.rejects(scan({ env: {}, home: h, keep, every: 0, threads: 1, signal: stop.signal, onPartial: (_, read) => read && stop.abort(new Error("enough")) }), /enough/);
  const r = await scan({ env: {}, home: h, keep }); assert.equal(r.calls.length, 400); assert.ok(r.bytes > 0 && r.bytes < all, `${r.bytes} of ${all}`);
});
test("stopping a later run keeps what was known before", async () => {
  const h = blank(), when = at("05-04"), keep = join(h, "k", "read.json.gz"), stop = new AbortController(); for (let i = 0; i < 200; i++) put(h, `${i}.jsonl`, [claudeCall(`c${i}`, when, "mcp__a__do")]); await scan({ env: {}, home: h, keep });
  let more = 0; for (let i = 200; i < 500; i++) more += statSync(put(h, `${i}.jsonl`, [claudeCall(`c${i}`, when, "mcp__a__do")])).size;
  await assert.rejects(scan({ env: {}, home: h, keep, every: 0, threads: 1, signal: stop.signal, onPartial: (_, read) => read && stop.abort(new Error("enough")) }), /enough/);
  const r = await scan({ env: {}, home: h, keep }); assert.equal(r.calls.length, 500); assert.ok(r.bytes < more, `${r.bytes} of ${more}`);
});
test("a call in two files counts once, as the earlier one, whatever order they are read in", async () => {
  const early = claudeCall("x", at("03-01"), "mcp__a__do"), late = claudeCall("x", at("07-01"), "mcp__a__do"), pad = Array.from({ length: 40 }, (_, i) => claudeCall(`p${i}`, at("06-01"), "mcp__a__do")), of = async (files) => { const h = blank(); for (const [n, l] of files) put(h, n, l); const keep = join(h, "k", "read.json.gz"), x = async () => (await scan({ env: {}, home: h, keep, threads: 1 })).calls.filter((c) => c.id.includes("x")).map((c) => c.t); return [await x(), await x()]; };
  const want = [Date.parse(at("03-01"))]; for (const files of [[["a.jsonl", [early]], ["b.jsonl", [late, ...pad]]], [["a.jsonl", [early, ...pad]], ["b.jsonl", [late]]]]) assert.deepEqual(await of(files), [want, want]);
});
test("the page opens before the reading starts, and ends up at the finished one", () => {
  const h = home(), r = spawnSync(process.execPath, [here("../plugin/scripts/cli.mjs"), "--year", "2026"], { encoding: "utf8", env: env(h) }), dir = join(h, ".mcp-wrapped/live"); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /12 calls to 7 MCP servers/);
  const left = readdirSync(dir); assert.equal(left.length, 1, "the numbers are gone again"); const page = readFileSync(join(dir, left[0]), "utf8"); assert.match(page, /location\.replace\("file:.*mcp-wrapped-2026\.html"/); assert.doesNotMatch(page, /maps/); assert.ok(existsSync(join(h, "mcp-wrapped-2026.html")));
  if (process.platform !== "win32") { assert.equal(statSync(join(dir, left[0])).mode & 0o777, 0o600); assert.equal(statSync(dir).mode & 0o777, 0o700); }
});

const connect = async (h, ui) => { const c = new Client({ name: "test", version: "1" }, { capabilities: ui ? { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } } : {} }); await c.connect(new StdioClientTransport({ command: process.execPath, args: [here("../plugin/scripts/server.mjs")], env: env(h) })); return c; };
const follow = async (c) => { let k = -1; for (let i = 0; i < 60; i++) { const u = (await c.callTool({ name: "read_wrapped", arguments: { year: 2026, seen: k } })).structuredContent; k = u.k; if (u.done || u.empty || u.stopped) return u; } throw new Error("it never finished"); };

test("in a host that shows apps, the tool answers at once and the page gets the numbers", async () => {
  const h = home(), c = await connect(h, true);
  try {
    const { tools } = await c.listTools(), by = Object.fromEntries(tools.map((t) => [t.name, t._meta?.ui])), uri = by.open_wrapped.resourceUri; assert.deepEqual([by.open_wrapped.visibility, by.read_wrapped.visibility, by.wrapped_in_browser.visibility], [undefined, ["app"], ["app"]]);
    const page = (await c.readResource({ uri })).contents[0]; assert.equal(page.mimeType, "text/html;profile=mcp-app"); assert.doesNotMatch(page.text.match(/<style>[^]*?<\/style>/)[0], /@font-face/); assert.doesNotMatch(page.text, /https?:\/\/(?!mcp-wrapped|json-schema|www\.w3|github)[a-z]+\.[a-z]+\/\S+\.(js|css)/);
    const r = await c.callTool({ name: "open_wrapped", arguments: { year: 2026 } }); assert.match(r.content[0].text, /open in the chat/); assert.doesNotMatch(JSON.stringify(r), /maps|calls to/);
    const u = await follow(c); assert.equal(u.data.local.calls, 12); assert.match(u.summary, /12 calls to 7 MCP servers/); assert.deepEqual(u.data.replays, []); assert.doesNotMatch(JSON.stringify(u), /SECRET/); assert.ok(existsSync(join(h, "mcp-wrapped-2026.html")));
    assert.match((await c.callTool({ name: "wrapped_in_browser", arguments: { year: 2026 } })).content[0].text, /Opened/);
  } finally { await c.close(); }
});
test("the server goes on when its folder is replaced while it runs", { skip: process.platform === "win32" && "Windows doesn't let go of a folder in use" }, async () => {
  const h = home(), old = join(h, "old-copy"); mkdirSync(old); const c = new Client({ name: "test", version: "1" }); await c.connect(new StdioClientTransport({ command: process.execPath, args: [here("../plugin/scripts/server.mjs")], cwd: old, env: env(h) }));
  try { rmSync(old, { recursive: true }); const r = await c.callTool({ name: "open_wrapped", arguments: { year: 2026 } }); assert.ok(!r.isError, r.content[0].text); assert.match(r.content[0].text, /12 calls to 7 MCP servers/); } finally { await c.close(); }
});
/** A home folder with calls to an app that stands on its own, and to one that loads its code from elsewhere. */
const withApps = () => {
  const h = home(), when = at("05-04"), write = (path, lines) => { const p = join(h, path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, lines.map((l) => JSON.stringify(l)).join("\n") + "\n"); }, noise = Array.from({ length: 60_000 }, () => Math.random().toString(36).slice(2, 12)).join("");
  const drew = (id, server) => codexCall(id, when, server, "draw", { mcpAppResourceUri: `ui://${server}/view.html`, arguments: { of: id }, result: { content: [{ type: "text", text: "ok" }], structuredContent: { points: [1, 2, 3] } } });
  const read = (id, uri, text) => { const a = { contents: [{ uri, mimeType: "text/html;profile=mcp-app", text }] }; return [{ ...claudeCall(id, when, "ReadMcpResourceTool"), message: { role: "assistant", content: [{ type: "tool_use", id, name: "ReadMcpResourceTool", input: { server: "x", uri } }] } }, claudeResult(id, when, { content: JSON.stringify(a) }, { toolUseResult: a })]; };
  write(".codex/sessions/2026/05/04/apps.jsonl", [drew("own-1", "charts"), drew("far-1", "atlas")]); write(".claude/projects/p/apps.jsonl", [...read("p1", "ui://charts/view.html", `<html><body>CHART-PAGE é ${noise}</body></html>`), ...read("p2", "ui://atlas/view.html", '<html><head><script type="module" src="https://atlas.example/app.js"></script></head></html>')]); return h;
};
test("a page in a chat gets its saved apps in parts, and learns which ones need the browser", async () => {
  const c = await connect(withApps(), true), ask = (app, part) => c.callTool({ name: "read_app", arguments: { year: 2026, app, part } });
  try {
    await c.callTool({ name: "open_wrapped", arguments: { year: 2026 } }); const { saved, replays } = (await follow(c)).data; assert.deepEqual(replays, []); assert.equal(saved.here.length, 1); assert.deepEqual(saved.away, ["atlas\ndraw"]);
    const parts = []; for (let i = 0, n = 1; i < n; i++) { const r = (await ask(saved.here[0], i)).structuredContent; n = r.parts; parts.push(Buffer.from(r.gz, "base64")); } assert.ok(parts.length > 1);
    const app = JSON.parse(gunzipSync(Buffer.concat(parts))); assert.match(app.html, /CHART-PAGE é/); assert.deepEqual(app.calls[0].input, { of: "own-1" }); assert.ok((await ask(9, 0)).isError);
  } finally { await c.close(); }
});
test("what a chat can't save or open itself, the server does, and nothing else", async () => {
  const h = home(), c = await connect(h, true), run = (name, args) => c.callTool({ name, arguments: args }), png = Buffer.concat([Buffer.from([0x89]), Buffer.from("PNG\r\n\x1a\n and the rest", "latin1")]), save = (id, bytes, more = {}) => run("save_file", { id, name: "mcp-wrapped-2026.png", part: bytes.toString("base64"), last: true, ...more });
  try {
    const by = Object.fromEntries((await c.listTools()).tools.map((t) => [t.name, t._meta?.ui.visibility])); for (const t of ["read_app", "save_file", "open_link"]) assert.deepEqual(by[t], ["app"]); await run("open_wrapped", { year: 2026 }); await follow(c);
    assert.equal((await save("in-parts", png.subarray(0, 10), { last: false })).isError, undefined); assert.ok(!existsSync(join(h, "mcp-wrapped-2026.png"))); assert.equal((await save("in-parts", png.subarray(10))).structuredContent.name, "mcp-wrapped-2026.png"); assert.deepEqual(readFileSync(join(h, "mcp-wrapped-2026.png")), png);
    assert.equal((await save("once-more", png)).structuredContent.name, "mcp-wrapped-2026-2.png"); assert.ok((await save("not-a-picture", Buffer.from("#!/bin/sh"))).isError);
    assert.ok(await save("compared", png, { name: "mcp-wrapped-compared.png" }).then((r) => r.isError, () => true)); assert.ok(await save("bad-name-2", png, { name: "mcp-wrapped-compared.mp4" }).then((r) => r.isError, () => true));
    for (const name of ["../mcp-wrapped-2026.png", ".zshrc", "mcp-wrapped-2026.sh"]) assert.ok(await save("bad-name-1", png, { name }).then((r) => r.isError, () => true), name); assert.deepEqual(readdirSync(h).filter((x) => /png|sh/.test(x)).sort(), ["mcp-wrapped-2026-2.png", "mcp-wrapped-2026.png"]);
    const open = async (url) => !(await run("open_link", { year: 2026, url })).isError, site = "https://mcpwrapped.dev"; assert.ok(await open("https://github.com/modelcontextprotocol/ext-apps/pull/12")); assert.ok(await open(`${site}/share#eyJ2IjoxfQ`));
    for (const url of ["https://example.com/", "file:///etc/hosts", `${site}/share#a&calc`, `${site}.example.com/share#a`, "https://github.com/someone/else/pull/1", "https://github.com/modelcontextprotocol/ext-apps/pull/1?x=1"]) assert.ok(!(await open(url)), url);
  } finally { await c.close(); }
});
test("in a host that shows no apps, the tool opens the browser and gives the numbers", async () => {
  const h = home(), c = await connect(h, false);
  try { const r = await c.callTool({ name: "open_wrapped", arguments: { year: 2026 } }); assert.match(r.content[0].text, /in the user's browser\.\n12 calls to 7 MCP servers/); assert.doesNotMatch(r.content[0].text, /SECRET/); } finally { await c.close(); }
});
test("sharing opens the page at the card, and uploads nothing", async () => {
  const c = await connect(home(), true), share = () => c.callTool({ name: "share_wrapped", arguments: { year: 2026 } });
  try {
    const tool = (await c.listTools()).tools.find((t) => t.name === "share_wrapped"); assert.equal(tool._meta.ui.visibility, undefined); const r = await share(); assert.deepEqual(r.structuredContent, { year: 2026, at: "card" }); assert.match(r.content[0].text, /open in the chat.*nothing is uploaded until the user presses Publish/); assert.doesNotMatch(r.content[0].text, /https?:/);
    // The second time, the numbers are there at once.
    await follow(c); await share(); assert.equal((await c.callTool({ name: "read_wrapped", arguments: { year: 2026 } })).structuredContent.done, true);
  } finally { await c.close(); }
  const h = home(), b = await connect(h, false); try { const r = await b.callTool({ name: "share_wrapped", arguments: { year: 2026 } }); assert.match(r.content[0].text, /in the user's browser, at their card\..*\n12 calls to 7 MCP servers/); } finally { await b.close(); }
  const p = livePage(join(h, "x.html"), { at: "card" }); assert.match(readFileSync(p.file, "utf8"), /"at":"card"/);
});
test("the server says so when there is nothing to show", async () => {
  for (const ui of [true, false]) { const c = await connect(blank(), ui); try { const r = await c.callTool({ name: "open_wrapped", arguments: { year: 2026 } }); if (ui) assert.equal((await follow(c)).empty, true); else assert.match(r.content[0].text, /no MCP calls from 2026/); } finally { await c.close(); } }
});

test("each app's plugin starts the same server, and all versions agree", async () => {
  const read = (p) => JSON.parse(readFileSync(here(p), "utf8")), root = here("../plugin"), shared = read("../plugin/mcp.json").mcpServers["mcp-wrapped"], claude = read("../plugin/.mcp.json").mcpServers["mcp-wrapped"];
  assert.deepEqual([read("../plugin/plugin.json").version, read("../plugin/.claude-plugin/plugin.json").version], [read("../package.json").version, read("../package.json").version]);
  for (const { args, cwd } of [{ args: shared.args, cwd: join(root, shared.cwd) }, { args: claude.args.map((a) => a.replace("${CLAUDE_PLUGIN_ROOT}", root)), cwd: tmpdir() }]) {
    const c = new Client({ name: "test", version: "1" }); await c.connect(new StdioClientTransport({ command: process.execPath, args, cwd, env: env(blank()) }));
    try { assert.deepEqual((await c.listTools()).tools.map((t) => t.name), ["open_wrapped", "share_wrapped", "get_results", "get_public_statistics", "read_public", "read_wrapped", "read_app", "wrapped_in_browser", "save_file", "open_link"]); assert.equal(c.getServerVersion().version, read("../package.json").version); } finally { await c.close(); }
  }
});
test("the skill uses the plugin's server and runs no script", () => { const s = readFileSync(here("../plugin/skills/mcp-wrapped/SKILL.md"), "utf8"); assert.match(s, /`open_wrapped`/); assert.doesNotMatch(s, /Bash|cli\.mjs|CLAUDE_PLUGIN_ROOT/); });

test("a pair of servers with a private one in it has its line on the page, and stays out of what is shared", () => {
  const day = (d, h) => new Date(2026, 4, d, h).getTime(), of = (other) => { const st = summarize({ calls: [1, 2, 3].flatMap((d) => ["github", other].map((server, i) => ({ t: day(d, 9 + i), server, tool: "list", agent: "codex", session: `s${d}` }))) }, 2026); return { mode: "local", share: toShare(st), local: st, replays: [] }; };
  assert.deepEqual(together(of("playwright")), ["GitHub + Playwright", "Most often together, in 3 sessions"]);
  const own = of("acme-payroll"); assert.equal(own.share.pair, null); assert.deepEqual(together(own), ["acme-payroll + GitHub", "Most often together, in 3 sessions"]); assert.equal(together({ mode: "shared", share: own.share }), null);
});
test("the page stops asking when it can't show the numbers, and asks again only when no answer came", async () => {
  let asked = 0; const wait = async () => {}, last = { k: 3, done: true };
  await assert.rejects(numbers(async (seen) => { if (++asked > 50) throw new Error("it never stops"); return seen === 3 ? { k: 3 } : last; }, () => { throw new Error("no slide"); }, wait), /no slide/); assert.equal(asked, 1);
  asked = 0; const got = []; await numbers(async () => { if (++asked < 4) throw new Error("no answer"); return last; }, (u) => got.push(u), wait); assert.deepEqual([asked, got], [4, [last]]);
  asked = 0; got.length = 0; await numbers(async () => { asked++; throw new Error("no answer"); }, (u) => got.push(u), wait); assert.deepEqual([asked, got], [5, [{ stopped: true }]]);
});
