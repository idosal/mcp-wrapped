// Finds local transcripts, scans them in parallel and adds the calls up into the numbers the page shows.
import { Worker } from "node:worker_threads";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { verdict } from "./effect.mjs";
import { gunzipSync, gzipSync } from "node:zlib";
import { availableParallelism, homedir, platform } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ACTIONS, BUILT_IN, FEATURES, actionOf, bridged, resolveServer } from "./catalog.mjs";
import { SIGN_IN, settingsSignIns } from "./signin.mjs";

/** Whether it is a folder, or a link to one. Some people keep their history on another disk. */
const folder = (dir, e) => { if (!e.isSymbolicLink()) return e.isDirectory(); try { return statSync(join(dir, e.name)).isDirectory(); } catch { return false; } };
// Files under dir that match a pattern like "projects/**/*.jsonl": * is one name, ** is any number of folders.
function find(dir, pattern, out = []) {
  const [head, ...rest] = pattern.split("/");
  if (head === "**") {
    find(dir, rest.join("/"), out);
    try { for (const e of readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) find(join(dir, e.name), pattern, out); } catch {}
  } else if (head.includes("*")) {
    const re = new RegExp("^" + head.replace(/[.]/g, "\\.").replace(/[*]/g, ".*") + "$");
    let entries = []; try { entries = readdirSync(dir, { withFileTypes: true }); } catch {}
    for (const e of entries) if (re.test(e.name)) { if (rest.length) { if (folder(dir, e)) find(join(dir, e.name), rest.join("/"), out); } else if (e.isFile()) add(join(dir, e.name), out); }
  } else if (rest.length) find(join(dir, head), rest.join("/"), out);
  else add(join(dir, head), out);
  return out;
}
function add(path, out) {
  try {
    const s = statSync(path); if (!s.isFile()) return;
    // A database's newest rows can still be in the log beside it.
    let mtime = s.mtimeMs; if (/(db|sqlite)$/.test(path)) try { mtime = Math.max(mtime, statSync(path + "-wal").mtimeMs); } catch {}
    out.push({ path, size: s.size, mtime });
  } catch {}
}

const claudeFolders = (env, home) => (env.CLAUDE_CONFIG_DIR ? env.CLAUDE_CONFIG_DIR.split(",").map((d) => d.trim()) : [join(home, ".claude"), join(home, ".config", "claude")]);
/** Names of the Claude Code plugins installed here. */
const pluginNames = (env = process.env, home = homedir()) => claudeFolders(env, home).flatMap((d) => { try { const p = JSON.parse(readFileSync(join(d, "plugins", "installed_plugins.json"), "utf8")); return Object.keys(p.plugins ?? p).map((k) => k.split("@")[0]); } catch { return []; } });

/** Crush keeps a database in every project, and a list of the projects. */
const crushFolders = (env, home, os) => { const d = env.CRUSH_GLOBAL_DATA || join(os === "win32" ? env.LOCALAPPDATA || join(home, "AppData", "Local") : env.XDG_DATA_HOME || join(home, ".local", "share"), "crush"); try { return [...new Set(JSON.parse(readFileSync(join(d, "projects.json"), "utf8")).projects.map((p) => resolve(p.path, p.data_dir)))]; } catch { return []; } };

