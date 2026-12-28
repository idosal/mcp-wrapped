// Codex sessions as they are kept after a while: compressed. Also tools known only from Codex's own list, and VS Code's note of an app.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import * as zlib from "node:zlib";
import { scan, summarize } from "../plugin/scripts/collect.mjs";
import { at, claudeCall, codexCall } from "./home.mjs";

const home = mkdtempSync(join(tmpdir(), "mcp-wrapped-packed-")); test.after(() => rmSync(home, { recursive: true, force: true }));
const command = !spawnSync("zstd", ["--version"]).error, pack = zlib.zstdCompressSync ?? ((x) => spawnSync("zstd", ["-qc"], { input: x, maxBuffer: 1e9 }).stdout), skip = !zlib.zstdCompressSync && !command && "nothing here can compress";
const write = (path, data) => { const p = join(home, path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };
const text = (rows) => rows.map((r) => (typeof r === "string" ? r : JSON.stringify(r))).join("\n") + "\n";
const when = at("02-03"), asked = (id, more) => ({ timestamp: when, type: "response_item", payload: { type: "function_call", call_id: id, arguments: "SECRET-ARGUMENT", ...more } });
const apps = process.platform === "darwin" ? "Library/Application Support" : process.platform === "win32" ? "AppData/Roaming" : ".config";

if (!skip) {
  write(".codex/sessions/2026/02/03/a.jsonl.zst", pack(Buffer.from(text([asked("z1", { namespace: "mcp__maps__", name: "open_map" }), codexCall("z1", when, "maps", "open_map", { mcpAppResourceUri: "ui://maps/view.html" }), codexCall("z2", when, "maps", "open_map"), codexCall("z3", when, "codex_apps", "songs.play"), codexCall("z4", when, "codex_apps", "songs.pause")]))));
  write(".codex/archived_sessions/b.jsonl.zst", pack(Buffer.from(text([asked("q1", { name: "mcp__playwright__browser_navigate" }), asked("q2", { namespace: "mcp__tickets", name: "list" }), asked("q3", { name: "exec_command" })]))));
  // Too large to open in one go, with calls at both ends.
  const filler = JSON.stringify({ timestamp: when, type: "noise", x: randomBytes(1 << 20).toString("base64") });
  write(".codex/sessions/2026/02/03/large.jsonl.zst", pack(Buffer.from(text([codexCall("l1", when, "maps", "zoom"), ...Array(34).fill(0).map((_, i) => filler.slice(0, 40 + i) + randomBytes(1 << 20).toString("base64")), codexCall("l2", when, "maps", "zoom")]))));
  write(".codex/sessions/2026/02/03/broken.jsonl.zst", "not compressed at all");
}
write(".codex/cache/codex_apps_tools/x.json", JSON.stringify({ tools: [{ server_name: "codex_apps", tool: { name: "songs.play", _meta: { ui: { resourceUri: "ui://songs/player.html" } } } }, { server_name: "codex_apps", tool: { name: "songs.pause", _meta: { ui: { resourceUri: "internal://songs" } } } }, { server_name: "codex_apps", tool: { name: "songs.show_song_card", _meta: { ui: { resourceUri: "ui://songs/card.html" } } } }, { server_name: "codex_apps", tool: { name: "songs.queue", _meta: { "openai/outputTemplate": "ui://songs/queue.html" } } }] }));
write(".claude/projects/p/s1.jsonl", text([claudeCall("n1", when, "mcp__maps__open_map"), claudeCall("n2", when, "mcp__my-music__show_song_card"), claudeCall("n3", when, "mcp__my-music__play")]));
// A copy someone made of an older folder, with one call that is also in the new one.
write(".claude/projects copy/p/s0.jsonl", text([claudeCall("n1", when, "mcp__maps__open_map"), claudeCall("n0", when, "mcp__maps__zoom")]));
write(`${apps}/Code/User/workspaceStorage/w/chatSessions/c.json`, JSON.stringify({ requests: [{ timestamp: Date.parse(when), response: ["ui://arcade/view.html", undefined].map((resourceUri, i) => ({ kind: "toolInvocationSerialized", toolCallId: "v" + i, toolId: "mcp_arcade_play", source: { type: "mcp", label: "arcade" + i }, resultDetails: { mcpOutput: { content: [{ type: "image" }] } }, ...(resourceUri && { toolSpecificData: { mcpAppData: { resourceUri } } }) })) }] }));

const found = await scan({ home, env: {}, threads: 2 }), s = summarize(found, 2026), n = Object.fromEntries(s.features.map((x) => [x.f, x.n])), ids = found.calls.map((c) => c.id).sort();

test("reads compressed sessions, small and large, and reports one it cannot read", { skip }, () => { for (const id of ["cx:z1", "cx:z2", "cx:z3", "cx:z4", "cx:l1", "cx:l2"]) assert.equal(ids.filter((x) => x === id).length, 1, id); assert.equal(found.unreadable, 1); });
test("the oldest sessions count by what the agent asked for", { skip }, () => assert.deepEqual(found.calls.filter((c) => /cx:q/.test(c.id)).map((c) => `${c.server}/${c.tool}`).sort(), ["playwright/browser_navigate", "tickets/list"]));
test("reads a copied projects folder without counting a call twice", () => { assert.equal(ids.filter((x) => x === "n1").length, 1); assert.ok(ids.includes("n0")); });
test("a tool known to bring an app counts wherever it was called", { skip }, () => assert.equal(n.apps, 6)); // z1, z2, z3, n1, n2 and the VS Code call that names its app, but not n3
test("keeps no arguments", () => assert.doesNotMatch(JSON.stringify([found, s]), /SECRET/));
