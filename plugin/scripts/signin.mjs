// How each server signs in, from the settings files that list MCP servers. Only the kind is kept:
// keys, tokens and addresses are looked at to tell the kind, and never copied out.
import { readFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";

/** Strongest first: a server that signs in one way in one app and another way elsewhere counts once, as the first of these. */
export const SIGN_IN = ["oauth", "key", "account", "none", "local"];
const SECRET = /(^|[-_])(api-?key|key|token|secret|password|auth|authorization|credentials?)($|[-_])/i;
const secret = (o) => Boolean(o && typeof o === "object" && Object.keys(o).some((k) => SECRET.test(k)));

/** The kind for one entry of a settings file, or null when it doesn't say. */
export function kindOf(v) {
  if (!v || typeof v !== "object") return null;
  const url = v.url ?? v.serverUrl ?? v.httpUrl;
  if (url) return v.bearer_token_env_var || [v.headers, v.http_headers, v.env_http_headers].some(secret) || /[?&](api[-_]?key|key|token|access_token)=/i.test(url) ? "key" : v.oauth ? "oauth" : null;
  if (!v.command) return null;
  return secret(v.env) || (Array.isArray(v.args) && v.args.some((a) => /^--?[\w-]*(key|token|secret|password)(=|$)/i.test(a))) ? "key" : "local";
}

/** The [mcp_servers.*] tables of Codex's settings, read without a TOML library: the names of the fields, and the address. */
export function codexServers(text) {
  const out = {}; let at = null;
  for (const line of text.split(/\r?\n/)) {
    const table = /^\s*\[([^\]]+)\]/.exec(line);
    if (table) {
      const m = /^mcp_servers\.(?:"([^"]+)"|([\w-]+))(?:\.([\w-]+))?/.exec(table[1].trim());
      at = m ? (out[m[1] ?? m[2]] ??= {}) : null; if (at && m[3]) at = at[m[3]] ??= {};
      continue;
    }
    const m = at && /^\s*"?([\w-]+)"?\s*=\s*(.*)$/.exec(line); if (!m) continue;
    at[m[1]] = m[2].startsWith("{") ? Object.fromEntries([...m[2].matchAll(/"?([\w-]+)"?\s*=/g)].map((x) => [x[1], true])) : m[2].startsWith("[") ? [...m[2].matchAll(/"([^"]*)"/g)].map((x) => x[1]) : m[2];
  }
  return out;
}

/** Every server in the settings files, as { name, v }: v is its entry. The files in folders are a project's, the others are the person's own. */
export function settingsServers(folders = [], env = process.env, home = homedir(), os = platform()) {
  const apps = os === "darwin" ? join(home, "Library", "Application Support") : os === "win32" ? env.APPDATA || join(home, "AppData", "Roaming") : env.XDG_CONFIG_HOME || join(home, ".config"), codex = env.CODEX_HOME || join(home, ".codex");
  const found = [], take = (list) => { for (const [name, v] of Object.entries(list ?? {})) if (v && typeof v === "object") found.push({ name, v }); };
  const json = (path, use) => { try { use(JSON.parse(readFileSync(path, "utf8"))); } catch {} };
  json(env.CLAUDE_CONFIG_DIR ? join(env.CLAUDE_CONFIG_DIR.split(",")[0].trim(), ".claude.json") : join(home, ".claude.json"), (d) => { take(d.mcpServers); for (const p of Object.values(d.projects ?? {})) take(p?.mcpServers); });
  try { take(codexServers(readFileSync(join(codex, "config.toml"), "utf8"))); } catch {}
  for (const f of [join(apps, "Claude", "claude_desktop_config.json"), join(home, ".cursor", "mcp.json"), join(env.COPILOT_HOME || join(home, ".copilot"), "mcp-config.json"), join(home, ".kiro", "settings", "mcp.json"), join(home, ".gemini", "antigravity", "mcp_config.json"), ...folders.flatMap((d) => [join(d, ".mcp.json"), join(d, ".cursor", "mcp.json")])]) json(f, (d) => take(d.mcpServers));
  for (const f of [...["Code", "Code - Insiders", "VSCodium"].map((e) => join(apps, e, "User", "mcp.json")), ...folders.map((d) => join(d, ".vscode", "mcp.json"))]) json(f, (d) => take(d.servers));
  return found;
}

/** [server, kind] for every server in a settings file that tells. */
export const settingsSignIns = (...where) => settingsServers(...where).map(({ name, v }) => [name, kindOf(v)]).filter(([, kind]) => kind);
