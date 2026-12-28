// Turns what the scan finds into the data of a page, over and over while it reads, and writes the pages.
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import * as zlib from "node:zlib";
import { AGENTS, EXTENSIONS, FEATURE_TEXT, signInLine } from "./catalog.mjs";
import { scan, summarize, toShare } from "./collect.mjs";
import { contributions } from "./contrib.mjs";
import { activity, together } from "./github.mjs";
import { ask, code } from "./host.mjs";
import { replays } from "./replay.mjs";

// The site shared pages go to. Set MCP_WRAPPED_SITE to use your own copy, or to "none" to hide sharing.
export const SITE = "https://mcpwrapped.dev";
const kept = () => join(homedir(), ".mcp-wrapped");

/**
 * Reads this computer's history and gives the data of the page. onUpdate gets { read, total, data } while it reads, with the
 * numbers so far, then { whole: true, data } when all of it is in, before the apps the page can show again have been found.
 */
export async function make({ year, apps = true, askServers = false, askGithub = false, extra = [], keep = join(kept(), "read.json.gz"), onProgress, onUpdate, signal }) {
  const site = home();
  const dataOf = (stats, shown = []) => (stats.calls ? { mode: "local", site, share: toShare(stats), local: stats, replays: shown } : null);
  // GitHub answers while the transcripts are read.
  const online = askGithub ? activity(year, { signal }).catch(() => null) : null;
  const found = await scan({ since: new Date(year, 0, 1).getTime(), keep, signal, onProgress, onPartial: onUpdate && ((so, read, total) => onUpdate({ read, total, data: dataOf(summarize(so, year)) })) });
  const stats = summarize(found, year); const github = await online; stats.maker = together(contributions(found.folders, year), github);
  if (!stats.calls) return { stats, data: null, apps: { shown: [], missing: [] }, unreadable: found.unreadable };
  if (apps) onUpdate?.({ whole: true, data: dataOf(stats) });
  const list = apps ? await replays(found, year, askServers || extra.length ? (l) => ask(l, { connectors: found.connectors, extra, settings: askServers }) : null, code({ fresh: askServers || extra.length > 0 })) : { shown: [], missing: [] };
  return { stats, github: askGithub ? Boolean(github) : null, data: dataOf(stats, list.shown), apps: list, unreadable: found.unreadable };
}