/** Where each app keeps its history: [agent, folder, pattern, reader when it is not the agent's own]. */
export function sources(env = process.env, home = homedir(), os = platform()) {
  const apps = os === "darwin" ? join(home, "Library", "Application Support") : os === "win32" ? env.APPDATA || join(home, "AppData", "Roaming") : env.XDG_CONFIG_HOME || join(home, ".config");
  const share = env.XDG_DATA_HOME || join(home, ".local", "share"), codexHome = env.CODEX_HOME || join(home, ".codex");
  const caches = os === "darwin" ? join(home, "Library", "Caches", "claude-cli-nodejs") : os === "win32" ? join(env.LOCALAPPDATA || join(home, "AppData", "Local"), "claude-cli-nodejs", "Cache") : join(env.XDG_CACHE_HOME || join(home, ".cache"), "claude-cli-nodejs");
  const editors = ["Code", "Code - Insiders", "VSCodium"], forks = [...editors, "Cursor", "Windsurf", "Antigravity IDE"];
  return [
    ...claudeFolders(env, home).map((d) => ["claude-code", d, "projects*/**/*.jsonl"]),
    ...["claude-code-sessions", "local-agent-mode-sessions"].map((d) => ["claude-code", join(apps, "Claude", d), "*/*/*.json", "claude-tools"]),
    ...["*/*/local_*/audit.jsonl", "*/*/agent/local_*/audit.jsonl"].map((p) => ["cowork", join(apps, "Claude", "local-agent-mode-sessions"), p]),
    ["codex", codexHome, "sessions/**/*.jsonl*"], ["codex", codexHome, "archived_sessions/**/*.jsonl*"], ["codex", codexHome, "cache/codex_apps_tools/*.json", "codex-tools"],
    // What each app logs about its connections: how a server signs in, and what it asked.
    ["claude-code", caches, "*/mcp-logs-*/*.jsonl", "claude-logs"], ["codex", codexHome, "logs_*.sqlite", "codex-logs"], ["codex", codexHome, "sqlite/logs_*.sqlite", "codex-logs"], ["codex", join(home, "Library", "Logs", "com.openai.codex"), "**/codex-desktop-*.log", "codex-desktop"],
    ["copilot", env.COPILOT_HOME || join(home, ".copilot"), "session-state/**/events.jsonl"],
    ["cursor", join(home, ".cursor", "projects"), "*/agent-transcripts/**/*.jsonl"],
    ["cursor", join(apps, "Cursor", "User", "globalStorage"), "state.vscdb", "cursor-db"], ["cursor", join(home, ".cursor", "chats"), "*/*/store.db", "cursor-chat"],
    ...editors.flatMap((e) => ["workspaceStorage/*/chatSessions/*.json*", "globalStorage/emptyWindowChatSessions/*.json*"].map((p) => ["vscode", join(apps, e, "User"), p])),
    ...forks.flatMap((e) => [["cline", "saoudrizwan.claude-dev"], ["roo", "rooveterinaryinc.roo-cline"], ["kilo", "kilocode.kilo-code", "kilo-tasks"]].map(([a, id, reader]) => [a, join(apps, e, "User", "globalStorage", id), "tasks/*/ui_messages.json", reader])),
    ["cline", join(home, ".cline", "data"), "tasks/*/ui_messages.json"],
    ["antigravity", join(home, ".gemini"), "antigravity*/brain/*/.system_generated/logs/transcript_full.jsonl"],
    ["kiro", join(home, ".kiro"), "sessions/*/*/messages.jsonl"],
    ["goose", os === "win32" ? join(apps, "Block", "goose", "data") : join(share, "goose"), "sessions/sessions.db"],
    ["goose", os === "win32" ? join(apps, "Block", "goose", "config") : join(env.XDG_CONFIG_HOME || join(home, ".config"), "goose"), "mcp-apps-cache/*.json", "app-pages"],
    ["goose", join(home, ".mcp-wrapped"), "apps/*.json", "app-pages"],
    ["opencode", join(share, "opencode"), "opencode.db"],
    ["hermes", env.HERMES_HOME || join(home, ".hermes"), "state.db"], ["hermes", env.HERMES_HOME || join(home, ".hermes"), "profiles/*/state.db"],
    ["gemini", join(env.GEMINI_CLI_HOME || home, ".gemini"), "tmp/*/chats/**/*.json*"],
    ["qwen", env.QWEN_HOME || join(home, ".qwen"), "projects/*/chats/*.jsonl"], ["qwen", env.QWEN_HOME || join(home, ".qwen"), "tmp/*/chats/*.json*", "gemini"],
    ["openclaw", env.OPENCLAW_STATE_DIR || join(home, ".openclaw"), "agents/*/sessions/*.jsonl*"], ["openclaw", env.OPENCLAW_STATE_DIR || join(home, ".openclaw"), "agents/*/agent/openclaw-agent.sqlite", "openclaw-db"],
    ["kilo", join(share, "kilo"), "kilo*.db"], ...crushFolders(env, home, os).map((d) => ["crush", d, "crush.db"]),
    ["kimi", env.KIMI_CODE_HOME || join(home, ".kimi-code"), "sessions/*/*/agents/*/wire.jsonl"],
    ["droid", join(home, ".factory"), "sessions/**/*.jsonl"], ["amp", env.AMP_DATA_DIR || join(share, "amp"), "threads/T-*.json"],
    ["continue", env.CONTINUE_GLOBAL_DIR || join(home, ".continue"), "sessions/*.json"],
    ["grok", env.GROK_HOME || join(home, ".grok"), "sessions/**/updates.jsonl"], ["grok", env.GROK_HOME || join(home, ".grok"), "agent-host/projects/*/agent-transcripts/**/*.jsonl", "cursor"],
  ].filter(([, dir]) => existsSync(dir));
}

