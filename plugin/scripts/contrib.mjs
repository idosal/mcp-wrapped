// Finds commits this person landed in MCP's own repositories. It looks only at copies already on this computer,
// in folders the transcripts mention, and never fetches.
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { homedir } from "node:os";

const read = (p) => { try { return readFileSync(p, "utf8"); } catch { return ""; } };
const kind = (p) => { try { const s = statSync(p); return s.isDirectory() ? "dir" : "file"; } catch { return null; } };

/** The folder that holds a project's history. A worktree's .git is a file that points to it. */
function gitDir(folder, seen) {
  const passed = [];
  for (let d = folder; ; d = dirname(d)) {
    if (seen.has(d)) { const g = seen.get(d); for (const p of passed) seen.set(p, g); return g; }
    passed.push(d);
    const dot = join(d, ".git"), is = kind(dot); let g = is === "dir" ? dot : undefined;
    if (is === "file") { const own = resolve(d, /^gitdir: (.+)$/m.exec(read(dot))?.[1]?.trim() ?? ".git"), shared = read(join(own, "commondir")).trim(); g = shared ? resolve(own, shared) : own; }
    if (g || dirname(d) === d) { for (const p of passed) seen.set(p, g ?? null); return g ?? null; }
  }
}

/** Remotes that point to a repository under github.com/modelcontextprotocol. */
export function mcpRemotes(config) {
  return [...config.matchAll(/^\[remote "([^"\n]+)"\]([^[]*)/gm)].flatMap(([, remote, body]) => { const m = /^\s*url\s*=\s*(?:https:\/\/(?:[^@\s/]+@)?|git@|ssh:\/\/git@)github\.com[:/]modelcontextprotocol\/([\w.-]+?)(?:\.git)?\/?\s*$/im.exec(body); return m && !remote.startsWith("-") ? [{ remote, repo: m[1].toLowerCase() }] : []; });
}

export const day = (time) => { const d = new Date(time * 1000), two = (v) => String(v).padStart(2, "0"); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

const PULL = /^Merge pull request #(\d+) /;

/** For each commit, the merge of the pull request that brought it in. The branch itself is the line of first parents, and a merge brings in what was not on that line before. */
function landings(log, tip) {
  const via = new Map(), walk = (from) => {
    const line = []; for (let h = from; h && log.has(h) && !via.has(h); h = log.get(h).parents[0]) { line.push(h); via.set(h, null); }
    for (const h of line.reverse()) {
      const { parents, text } = log.get(h); if (parents.length < 2) continue; if (!PULL.test(text)) { for (const p of parents.slice(1)) walk(p); continue; }
      via.set(h, h); for (const todo = parents.slice(1); todo.length;) { const c = todo.pop(); if (!log.has(c) || via.has(c)) continue; via.set(c, h); todo.push(...log.get(c).parents); }
    }
  };
  walk(tip); return via;
}

/** Commits by this person, or with them as co-author, on the main branch of each repository. Null when there are none. */
export function contributions(folders, year, env = process.env, home = homedir()) {
  const seen = new Map(), dirs = new Set([...folders].map((f) => gitDir(f, seen)).filter(Boolean)), found = new Map();
  // These settings keep git from fetching anything or running a program that a project's own settings name.
  const git = (dir, ...args) => { const r = spawnSync("git", ["--no-pager", "--git-dir", dir, ...args], { encoding: "utf8", timeout: 20000, maxBuffer: 1 << 28, windowsHide: true, env: { ...env, GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" } }); return r.status === 0 ? r.stdout : null; };
  const login = /^\s+user:\s*([\w-]+)\s*$/m.exec(read(join(env.GH_CONFIG_DIR || join(env.XDG_CONFIG_HOME || join(home, ".config"), "gh"), "hosts.yml")))?.[1]?.toLowerCase();
  for (const dir of dirs) for (const { remote, repo } of mcpRemotes(read(join(dir, "config")))) {
    const email = git(dir, "config", "user.email")?.trim().toLowerCase();
    const mine = (e) => { e = e.toLowerCase(); return (email && e === email) || (login && /^(?:\d+\+)?([\w-]+)@users\.noreply\.github\.com$/.exec(e)?.[1] === login); };
    let out = null;
    for (const branch of ["HEAD", "main", "master"]) if ((out = git(dir, "log", "--no-show-signature", "--format=%H%x09%P%x09%ct%x09%ae%x09%(trailers:key=Co-authored-by,valueonly,separator=%x2C)%x09%s", `refs/remotes/${remote}/${branch}`, "--")) !== null) break;
    const log = new Map((out ?? "").split("\n").filter(Boolean).map((l) => { const [h, parents, time, author = "", others = "", ...text] = l.split("\t"); return [h, { parents: parents.split(" ").filter(Boolean), time: +time, author, others, text: text.join(" ") }]; }));
    const own = [...log].filter(([, c]) => c.author && new Date(c.time * 1000).getFullYear() === year && (mine(c.author) || [...c.others.matchAll(/<([^<>\s]+)>/g)].some((m) => mine(m[1])))); if (!own.length) continue;
    // A squashed commit names its pull request. For the others, the merge does, with the title in its text.
    const via = landings(log, log.keys().next().value), merges = [...new Set(own.map(([h]) => via.get(h)).filter(Boolean))], titles = new Map((merges.length ? git(dir, "log", "--no-show-signature", "--no-walk", "--format=%H%x09%b%x00", ...merges, "--") ?? "" : "").split("\0").map((l) => { const [h, body = ""] = l.trim().split("\t"); return [h, body.split("\n").find((x) => x.trim())?.trim()]; }));
    if (!found.has(repo)) found.set(repo, new Map());
    for (const [h, { time, text }] of own) { const squashed = /^(.*?)\s*\(#(\d+)\)\s*$/.exec(text), m = via.get(h); if (!found.get(repo).has(h)) found.get(repo).set(h, { h, at: time, ...(squashed ? { t: squashed[1] || text, pr: +squashed[2] } : m ? { t: titles.get(m) || text, pr: +PULL.exec(log.get(m).text)[1] } : { t: text }) }); }
  }
  const repos = [...found].map(([name, all]) => ({ name, n: all.size, list: [...all.values()].sort((a, b) => a.at - b.at).map(({ at, ...c }) => ({ ...c, d: day(at) })) })).sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1));
  return repos.length ? { n: repos.reduce((a, r) => a + r.n, 0), repos } : null;
}
