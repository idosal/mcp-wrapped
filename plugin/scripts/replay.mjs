// Finds MCP Apps this computer can still draw: the app's page is saved here, and so are the input and the result of a call.
// It takes one call for each app, for the page on this computer only. A shared page never gets any of it.
import { statSync } from "node:fs";
import { resolveServer } from "./catalog.mjs";
import { b, eachChunk, eachHead, eachLine, eachRow, parse, text } from "./lines.mjs";
import { rows } from "./sqlite.mjs";

const MOST = 12, FILES = 60, ROOM = 4e5, PAGES = 16e6, RESULTS = 2.5e6, EACH = 120;

/** Each reader calls got(id, input, result) for the calls it was asked for. */
const READ = {
  async codex(path, ids, got) {
    const left = new Set(ids), found = (id, input, result) => { if (left.delete(id) && result) got(id, input, result); return left.size > 0; };
    // The id is near the start, so other calls' results are never read.
    const want = (head) => /"type":"(McpToolCall|mcp_tool_call_end)"/.test(head) && [...head.matchAll(/"(?:id|call_id)":"([^"]+)"/g)].some((m) => left.has("cx:" + m[1]));
    await eachLine(path, statSync(path).size, 700, want, (line) => { const p = parse(line)?.payload, i = p?.item; return i ? found("cx:" + i.id, i.arguments, i.result) : found("cx:" + p?.call_id, p?.invocation?.arguments, p?.result?.Ok); });
  },
  claude(path, ids, got) {
    const asked = new Map(), CALL = text('"name":"mcp__', ':"mcp__'), ANSWER = b('"tool_use_id":"'), list = [...ids].map((id) => [id, b(id)]);
    eachChunk(path, (buf, end) => eachHead(buf, end, 1000, (start, stop, head) => {
      const line = buf.subarray(start, stop);
      if (!head.includes('"tool_use_id":"') && CALL(line) && list.some(([, x]) => line.includes(x))) { for (const c of parse(line)?.message?.content ?? []) if (c?.type === "tool_use" && ids.has(c.id)) asked.set(c.id, c.input); return; }
      if (!asked.size) return;
      for (let at = line.indexOf(ANSWER); at >= 0; at = line.indexOf(ANSWER, at + 1)) {
        const s = at + ANSWER.length, id = line.toString("latin1", s, Math.max(s, Math.min(s + 100, line.indexOf(34, s)))); if (!asked.has(id)) continue;
        const d = parse(line), c = d?.type === "user" && Array.isArray(d.message?.content) && d.message.content.find((x) => x?.type === "tool_result" && x.tool_use_id === id);
        if (c) got(id, asked.get(id), { content: typeof c.content === "string" ? [{ type: "text", text: c.content }] : c.content ?? [], ...(d.mcpMeta?.structuredContent && { structuredContent: d.mcpMeta.structuredContent }), ...(d.mcpMeta?._meta && { _meta: d.mcpMeta._meta }) });
      }
    }));
  },
  goose(path, ids, got) {
    const asked = new Map();
    for (const s of new Set([...ids].map((id) => id.slice(3, id.lastIndexOf(":"))))) {
      if (!/^[\w-]+$/.test(s)) continue;
      for (const r of rows(path, `SELECT content_json AS c FROM messages WHERE session_id = '${s}' AND json_valid(content_json)`)) for (const x of JSON.parse(r.c)) {
        const id = `go:${s}:${x.id}`; if (!ids.has(id)) continue;
        if (x.type === "toolRequest") asked.set(id, x.toolCall?.value?.arguments); else if (x.type === "toolResponse" && x.toolResult?.value) got(id, asked.get(id), x.toolResult.value);
      }
    }
  },
  kiro(path, ids, got) {
    const asked = new Map();
    eachRow(path, ({ payload: p }) => { const id = "ki:" + p?.toolCallId, m = p?._meta?.kiro?.mcpApp; if (!ids.has(id)) return; if (p.type === "tool_call") asked.set(id, p.args); else if (m?.result) got(id, asked.get(id), m.result); });
  },
};
READ["claude-code"] = READ.cowork = READ.claude;