/** Cursor keeps a call in its database, in the chat's transcript, or in both. The database has the time, so it wins, and the transcript adds only what is missing there. */
function mergeCursor(calls, connectors) {
  const key = (server) => resolveServer(server, connectors).key, have = new Map(), last = new Map(), written = new Set();
  for (const c of calls) if (c.id.startsWith("cd:")) { const k = c.session + "\n" + c.tool; have.set(k, [...(have.get(k) ?? []), c.server]); last.set(c.session, Math.max(last.get(c.session) ?? 0, c.t)); } else if (c.id.startsWith("cu:")) written.add(c.session);
  return calls.filter((c) => {
    // The command line's own database only counts for chats with no transcript.
    if (c.id.startsWith("cs:")) return !written.has(c.session);
    if (!c.id.startsWith("cu:")) return true;
    // A transcript can put the plugin or project a server came with in front of its name.
    const left = have.get(c.session + "\n" + c.tool) ?? [], i = left.findIndex((s) => key(s) === key(c.server) || c.server.endsWith("-" + s));
    if (i >= 0) { left.splice(i, 1); return false; }
    c.t = last.get(c.session) ?? c.t; return true;
  });
}

/** Claude Code's own count of its tool calls per day, for as long as it kept one. It says nothing about which tools, but it outlives the transcripts. */
const ownCount = (env = process.env, home = homedir()) => claudeFolders(env, home).flatMap((d) => { try { return JSON.parse(readFileSync(join(d, "stats-cache.json"), "utf8")).dailyActivity.filter((x) => /^\d{4}-\d\d-\d\d$/.test(x.date) && x.toolCallCount > 0).map((x) => [x.date, x.toolCallCount]); } catch { return []; } });
/** The conversations typed in Claude Code's terminal: id → when it began. Claude Code keeps this list when it deletes a conversation. Of a prompt it only matters that it's more than a command. */
const typed = (env = process.env, home = homedir()) => {
  const began = new Map(), said = new Set();
  for (const d of claudeFolders(env, home)) {
    let text; try { text = readFileSync(join(d, "history.jsonl"), "utf8"); } catch { continue; }
    for (const l of text.split("\n")) { let x; try { x = JSON.parse(l); } catch { continue; } if (!x?.sessionId || !(x.timestamp > 0)) continue; if (!(began.get(x.sessionId) <= x.timestamp)) began.set(x.sessionId, x.timestamp); if (typeof x.display === "string" && !/^\s*(\/|$)/.test(x.display)) said.add(x.sessionId); }
  }
  return new Map([...began].filter(([id]) => said.has(id)));
};

/** Codex's app and its engine each log the answer to a server's question, moments apart. */
function oneLog(extras) {
  const engine = extras.filter((x) => x.id.startsWith("cl:")).map((x) => x.t);
  return extras.filter((x) => !x.id.startsWith("ca:") || !engine.some((t) => Math.abs(t - x.t) < 3000));
}

/** What each file gave the last time, for the files that have not changed since. A new version of the readers starts over. */
// Claude Code deletes its transcripts after a month. What was read from them before still counts, whichever version read it, so a year doesn't shrink.
const FORM = 1, CLAUDE = "claude-code\n", AGES = 800 * 864e5;
function kept(path, listed) {
  const version = createHash("sha256"); for (const f of ["scan-worker", "effect", "lines", "sqlite"]) version.update(readFileSync(new URL(`./${f}.mjs`, import.meta.url)));
  const v = version.digest("hex"); let old = {}, gone = {}, changed = false; const now = {}, key = (f) => [f.reader ?? f.agent, f.path].join("\n");
  try {
    const d = JSON.parse(gunzipSync(readFileSync(path))); if (d.v === v) old = d.files;
    if ((d.form ?? FORM) === FORM) { const here = new Set(listed.map(key)); for (const [k, e] of [...Object.entries(d.gone ?? {}), ...Object.entries(d.files)]) if (k.startsWith(CLAUDE) && e[2] && !here.has(k) && Date.now() - e[1] < AGES && !existsSync(k.slice(CLAUDE.length))) { gone[k] = e; changed ||= !d.gone?.[k]; } }
  } catch {}
  return {
    /** What was in sessions that are no longer there. */
    gone: (since) => Object.values(gone).filter((e) => e[1] >= since).map((e) => [e[2], { mtime: e[1] }]),
    get(f) { const e = old[key(f)]; if (!e || e[0] !== f.size || e[1] !== f.mtime) return; now[key(f)] = e; return e[2] || EMPTY; },
    set(f, out) { changed = true; now[key(f)] = [f.size, f.mtime, Object.values(out).some((x) => (Array.isArray(x) ? x.length : Object.keys(x).length)) ? out : 0]; },
    save() { if (changed) try { mkdirSync(dirname(path), { recursive: true, mode: 0o700 }); writeFileSync(path + ".new", gzipSync(JSON.stringify({ v, form: FORM, files: now, gone }), { level: 1 }), { mode: 0o600 }); renameSync(path + ".new", path); } catch {} },
  };
}
const earlier = (a, b) => { const d = (a.t || Infinity) - (b.t || Infinity); return d ? d < 0 : `${a.session}\n${a.path}` < `${b.session}\n${b.path}`; };
const EMPTY = { calls: [], extras: [], apps: [], marks: [], pages: [], files: [], signIns: [], folders: [], connectors: {} };