/** The website, or null when somebody turned it off. */
const home = () => { const site = process.env.MCP_WRAPPED_SITE ?? SITE; return site === "none" ? null : site.replace(/\/+$/, ""); };
const attempt = (fn) => { try { fn(); } catch {} };
const asset = (name) => readFileSync(new URL(`../assets/${name}`, import.meta.url), "utf8");
const inside = (page, data) => page.replace("/*DATA*/", () => JSON.stringify(data).replace(/</g, "\\u003c"));
const rule = (page, change) => page.replace(/(<meta http-equiv="Content-Security-Policy" content=")([^"]*)"/, (_, a, x) => `${a}${change(x)}"`);

/** The page may ask the website whether there is something to compare with, and for the public totals. It can connect to nothing else. */
const template = () => { const page = asset("wrapped.html"), site = home(); return site ? rule(page, (x) => `${x}; connect-src ${["compare", "totals"].map((x) => new URL(`${site}/api/${x}`).href).join(" ")}`) : page; };

/** The finished page, in one file. It can load the code of the apps in it, from their own addresses and nowhere else. */
export function finished(data) {
  const from = [...new Set(data.replays.flatMap((x) => x.from))], page = template();
  return inside(from.length ? rule(page, (x) => x.replace(/\b(script|style|font|img)-src [^;]+/g, (y) => `${y} ${from.join(" ")}`)) : page, data);
}

/** A page that opens right away and picks up the numbers from a file next to it. Both stay on this computer, and there is no server. With `at`, it opens on that slide. */
export function livePage(out, { at, year } = {}) {
  const dir = join(kept(), "live"), id = randomBytes(8).toString("hex"), file = join(dir, `${id}.html`), feed = join(dir, `${id}.js`);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const f of readdirSync(dir)) try { if (Date.now() - statSync(join(dir, f)).mtimeMs > 864e5) rmSync(join(dir, f)); } catch {}
  const put = (path, text) => { writeFileSync(path + ".new", text, { mode: 0o600 }); renameSync(path + ".new", path); };
  // A full disk costs the view while it reads, not the page itself.
  let k = 0; const write = (update) => attempt(() => put(feed, `mcpWrapped(${JSON.stringify({ k: ++k, ...update }).replace(/</g, "\\u003c")})`));
  put(file, inside(rule(template(), (x) => x.replace("script-src ", "script-src file: ")), { live: `${id}.js`, page: pathToFileURL(out).href, at, year }));
  write({ read: 0, total: 0, data: null });
  return { file, write, finish(path, data) {
    const url = pathToFileURL(path).href; write({ done: true, page: url, data });
    // Once this tab is reloaded, it goes to the finished page.
    attempt(() => put(file, `<!doctype html><meta charset="utf-8"><title>MCP Wrapped</title><script>location.replace(${JSON.stringify(url).replace(/</g, "\\u003c")} + location.hash)</script>`));
    // By then the page has it. A tab that was asleep reloads, and ends up at the finished page.
    setTimeout(() => rmSync(feed, { force: true }), 1000);
  } };
}

/** Opens a file or a link in the browser. */
export function open(file) {
  if (process.env.BROWSER === "none") return;
  const [cmd, args] = process.platform === "darwin" ? ["open", [file]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", file]] : ["xdg-open", [file]];
  start(cmd, args);
}
const start = (cmd, args) => { const p = spawn(cmd, args, { stdio: "ignore", detached: true }); p.on("error", () => {}); p.unref(); };

/** Shows a file in its folder, so that it can be dragged into a post. */
export function reveal(file) {
  if (process.env.BROWSER === "none") return;
  if (process.platform === "darwin") start("open", ["-R", file]); else if (process.platform === "win32") start("explorer.exe", [`/select,${file}`]); else start("xdg-open", [dirname(file)]);
}

/** What came out, in a few lines of text. */
export function summary({ stats, github, apps, unreadable }, { page, hint } = {}) {
  const n = (x) => x.toLocaleString("en-US"), top = stats.servers.slice(0, 3).map((s) => `${s.label} (${n(s.n)})`).join(", ");
  return [`${n(stats.calls)} calls to ${stats.servers.length} MCP servers, ${stats.from} to ${stats.to}`, `Top: ${top}`, `From: ${stats.agents.map((x) => `${AGENTS[x.a]} (${n(x.n)}, since ${x.from})`).join(", ")}`,
    stats.apps && `MCP Apps: ${n(stats.apps)} app${stats.apps === 1 ? "" : "s"}, used ${n(stats.features.find((x) => x.f === "apps").n)} times`,
    ...[["MCP Extensions", true], ["Core MCP features", false]].map(([title, extension]) => { const l = stats.features.filter((x) => EXTENSIONS.includes(x.f) === extension); return l.length && `${title}: ${l.map((x) => `${FEATURE_TEXT[x.f]} ${n(x.n)}`).join(", ")}`; }),
    apps.shown.length && `Apps the page tries to show again, leaving out any that need their server: ${apps.shown.map((x) => `${x.label} (${x.tool}, ${n(x.calls.length)} ${x.calls.length === 1 ? "call" : "calls"})`).join(", ")}`,
    ...apps.missing.slice(0, 8).map((x) => `App page not on this computer: ${x.uri} from ${x.label} (${n(x.n)} calls with a saved result)`),
    apps.missing.length && hint && "To ask the MCP servers in your settings for those pages, add --ask-servers.",
    stats.signIn.length && `Sign-in: ${signInLine(stats.signIn)}`,
    stats.maker?.n && `Your commits in MCP's own repositories: ${stats.maker.repos.filter((r) => r.n).map((r) => `${r.name} ${n(r.n)}`).join(", ")}`,
    stats.maker?.github && Object.values(stats.maker.github).some(Boolean) && `Also there, from GitHub: ${[["pulls", "pull request"], ["reviews", "review"], ["issues", "issue"], ["discussions", "discussion"]].filter(([k]) => stats.maker.github[k]).map(([k, one]) => `${n(stats.maker.github[k])} ${one}${stats.maker.github[k] === 1 ? "" : "s"}`).join(", ")}`,
    stats.maker?.roles && `Role, from MCP's public list of maintainers: ${stats.maker.roles.join("; ")}`,
    github === false && "GitHub didn't answer, so contributions come only from the copies of MCP's repositories on this computer. It takes the gh command, signed in with gh auth login.",
    stats.housekeeping && `Left out: ${n(stats.housekeeping)} calls to servers the apps use for their own housekeeping`,
    unreadable && `Could not read ${unreadable} history files${zlib.zstdDecompressSync ? "" : ". Codex compresses its older sessions: Node.js 22.15 or newer, or the zstd command, can open them"}`, page && `Page: ${page}`].filter(Boolean).join("\n");
}