/** The arguments the tool got. A gateway wraps them, next to the name of the tool. */
const given = (input) => (typeof input?.tool_id === "string" && input.arguments && typeof input.arguments === "object" ? input.arguments : input ?? {});
/** How much there is to see in a result. Different numbers in a row count most, since those make a line. A chart with no data has as many dates and labels as a full one, so those count less the more zeros there are. */
function variety(result) {
  const numbers = new Set(), line = new Set(), words = new Set(); let all = 0, zero = 0;
  const walk = (x, deep) => { if (x && typeof x === "object") { if (Array.isArray(x) && x.length > 1 && typeof x[0] === "number") for (const v of x) if (v) line.add(v); if (deep < 14) for (const v of Object.values(x)) walk(v, deep + 1); } else if (typeof x === "number") { all++; if (x) numbers.add(x); else zero++; } else if (typeof x === "string") words.add(x); };
  walk(result.structuredContent ?? result.content, 0); return Math.min(80, line.size) * 6 + Math.min(80, numbers.size) + (Math.min(60, words.size) * (all - zero + 1)) / (all + 1);
}
/** The https addresses a page loads its code and styles from. */
export const loads = (html) => [...new Set([...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*["']?(https:\/\/[^"'\s>]+)/gi)].flatMap((m) => { try { return [new URL(m[1]).origin]; } catch { return []; } }))];

/** The code and styles a page names, from the addresses it gives, put into the page. A page with a part that can't be had stays as it was. */
export async function whole(html, get) {
  const parts = [...html.matchAll(/<script\b[^>]*?\bsrc\s*=\s*["']?(https:\/\/[^"'\s>]+)["']?[^>]*>\s*<\/script>|<link\b[^>]*?\bhref\s*=\s*["']?(https:\/\/[^"'\s>]+)["']?[^>]*>/gi)];
  // Scripts that wait for the page, or for each other, only work the way they are.
  if (!parts.length || parts.some((m) => (m[1] ? /\btype\s*=\s*["']?module|\b(async|defer)\b/i.test(m[0].replace(/https:[^"'\s>]+/, "")) : !/\brel\s*=\s*["']?stylesheet/i.test(m[0])))) return html;
  const got = await Promise.all(parts.map((m) => get(m[1] ?? m[2]))); if (got.some((x) => typeof x !== "string")) return html;
  let i = 0; return html.replace(/<script\b[^>]*?\bsrc\s*=\s*["']?https:[^>]*>\s*<\/script>|<link\b[^>]*?\bhref\s*=\s*["']?https:[^>]*>/gi, () => { const js = parts[i][1], text = got[i++]; return js ? `<script>${text.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--")}</script>` : `<style>${text.replace(/<\/(style)/gi, "<\\/$1")}</style>`; });
}

/** The apps to draw, the most used first, each with the calls whose input and result are saved, and the apps whose page is not on this computer. ask(missing) can get more pages, and get(url) the code they name. */
export async function replays({ calls, connectors = {}, openers = [], pages = [] }, year, ask, get) {
  const uris = new Map(openers.map(([k, uri]) => { const [s, t] = k.split("\n"); return [resolveServer(s, connectors).key + "\n" + t, uri]; })), saved = new Map(pages.map((p) => [p.uri, p.html])), groups = new Map(), known = new Map();
  for (const c of calls) {
    if (!READ[c.agent] || !c.path || c.failed || c.denied || c.own || new Date(c.t).getFullYear() !== year) continue;
    if (!known.has(c.server)) known.set(c.server, resolveServer(c.server, connectors)); const s = known.get(c.server); if (s.housekeeping) continue;
    const uri = typeof c.app === "string" ? c.app : uris.get(s.key + "\n" + c.tool); if (typeof uri !== "string") continue;
    if (!groups.has(uri)) groups.set(uri, { uri, key: s.key, label: s.label, calls: [], got: [] }); groups.get(uri).calls.push(c);
  }
  const ranked = [...groups.values()].sort((x, y) => y.calls.length - x.calls.length), missing = () => ranked.filter((g) => !saved.has(g.uri)).map((g) => ({ key: g.key, label: g.label, uri: g.uri, n: g.calls.length }));
  if (ask && missing().length) for (const p of await ask(missing())) saved.set(p.uri, p.html);
  // A file can have calls of more than one app, and is read once for all of them.
  const drawn = ranked.filter((x) => saved.has(x.uri)).slice(0, MOST), files = new Map(), of = new Map();
  for (const g of drawn) { const mine = new Set(); for (const c of g.calls.sort((x, y) => y.t - x.t)) { const k = c.agent + "\n" + c.path; if (!mine.has(k)) { if (mine.size === FILES) continue; mine.add(k); } if (!files.has(k)) files.set(k, new Set()); files.get(k).add(c.id); of.set(c.id, { g, c }); } }
  const keep = (id, input, r) => {
    const { g, c } = of.get(id), result = { content: r.content ?? [], ...((r.structuredContent ?? r.structured_content) && { structuredContent: r.structuredContent ?? r.structured_content }), ...((r._meta ?? r.meta) && { _meta: r._meta ?? r.meta }) }, size = JSON.stringify(result).length;
    if (r.isError || r.is_error || size > ROOM) return; const score = variety(result), d = new Date(c.t); if (score) g.got.push({ score, size, tool: c.tool, key: known.get(c.server).key + "\n" + c.tool, d: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, input: given(input), result });
  };
  const queue = [...files], work = async () => { for (let x; (x = queue.shift()); ) try { const [agent, path] = x[0].split("\n"); await READ[agent](path, x[1], keep); } catch {} }; await Promise.all(Array.from({ length: 4 }, work));
  const shown = []; let size = 0;
  for (const g of drawn) {
    if (!g.got.length) continue; const html = get ? await whole(saved.get(g.uri), get) : saved.get(g.uri); if (size + html.length > PAGES) continue; size += html.length;
    // The one with the most to see comes first. The same question asked again shows the same thing.
    const seen = new Set(); let room = RESULTS; const list = g.got.sort((x, y) => y.score - x.score).filter((x) => { const k = x.tool + JSON.stringify(x.input); if (seen.has(k) || seen.size === EACH || x.size > room) return false; seen.add(k); room -= x.size; return true; });
    shown.push({ label: g.label, tool: list[0].tool, html, from: loads(html), calls: list.map(({ key, tool, d, input, result }) => ({ key, tool, d, input, result })) });
  }
  return { shown, missing: missing() };
}