// Files above this size are few, slow and hold up the end, so some workers start on them right away.
const BIG = 2e8;

/** Codex used to write a ChatGPT connector and its tool as "adobe edit" or "github_fetch", without the dot that sets them apart now. */
const connector = (c) => {
  if (c.server !== "codex_apps") return c;
  const gap = c.tool.indexOf(" "), at = gap > 0 ? gap : [...c.tool.matchAll(/_/g)].map((m) => m.index).find((i) => resolveServer(c.tool.slice(0, i)).id);
  return at > 0 ? { ...c, server: c.tool.slice(0, at), tool: c.tool.slice(at + 1) } : c;
};

/**
 * Runs the scan. The small files go first: they are most of the days and servers, so the picture is about right within seconds.
 * onPartial(found, read, total) is called about every `every` ms with everything found so far, in the form scan returns.
 * keep is a file to remember the results in, so the next run reads only what is new, also when this one is stopped halfway.
 */
export async function scan({ since = 0, env, home, onProgress = () => {}, onPartial, every = 700, threads, keep, signal } = {}) {
  const all = sources(env, home).flatMap(([agent, dir, pattern, reader]) => find(dir, pattern).map((f) => ({ ...f, agent, reader })))
    .filter((f) => (f.mtime >= since || f.reader === "app-pages") && f.size > 0);
  const calls = new Map(), extras = new Map(), openers = new Map(), pages = new Map(), fileTools = new Set(), signIns = new Map(), folders = new Set(), work = new Map(), tally = ownCount(env, home);
  const memory = keep ? kept(keep, all) : null, small = [], big = [], known = memory?.gone(since) ?? []; for (const f of all) { const m = memory?.get(f); if (m) known.push([m, f]); else (f.size > BIG ? big : small).push(f); }
  small.sort((a, b) => a.size - b.size); big.sort((a, b) => b.size - a.size);
  const total = [...small, ...big].reduce((n, f) => n + f.size, 0); let read = 0, unreadable = 0;
  // An app's address and a connector's name can change, and the newest one counts.
  const marks = new Map(), names = [], opener = (k, uri, t) => { if (!(openers.get(k)?.t > t)) openers.set(k, { uri, t }); };
  const take = (m, f) => {
    // Resumed and forked sessions repeat earlier lines, so a call counts once by its id. The earliest one counts, whatever order the files are read in.
    for (const x of m.calls) { const c = connector(x); if (c.app) opener(c.server + "\n" + c.tool, c.app, c.t); const old = calls.get(c.id); if (!old) { calls.set(c.id, { ...c }); continue; } const app = old.app || c.app, failed = old.failed || c.failed, denied = old.denied || c.denied; if (earlier(c, old)) Object.assign(old, c); if (app) old.app = app; if (failed) old.failed = failed; if (denied) old.denied = denied; }
    // For the share of all tool calls: a day that starts with the same call is the same day, repeated in a resumed session.
    if (m.work?.length) { for (const c of m.calls) calls.get(c.id).w = true; for (const [d, n, id] of m.work) { const k = d + "\n" + id; if (!(work.get(k) >= n)) work.set(k, n); } }
    for (const x of m.extras) if (x.id && x.t) extras.set(x.id, x);
    for (const [k, uri] of m.apps) opener(k, uri, f.mtime); for (const x of m.pages) if (!(pages.get(x.uri)?.t > x.t)) pages.set(x.uri, x); for (const x of m.files) fileTools.add(x); for (const x of m.signIns) signIns.set(x.join("\n"), x); for (const x of m.folders) folders.add(x);
    for (const [k, v] of m.marks ?? []) if (!(marks.get(k)?.t > f.mtime)) marks.set(k, { v, t: f.mtime });
    if (Object.keys(m.connectors).length) names.push([f.mtime, m.connectors]);
  };
  const plugins = pluginNames(env, home), found = (settings, tally = [], vanished = []) => {
    const connectors = Object.assign({}, ...names.sort((a, b) => a[0] - b[0]).map((x) => x[1]));
    return { marks: [...marks].map(([k, x]) => [k, x.v]), calls: mergeCursor([...calls.values()], connectors), extras: oneLog([...extras.values()]), appTools: [...openers.keys()], openers: [...openers].map(([k, x]) => [k, x.uri]), pages: [...pages.values()], fileTools: [...fileTools], signIns: [...signIns.values(), ...settings], folders: [...folders], plugins, connectors, work: [...work].map(([k, n]) => [k.slice(0, 10), n]), tally, vanished, unreadable, bytes: total };
  };
  for (const [m, f] of known) take(m, f);
  let next = 0, saved = performance.now();
  // Summing up takes longer the more there is, so it never gets more than about a tenth of the time.
  const tell = () => { const now = performance.now(); if (now < next) return; onPartial(found([]), read, total); const end = performance.now(); next = end + Math.max(every, (end - now) * 9); };
  if (onPartial && (known.length || total)) tell();
  if (total) {
    // Some workers are always waiting for the disk, so there are a few more than there are processors. Opening compressed files happens on Node's own threads, and it has four unless told otherwise.
    const most = Math.min(12, availableParallelism() + 2); process.env.UV_THREADPOOL_SIZE ??= String(most * 2);
    const n = Math.max(1, Math.min(threads ?? most, small.length + big.length)), workers = [];
    try {
      await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, fail) => {
        const w = new Worker(new URL("./scan-worker.mjs", import.meta.url), { stdout: true, stderr: true }); workers.push(w);
        w.on("error", fail); w.on("exit", done); signal?.addEventListener("abort", () => fail(signal.reason), { once: true });
        w.on("message", (m) => {
          if (m.ready) {
            if (big.length && (i < Math.floor(n * 0.4) || !small.length)) return w.postMessage([big.shift()]);
            const batch = []; let size = 0; while (small.length && batch.length < 64 && (size === 0 || size + small[batch.length]?.size < 32e6)) { size += small[batch.length].size; batch.push(small[batch.length]); if (batch.length === small.length) break; }
            small.splice(0, batch.length); return w.postMessage(batch.length ? batch : null);
          }
          for (const [f, out] of m.done) { read += f.size; if (out) { take(out, f); memory?.set(f, out); } else unreadable++; }
          onProgress(read / total); if (onPartial) tell();
          if (performance.now() - saved > 15000) { memory?.save(); saved = performance.now(); }
        });
      })));
    } finally { if (signal?.aborted) for (const w of workers) w.terminate(); memory?.save(); }
  } else memory?.save();
  // Only now is it certain what is missing.
  // When the typed conversations began that have no transcript any more. A recent one was hardly deleted for its age, so it doesn't count.
  const here = new Set([...calls.values()].map((c) => c.session)); for (const f of all) if (f.agent === "claude-code") for (const [id] of f.path.matchAll(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g)) here.add(id);
  return found(settingsSignIns([...folders], env, home), tally, [...typed(env, home)].filter(([id, t]) => !here.has(id) && t < Date.now() - 30 * 864e5).map(([, t]) => t));
}

