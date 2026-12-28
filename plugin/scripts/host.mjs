// Asks MCP servers for the pages of their apps, as any host does: resources/read on the app's ui:// address.
// That address is all it sends. It never uses a key, so a server that needs one is left to the agent that is signed in to it.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { resolveServer } from "./catalog.mjs";
import { kindOf, settingsServers } from "./signin.mjs";

const OLD = "2025-11-25", NEW = "2026-07-28", WAIT = 15000, BIG = 5e6;
const me = { name: "mcp-wrapped", version: "1" }, can = { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } };
/** Since 2026-07-28 there is no handshake, and each request says this instead. */
const meta = { _meta: { "io.modelcontextprotocol/protocolVersion": NEW, "io.modelcontextprotocol/clientInfo": me, "io.modelcontextprotocol/clientCapabilities": can } };

/** Reads messages out of a stream, one from each line that has one, until pick() takes it. */
async function until(stream, pick) {
  const text = new TextDecoder(); let rest = "", size = 0;
  for await (const chunk of stream) {
    if ((size += chunk.length) > BIG * 2) break;
    const lines = (rest + text.decode(chunk, { stream: true })).split("\n"); rest = lines.pop();
    for (const l of lines) { const m = message(l); if (m && pick(m)) return m; }
  }
  const m = message(rest); return m && pick(m) ? m : null;
}
const message = (line) => { try { return JSON.parse(line.replace(/^data:/, "")); } catch { return null; } };

function http(url) {
  let session;
  return {
    async send(msg, version) {
      const r = await fetch(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(WAIT), body: JSON.stringify(msg), headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(version && { "mcp-protocol-version": version }), ...(version === NEW && { "mcp-method": msg.method, "mcp-name": msg.params.uri }), ...(session && { "mcp-session-id": session }) } });
      session = r.headers.get("mcp-session-id") ?? session;
      if (msg.id === undefined || !r.body) { await r.body?.cancel(); return null; }
      if (/event-stream/.test(r.headers.get("content-type"))) return until(r.body, (m) => m.id === msg.id);
      return message(await r.text());
    },
    async close() { if (session) await fetch(url, { method: "DELETE", headers: { "mcp-session-id": session, "mcp-protocol-version": OLD }, signal: AbortSignal.timeout(2000) }).then((r) => r.body?.cancel()); },
  };
}

// On Windows most commands, npx for one, are scripts that only cmd.exe can run, and stopping cmd.exe leaves what it started running.
const windows = process.platform === "win32", quote = (a) => (/^[\w./:\\@=+-]+$/.test(a) ? a : `"${String(a).replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`);
const launch = (cmd, args, options) => (windows ? spawn(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `"${[cmd, ...args].map(quote).join(" ")}"`], { ...options, windowsVerbatimArguments: true, windowsHide: true }) : spawn(cmd, args, options));
const halt = (p) => (windows && p.pid ? spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }) : p.kill());

function command({ command: cmd, args = [], env = {}, cwd }) {
  const p = launch(cmd, args, { cwd: cwd ?? homedir(), env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "ignore"] }), waiting = new Map();
  const end = () => { for (const done of waiting.values()) done(null); waiting.clear(); };
  p.on("error", end); p.on("exit", end); p.stdin.on("error", () => {});
  until(p.stdout, (m) => { waiting.get(m.id)?.(m); waiting.delete(m.id); return false; }).then(end, end);
  return {
    send(msg) {
      p.stdin.write(JSON.stringify(msg) + "\n"); if (msg.id === undefined) return null;
      return new Promise((done) => { const t = setTimeout(done, WAIT, null); waiting.set(msg.id, (m) => { clearTimeout(t); done(m); }); if (p.exitCode !== null) end(); });
    },
    async close() { p.stdin.end(); halt(p); },
  };
}

