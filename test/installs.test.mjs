import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import test from "node:test";
import { crc32, inflateRawSync } from "node:zlib";
import { bundle } from "../page/bundle.mjs";
import { APPS, RUN } from "../page/src/installs.js";
import { mark } from "../page/src/marks.js";

const root = new URL("../", import.meta.url), server = { command: "npx", args: ["-y", "@idosal/mcp-wrapped", "--mcp"] }, of = (app) => APPS.find((x) => x.app === app);
/** The files of a zip, by its own list. */
function open(z) {
  const end = z.lastIndexOf("PK\x05\x06"), out = new Map(); let at = z.readUInt32LE(end + 16);
  for (let i = z.readUInt16LE(end + 10); i--; ) {
    assert.equal(z.toString("latin1", at, at + 4), "PK\x01\x02"); const crc = z.readUInt32LE(at + 16), packed = z.readUInt32LE(at + 20), size = z.readUInt32LE(at + 24), n = z.readUInt16LE(at + 28), first = z.readUInt32LE(at + 42), name = z.toString("utf8", at + 46, at + 46 + n);
    assert.equal(z.toString("utf8", first + 30, first + 30 + n), name); const from = first + 30 + n + z.readUInt16LE(first + 28), data = inflateRawSync(z.subarray(from, from + packed)); assert.equal(data.length, size); if (crc32) assert.equal(crc32(data), crc, name);
    out.set(name, data); at += 46 + n + z.readUInt16LE(at + 30) + z.readUInt16LE(at + 32);
  }
  return out;
}

test("each install link carries the command that starts the server", () => {
  const cursor = new URL(of("Grok Build (Cursor)").link); assert.equal(cursor.searchParams.get("name"), "mcp-wrapped"); assert.deepEqual(JSON.parse(atob(cursor.searchParams.get("config"))), server);
  assert.deepEqual(JSON.parse(decodeURIComponent(of("VS Code").link.split("?")[1])), { name: "mcp-wrapped", ...server });
  const goose = new URL(of("Goose").link).searchParams; assert.deepEqual([goose.get("cmd"), goose.getAll("arg")], [server.command, server.args]);
  assert.deepEqual(JSON.parse(new URL(of("Kiro").link).searchParams.get("config")), server);
  for (const x of APPS) { assert.equal([x.link, x.file, x.paste].filter(Boolean).length, 1, x.app); assert.match(mark(x.app), /^<svg .*<\/svg>$/); }
});

test("the readme's links and settings start the same server", () => {
  const text = readFileSync(new URL("README.md", root), "utf8").replaceAll("\r\n", "\n"), link = (host) => new URL(text.match(new RegExp(`\\((https://${host}/[^)]+)\\)`))[1]).searchParams;
  assert.deepEqual(JSON.parse(atob(link("cursor.com").get("config"))), server); assert.deepEqual(JSON.parse(link("kiro.dev").get("config")), server); assert.deepEqual(JSON.parse(decodeURIComponent(link("vscode.dev").get("url").split("?")[1])), { name: "mcp-wrapped", ...server });
  assert.deepEqual(JSON.parse(text.match(/```json\n(\{\n  "mcpServers"[^`]+)```/)[1]).mcpServers, { "mcp-wrapped": server }); assert.ok(text.includes(`\n${RUN}\n`)); for (const { app, paste } of APPS) if (paste) assert.ok(text.includes("```\n" + paste + "\n```"), `${app}: one paste, the same as on the website`);
});

test("the file for Claude Desktop has everything the server needs", async () => {
  const z = bundle(root), files = open(z), m = JSON.parse(files.get("manifest.json")), dir = mkdtempSync(join(tmpdir(), "mcp-wrapped-bundle-")); assert.deepEqual(bundle(root), z, "the same files make the same zip");
  for (const [name, data] of files) { const to = join(dir, name); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, data); }
  const { command, args } = m.server.mcp_config; assert.equal(command, "node"); assert.equal(m.name, "mcp-wrapped"); assert.ok(files.has(m.icon) && files.has(m.server.entry_point) && files.has("scripts/scan-worker.mjs") && files.has("scripts/maintainers.json"));
  const p = spawn(process.execPath, args.map((a) => a.replace("${__dirname}", dir)), { env: { ...process.env, HOME: dir, USERPROFILE: dir, MCP_WRAPPED_SITE: "http://127.0.0.1:9" }, stdio: ["pipe", "pipe", "ignore"] });
  let listed = false;
  try {
    const say = (o) => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...o }) + "\n"); say({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
    for await (const line of createInterface({ input: p.stdout })) {
      const r = JSON.parse(line); if (r.id === 1) { assert.equal(r.result.serverInfo.version, m.version); say({ method: "notifications/initialized" }); say({ id: 2, method: "tools/list" }); }
      if (r.id === 2) { const names = r.result.tools.filter((t) => t._meta?.ui?.visibility?.includes("model") ?? true).map((t) => t.name); for (const t of m.tools) assert.ok(names.includes(t.name), t.name); assert.equal(m.tools.length, names.length, names.join()); listed = true; break; }
    }
  } finally { p.kill(); await new Promise((ok) => p.once("exit", ok)); rmSync(dir, { recursive: true, force: true }); }
  assert.ok(listed, "the server started and listed its tools");
});