const pad = (n) => String(n).padStart(2, "0");
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayNumber = (key) => Math.round(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8)) / 864e5);
const bump = (map, k, by = 1) => map.set(k, (map.get(k) ?? 0) + by);
const ranked = (map) => [...map].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));

/** Servers added on claude.ai: Claude signs in to those itself. */
const CONNECTOR = /^([0-9a-f]{8}-[0-9a-f-]{27}$|claude_ai_)/i;

/** A server someone set up to try things out. It counts like any other, but it is nobody's first or favorite. */
const TRIAL = /(^|[^a-z])(ui|e2e|unit|my|mcp)?-?tests?([^a-z]|$)|(^|[^a-z])(demos?|spike|probe|mock|sandbox|scratch|dummy|example|hello|te?mp)([^a-z]|$)|^demoserver|fixtures?([^a-z]|$)/i;

/** Who was called most in each month, or in each week of a history too short for that. The servers beyond the first few go together. */
function race(servers, from, to) {
  const long = dayNumber(to) - dayNumber(from) + 1 > 75, months = long ? Array.from({ length: +to.slice(5, 7) - +from.slice(5, 7) + 1 }, (_, i) => `${from.slice(0, 5)}${pad(+from.slice(5, 7) + i)}`) : [];
  const steps = long ? months : Array.from({ length: Math.ceil((dayNumber(to) - dayNumber(from) + 1) / 7) }, (_, i) => new Date((dayNumber(from) + i * 7) * 864e5).toISOString().slice(0, 10)), at = (d) => (long ? +d.slice(5, 7) - +from.slice(5, 7) : Math.floor((dayNumber(d) - dayNumber(from)) / 7));
  if (steps.length < 3 || servers.size < 2) return null;
  const all = [...servers.values()].map((v) => { const n = Array(steps.length).fill(0); for (const [d, m] of v.days) n[at(d)] += m; return { label: v.label, n, sum: v.n }; }).sort((a, b) => b.sum - a.sum);
  const lead = steps.map((_, i) => all.reduce((a, b) => (b.n[i] > a.n[i] ? b : a))), led = [...new Set(lead)].sort((a, b) => b.sum - a.sum).slice(0, 8), shown = all.filter((v) => led.includes(v) || all.indexOf(v) < 8 - led.length), rest = all.filter((v) => !shown.includes(v));
  return { by: long ? "month" : "week", steps, rows: shown.map(({ label, n }) => ({ label, n })), rest: steps.map((_, i) => rest.reduce((a, v) => a + v.n[i], 0)), others: rest.length, lead: lead.map((v, i) => (v.n[i] ? shown.indexOf(v) : -1)) };
}