/** The pages one server gives for these addresses. */
async function read(server, uris) {
  const line = server.url ? http(server.url) : command(server), pages = []; let id = 0;
  const call = async (method, params, version) => { try { return (await line.send({ jsonrpc: "2.0", id: ++id, method, params }, version))?.result ?? null; } catch { return null; } };
  try {
    const old = await call("initialize", { protocolVersion: OLD, capabilities: can, clientInfo: me });
    if (old) await line.send({ jsonrpc: "2.0", method: "notifications/initialized" }, old.protocolVersion);
    for (const uri of uris) {
      const r = await (old ? call("resources/read", { uri }, old.protocolVersion) : call("resources/read", { uri, ...meta }, NEW));
      const c = (Array.isArray(r?.contents) ? r.contents : []).find((x) => /profile=mcp-app/.test(x?.mimeType)), text = c?.text ?? (typeof c?.blob === "string" ? Buffer.from(c.blob, "base64").toString("utf8") : null);
      if (typeof text === "string" && text.length < BIG) pages.push({ uri, mimeType: c.mimeType, text });
    }
  } catch {} finally { await Promise.resolve(line.close()).catch(() => {}); }
  return pages;
}

const plain = (v) => { if (typeof v !== "string") return v; try { const x = JSON.parse(v); return typeof x === "string" ? x : v; } catch { return v; } };
/** How to reach a server from its entry in a settings file, or null when it needs a key or is turned off. */
function reach(v) {
  if (!v || v.disabled || v.enabled === false || v.enabled === "false" || v.type === "sse") return null;
  const kind = kindOf(v), url = plain(v.url ?? v.serverUrl ?? v.httpUrl);
  if (url) return !kind && !v.headers && !v.http_headers && !v.env_http_headers && /^https?:\/\/[^$]+$/.test(url) ? { url } : null;
  return kind === "local" ? { command: plain(v.command), args: v.args, env: v.env && Object.fromEntries(Object.entries(v.env).map(([k, x]) => [k, String(plain(x))])), cwd: plain(v.cwd) } : null;
}

/**
 * The code and styles an app's page names, by address. What was had before comes from this computer, and is only asked for again
 * after a week. Without fresh nothing is asked for at all.
 */
export function code({ fresh = false, home = homedir() } = {}) {
  const dir = join(home, ".mcp-wrapped", "code"), had = new Map();
  const load = async (url) => {
    const file = join(dir, createHash("sha256").update(url).digest("hex").slice(0, 16)); let text = null, age = Infinity;
    try { text = readFileSync(file, "utf8"); age = Date.now() - statSync(file).mtimeMs; } catch {}
    if (!fresh || age < 7 * 864e5) return text;
    try {
      const r = await fetch(url, { redirect: "error", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(WAIT) }); if (!r.ok) { await r.body?.cancel(); return text; }
      const got = await r.text(); if (got.length > BIG) return text; mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(file, got, { mode: 0o600 }); return got;
    } catch { return text; }
  };
  return (url) => had.get(url) ?? had.set(url, load(url)).get(url);
}

/** Asks for the pages that are missing, and keeps them for the next run. Only servers from the person's own settings are asked, since a project's settings can come from someone else. */
export async function ask(missing, { connectors = {}, extra = [], settings = true, env, home = homedir() } = {}) {
  const jobs = new Map(), add = (server, uris) => { const k = JSON.stringify(server); if (uris.length) jobs.set(k, { server, uris: [...new Set([...(jobs.get(k)?.uris ?? []), ...uris])] }); };
  for (const url of extra) add({ url }, missing.map((m) => m.uri));
  for (const { name, v } of settings ? settingsServers([], env, home) : []) { const server = reach(v); if (server) add(server, missing.filter((m) => m.key === resolveServer(name, connectors).key).map((m) => m.uri)); }
  const pages = new Map((await Promise.all([...jobs.values()].map((j) => read(j.server, j.uris)))).flat().map((p) => [p.uri, p]));
  try {
    const dir = join(home, ".mcp-wrapped", "apps"); if (pages.size) mkdirSync(dir, { recursive: true, mode: 0o700 });
    for (const p of pages.values()) writeFileSync(join(dir, createHash("sha256").update(p.uri).digest("hex").slice(0, 16) + ".json"), JSON.stringify(p), { mode: 0o600 });
  } catch {}
  return [...pages.values()].map((p) => ({ uri: p.uri, html: p.text }));
}