// Words that many apps start their address with, so they say nothing about which app it is.
const COMMON = /^(widgets?|apps?|mcp-?app|ui|views?|components?|templates?|pages?|resources?|dashboards?|charts?|tools?|server|main|index|static|assets|default)(\.html?)?$/i;
/**
 * Which app each server's calls belong to, with the most used one first. All tools of a server open the same app, whatever page they show.
 * One app can also run under several server names. Its pages then share the start of their address, or its tools a telling name.
 */
function appsOf(opened, page, telling) {
  const up = new Map(), root = (k) => (up.has(k) ? root(up.get(k)) : k), seen = new Map(), used = new Map(), sums = new Map();
  for (const [k, n] of opened) {
    const [server, tool] = k.split("\n"), start = /^ui:\/\/([^/?#]+)/.exec(page.get(k) ?? "")?.[1].toLowerCase(); bump(used, server, n);
    for (const mark of [start && !COMMON.test(start) && "ui " + start, telling.has(tool) && "tool " + tool]) { if (!mark) continue; const a = root(server), b = root(seen.get(mark) ?? server); seen.set(mark, b); if (a !== b) up.set(a, b); }
  }
  const names = new Map(); for (const [server, n] of ranked(used)) { const r = root(server); if (!names.has(r)) names.set(r, server); bump(sums, names.get(r), n); }
  return ranked(sums);
}

/** Adds calls up into the numbers for one calendar year, in the machine's time zone. */
export function summarize({ calls, marks = [], connectors = {}, extras = [], appTools = [], openers = [], fileTools = [], signIns = [], plugins = [], work = [], tally = [], vanished = [] }, year) {
  const servers = new Map(), days = new Map(), tools = new Map(), actions = new Map(), agents = new Map(), sessions = new Map();
  const hours = Array(24).fill(0);
  let total = 0, failed = 0, denied = 0, housekeeping = 0;
  const effects = { read: 0, change: 0, act: 0, unknown: 0 }, marked = new Map(marks.map(([k, v]) => { const [s, t] = k.split("\n"); return [resolveServer(s, connectors).key + "\n" + t, v]; }));
  const known = new Map(), since = new Map(), used = new Map(), opened = new Map(), claude = new Set(), passed = new Map(); let through = 0;
  const keyed = (list) => new Set(list.map((x) => { const [s, t] = x.split("\n"); return resolveServer(s, connectors).key + "\n" + t; })), opens = keyed(appTools), uploads = keyed(fileTools), kinds = new Map();
  // People name servers as they like, so a tool with a telling name, three words or more, is the same tool on a server called something else.
  const telling = new Set(appTools.map((x) => x.split("\n")[1]).filter((t) => t.split(/[-_]/).length > 2));
  for (const c of calls.slice().sort((a, b) => a.t - b.t)) {
    const d = new Date(c.t);
    if (d.getFullYear() !== year) continue;
    if (!known.has(c.server)) known.set(c.server, resolveServer(c.server, connectors));
    const s = known.get(c.server);
    const shows = c.app || opens.has(s.key + "\n" + c.tool);
    if ((s.housekeeping || c.own) && (s.key === "mcp-wrapped" || !(shows || BUILT_IN.has(s.key + "\n" + c.tool)))) { housekeeping++; continue; }
    if (c.denied) { denied++; continue; }
    const day = dayKey(d);
    total++; if (c.failed) failed++;
    let v = servers.get(s.key);
    if (!v) servers.set(s.key, (v = { id: s.id, label: s.label, n: 0, failed: 0, first: day, last: day, tools: new Map(), days: new Map() }));
    v.n++; v.last = day; bump(v.tools, c.tool); bump(v.days, day); if (c.failed) v.failed++;
    bump(days, day); bump(actions, actionOf(c.tool));
    // A call that failed didn't change anything. The maker's read-only mark comes first, then what the call was given, then the tool's name.
    if (!c.failed) effects[verdict(c.tool, c.e, marked.get(s.key + "\n" + c.tool)) ?? "unknown"]++; bump(agents, c.agent); if (!since.has(c.agent)) since.set(c.agent, day);
    bump(tools, s.key + "\n" + c.tool);
    if (c.agent === "claude-code") claude.add(day.slice(0, 7)); if (c.w) { through++; bump(passed, day.slice(0, 7)); }
    if (!c.dayOnly) hours[d.getHours()]++;
    if (shows || s.housekeeping || telling.has(c.tool)) { bump(used, "apps"); bump(opened, s.key + "\n" + c.tool); }
    if (!c.failed) { const f = uploads.has(s.key + "\n" + c.tool) ? "files" : bridged(c.server, c.tool); if (f) bump(used, f); }
    if (c.linked || CONNECTOR.test(c.server)) kinds.set(s.key, "account");
    let w = sessions.get(c.session);
    if (!w) sessions.set(c.session, (w = { n: 0, a: c.agent, from: day, to: day, by: new Map() }));
    w.n++; w.to = day; bump(w.by, s.key);
  }
  for (const x of extras) if (new Date(x.t).getFullYear() === year && !x.failed && !x.denied && (x.f !== "skills" || /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(x.server) || (known.has(x.server) && !plugins.includes(x.server)))) bump(used, x.f);
  for (const [raw, kind] of signIns) { const k = resolveServer(raw, connectors).key; if (servers.has(k) && !(SIGN_IN.indexOf(kinds.get(k) ?? "local") < SIGN_IN.indexOf(kind))) kinds.set(k, kind); }
  const dates = [...days.keys()].sort();
  let streak = { n: 0 }, run = 0;
  dates.forEach((d, i) => {
    run = i && dayNumber(d) - dayNumber(dates[i - 1]) === 1 ? run + 1 : 1;
    if (run > streak.n) streak = { n: run, from: dates[i - run + 1], to: d };
  });
  const pairs = new Map();
  const real = (key) => servers.get(key).id || !TRIAL.test(servers.get(key).label);
  for (const w of sessions.values()) {
    const l = [...w.by.keys()].filter(real).sort();
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) bump(pairs, l[i] + "\n" + l[j]);
  }
  const name = (key) => ({ id: servers.get(key).id, label: servers.get(key).label });
  const sum = (l) => l.reduce((a, b) => a + b, 0);
  // Months in which Claude Code counted its own tool calls, and of which no transcript is left. A day or two of it isn't worth a mention.
  const all = work.filter(([d]) => +d.slice(0, 4) === year); for (const [d] of all) claude.add(d.slice(0, 7));
  const months = new Map(); for (const [d, n] of tally) if (+d.slice(0, 4) === year) { const m = months.get(d.slice(0, 7)) ?? [0, 0]; months.set(d.slice(0, 7), [m[0] + 1, m[1] + n]); }
  const lost = [...months].filter(([m, [d, n]]) => d > 2 && n >= 100 && !claude.has(m)).map(([m]) => +m.slice(5)).sort((a, b) => a - b);
  // Those months' MCP calls, going by the share in the other months. That share changes from month to month, so it's a range, and it takes three months to say anything.
  const went = new Map(); for (const [d, n] of all) went.set(d.slice(0, 7), (went.get(d.slice(0, 7)) ?? 0) + n);
  const shares = [...went].filter(([, n]) => n >= 1000).map(([m, n]) => (passed.get(m) ?? 0) / n), ofLost = sum(lost.map((m) => months.get(`${year}-${String(m).padStart(2, "0")}`)[1])), likely = shares.length > 2 ? (ofLost * sum(shares)) / shares.length : 0;
  // The terminal's conversations that are gone, and the months with a good part of them.
  const left = vanished.map((t) => new Date(t)).filter((d) => d.getFullYear() === year).map((d) => d.getMonth() + 1), when = [...new Set(left)].sort((a, b) => a - b).filter((m) => left.filter((x) => x === m).length >= left.length / 10);
  const apps = appsOf(opened, new Map(openers.map(([k, uri]) => { const [server, tool] = k.split("\n"); return [resolveServer(server, connectors).key + "\n" + tool, uri]; })), telling);
  // The busiest servers also come with their tools, and with their calls per column of the page's calendar: a day each, or a week each in a long year.
  const start = dates.length ? dayNumber(dates[0]) : 0, long = dates.length ? dayNumber(dates.at(-1)) - start + 1 : 0, size = long <= 120 ? 1 : 7;
  const detail = (v, i) => { if (i >= 40) return {}; const by = Array(Math.ceil(long / size)).fill(0); for (const [d, n] of v.days) by[Math.floor((dayNumber(d) - start) / size)] += n; return { by, top: ranked(v.tools).slice(0, 24) }; };
  const list = [...servers.values()].sort((a, b) => b.n - a.n || (a.label < b.label ? -1 : 1)).map((v, i) => ({ ...v, tools: v.tools.size, days: v.days.size, ...detail(v, i) }));
  // What was tried for a day or two says little about the year, so the newest arrival is one that stayed.
  const byDebut = [...servers].filter(([key]) => real(key)); // In the order they were first called, because the calls were.
  // Whatever turns up in the first two weeks may have been in use before the history starts, so it isn't called new.
  const fresh = (v) => v.days.size > 2 && dayNumber(v.first) - start >= 14;
  const busiest = ranked(days)[0], pair = ranked(pairs)[0], stayed = byDebut.slice(1).filter(([, v]) => fresh(v)).at(-1), most = [...sessions.values()].reduce((a, w) => (w.n > (a?.n ?? 0) ? w : a), null);
  return {
    v: 1, year, from: dates[0] ?? null, to: dates.at(-1) ?? null,
    calls: total, failed, denied, housekeeping, effects, sessions: sessions.size, tools: tools.size,
    servers: list, activeDays: dates.length, streak, hours,
    // One count per calendar day, from the first day with a call to the last.
    days: dates.length ? Array.from({ length: dayNumber(dates.at(-1)) - dayNumber(dates[0]) + 1 }, (_, i) => days.get(new Date((dayNumber(dates[0]) + i) * 864e5).toISOString().slice(0, 10)) ?? 0) : [],
    busiest: busiest ? { d: busiest[0], n: busiest[1] } : null,
    actions: ACTIONS.map((a) => ({ a, n: actions.get(a) ?? 0 })).filter((x) => x.n).sort((a, b) => b.n - a.n),
    agents: ranked(agents).map(([a, n]) => ({ a, n, from: since.get(a) })),
    first: byDebut[0] ? { ...name(byDebut[0][0]), d: byDebut[0][1].first } : null,
    newest: stayed ? { ...name(stayed[0]), d: stayed[1].first } : null,
    features: FEATURES.map((f) => ({ f, n: used.get(f) ?? 0 })).filter((x) => x.n).sort((a, b) => b.n - a.n), signIn: SIGN_IN.map((k) => ({ k, n: [...kinds.values()].filter((x) => x === k).length })).filter((x) => x.n), apps: apps.length, topApp: apps.length ? { ...name(apps[0][0]), n: apps[0][1] } : null,
    // Every tool that opened an app, for the page on this computer only.
    opened: ranked(opened).map(([k, n]) => ({ key: k, label: servers.get(k.split("\n")[0]).label, tool: k.split("\n")[1], n })),
    once: byDebut.filter(([, v]) => v.n === 1).length, trials: servers.size - byDebut.length,
    // The session with the most calls, and who was called when. Both stay on this computer.
    longest: most && { n: most.n, a: most.a, from: most.from, to: most.to, ...name(ranked(most.by)[0][0]), of: ranked(most.by)[0][1] }, race: dates.length ? race(servers, dates[0], dates.at(-1)) : null,
    // These stay on this computer too.
    share: all.length ? { n: through, of: sum(all.map((x) => x[1])), months: [...new Set(all.map(([d]) => +d.slice(5, 7)))].sort((a, b) => a - b) } : null,
    lost, guess: likely >= 20 ? { n: likely, of: ofLost } : null, gone: left.length >= 10 ? { n: left.length, months: when, all: left.every((m) => when.includes(m)) } : null,
    pair: pair && pair[1] > 1 ? { a: name(pair[0].split("\n")[0]), b: name(pair[0].split("\n")[1]), n: pair[1] } : null,
  };
}

/** The only thing a shared page ever receives: numbers, dates and ids from the public catalog. */
export function toShare(s) {
  const pub = (x) => x && x.id ? x.id : null;
  return {
    v: 1, year: s.year, from: s.from, to: s.to, calls: s.calls, failed: s.failed, sessions: s.sessions, tools: s.tools,
    serverCount: s.servers.length, activeDays: s.activeDays, streak: s.streak.n, once: s.once,
    servers: s.servers.slice(0, 8).map((x) => ({ s: pub(x), n: x.n })),
    days: s.days, hours: s.hours, busiest: s.busiest,
    actions: s.actions, features: s.features, apps: s.apps, contributor: Boolean(s.maker), agents: s.agents.map((x) => x.a),
    first: s.first ? { s: pub(s.first), d: s.first.d } : null,
    newest: s.newest ? { s: pub(s.newest), d: s.newest.d } : null,
    pair: s.pair && s.pair.a.id && s.pair.b.id ? { a: s.pair.a.id, b: s.pair.b.id, n: s.pair.n } : null,
  };
}
