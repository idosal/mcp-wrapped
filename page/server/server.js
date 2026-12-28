// The plugin's MCP server. One tool opens the page in the chat, as an MCP App, another opens it at the card, to share. Both
// return right away. The page then asks for the numbers itself while the history is being read. A host that can't show apps gets the page in the browser instead.
import { getUiCapability, registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { appendFileSync, constants, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { z } from "zod";
import { check } from "../src/payload.js";
import { AGENTS } from "../src/story.js";
import { inWords, readTotals } from "../src/totals.js";
import { finished, livePage, make, open, reveal, SITE, summary } from "./make.mjs";

// An app can replace the plugin's folder while this runs from it, as Codex does when it starts, and nothing can be started from a folder that is gone.
try { process.chdir(homedir()); } catch {}

const PAGE = "ui://mcp-wrapped/page.html", version = JSON.parse(readFileSync(new URL("../.claude-plugin/plugin.json", import.meta.url), "utf8")).version;
const server = new McpServer({ name: "mcp-wrapped", version }), runs = new Map(), stop = new AbortController();
const text = (t, more = {}) => ({ content: [{ type: "text", text: t }], ...more });
const yearOf = (y) => { const now = new Date(); return y ?? (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()); };
const nothing = (year) => `There are no MCP calls from ${year} in the agent transcripts on this computer. Chats on claude.ai and chatgpt.com are not stored here.`;
const year = z.number().int().min(2024).max(new Date().getFullYear()).optional().describe("The year to sum up. Leave it out for the current one, or for last year in January.");

/** Starts reading, or joins the reading that is already going on. */
function run(year, onUpdate) {
  const old = runs.get(year); if (old && !old.over) { if (onUpdate) { old.more.add(onUpdate); onUpdate(old.update); } return old; }
  const r = { k: 0, update: { read: 0, total: 0, data: null }, waiting: new Set(), more: new Set(onUpdate ? [onUpdate] : []), over: false }; runs.set(year, r);
  r.tell = (u) => { r.k++; r.update = u; for (const go of r.waiting) go(); r.waiting.clear(); for (const fn of r.more) fn(u); };
  // Listing the files takes a moment, so the answer to the call goes out first.
  r.result = new Promise((go) => setTimeout(go, 20)).then(() => make({ year, askServers: true, askGithub: true, signal: stop.signal, onUpdate: r.tell })).then(
    (x) => { r.over = true; r.when = Date.now(); r.page = x.data && join(homedir(), `mcp-wrapped-${year}.html`); if (x.data) writeFileSync(r.page, finished(x.data), { mode: 0o600 }); r.tell(x.data ? { done: true, data: x.data, summary: summary(x, { page: r.page }) } : { empty: true, year }); return x; },
    (e) => { r.over = true; r.tell({ stopped: true }); throw e; });
  r.result.catch(() => {}); return r;
}

/** The numbers the user has just seen, when that was within the hour, or else new ones. */
const latest = (year, onUpdate) => { const r = runs.get(year); return r?.update.done && Date.now() - r.when < 3_600_000 ? r : run(year, onUpdate); };
/** Tells the app how far the reading is, if it asked. */
const progress = (ctx) => (u) => { const token = ctx?.mcpReq?._meta?.progressToken; if (token !== undefined && u.total) ctx.mcpReq.notify?.({ method: "notifications/progress", params: { progressToken: token, progress: u.read, total: u.total, message: "Reading transcripts" } })?.catch?.(() => {}); };

/** Shows the page in the chat, or in the browser when the app can't show it. With `at`, it opens on that slide. */
async function show({ year: y, ctx, at, chat, browser }) {
  const year = yearOf(y);
  if (getUiCapability(server.server.getClientCapabilities())?.mimeTypes?.includes(RESOURCE_MIME_TYPE)) {
    // The card has the numbers of the page the user has just seen.
    if (at) latest(year); else run(year); return text(chat(year), { structuredContent: { year, ...(at && { at }) } });
  }
  const page = join(homedir(), `mcp-wrapped-${year}.html`), live = livePage(page, { at, year }); let r; open(live.file);
  const said = progress(ctx);
  try { r = run(year, (u) => { if (!u.done) live.write(u); said(u); }); const x = await r.result; if (!x.data) return text(nothing(year)); live.finish(r.page, x.data); return text(`${browser}\n${summary(x, { page: r.page })}`); }
  catch (e) { live.write({ stopped: true }); return text(`MCP Wrapped stopped: ${e.message}`, { isError: true }); }
}
const annotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }, _meta = { ui: { resourceUri: PAGE } };

registerAppTool(server, "open_wrapped", {
  title: "Open MCP Wrapped",
  description: "Opens the user's MCP Wrapped: a page that sums up their year of MCP use, made from the agent transcripts on this computer. It fills in while it reads, so call it once and don't wait for it. It saves the page in the user's home folder, and asks the MCP servers in their settings for the pages of apps they used.",
  inputSchema: z.object({ year }), annotations, _meta,
}, ({ year }, ctx) => show({ year, ctx, browser: "The page is open in the user's browser.",
  chat: (y) => `MCP Wrapped for ${y} is open in the chat, and fills in by itself while it reads this computer's history. The first time takes up to a minute or so. There is nothing to wait for: the user can watch it, and the numbers are added to the conversation once they are in, if this app supports that.` }));

// Sharing is up to the person: this shows what there is to share, and the buttons are theirs to press.
const online = process.env.MCP_WRAPPED_SITE !== "none", ways = online ? "save it as a picture, make a video of the page, or share the page" : "save it as a picture or make a video of the page", theirs = online ? " Sharing it opens a preview first, and nothing is uploaded until the user presses Publish there. Leave that to them." : "";
registerAppTool(server, "share_wrapped", {
  title: "Share MCP Wrapped",
  description: `Opens the user's MCP Wrapped at their card, where they can ${ways}. Use it when they want to share, post, save or publish it. It uploads nothing itself.`,
  inputSchema: z.object({ year }), annotations, _meta,
}, ({ year }, ctx) => show({ year, ctx, at: "card", browser: `The page is open in the user's browser, at their card. There they can ${ways}.${theirs}`,
  chat: (y) => `The user's card for ${y} is open in the chat. There they can ${ways}.${theirs} If this computer's history hasn't been read yet, the card shows up once it has, which can take a minute or so.` }));

// The numbers themselves, for the model: the user's own, and the public ones. It can compare them or answer questions with them.
server.registerTool("get_results", {
  title: "Get the user's MCP Wrapped numbers",
  description: "Gets the numbers of the user's own MCP Wrapped, without opening the page: calls, servers, tools, days, hours, kinds of calls, MCP features and agents. Use it to answer a question about their year in MCP, or next to get_public_statistics to compare. It reads the agent transcripts on this computer, which can take a minute or so the first time, and saves the page like open_wrapped does.",
  inputSchema: z.object({ year }), annotations,
}, async ({ year: y }, ctx) => {
  const year = yearOf(y); let x; try { x = await latest(year, progress(ctx)).result; } catch (e) { return text(`MCP Wrapped stopped: ${e.message}`, { isError: true }); } if (!x.data) return text(nothing(year));
  const { share, local } = x.data, out = { ...inWords(share), topServers: local.servers.slice(0, 10).map((v) => ({ name: v.label ?? "A server without a name", calls: v.n })), agents: Object.fromEntries(local.agents.map((v) => [AGENTS[v.a], v.n])) };
  return text(JSON.stringify(out), { structuredContent: out });
});

// It only asks the website for what is public there. What comes back is checked again here, so a page can't put words in.
const site = (process.env.MCP_WRAPPED_SITE ?? SITE).replace(/\/+$/, "");
async function ask(path) {
  let r, body; try { r = await fetch(site + path, { redirect: "error", signal: AbortSignal.timeout(10_000) }); body = r.status === 404 || r.ok ? (await r.text()).slice(0, 65_536) : ""; } catch { throw new Error(`${site} didn't answer.`); }
  if (r.status === 404 && r.headers.get("content-type")?.includes("json")) throw new Error("There is no such page. It may have been deleted."); try { return JSON.parse(body); } catch { throw new Error(`${site} didn't answer with numbers.`); }
}
if (online) server.registerTool("get_public_statistics", {
  title: "Get public MCP Wrapped statistics",
  description: "Gets the statistics of all the MCP Wrapped pages people have shared for a year: the median and spread of calls, servers, tools and days, and the part of the pages that has each well-known server, MCP feature, agent and type. With the link of one shared page, it gets the numbers of that page. It sends nothing of the user's.",
  inputSchema: z.object({ year, link: z.string().max(300).optional().describe(`The link of one shared page, such as ${site}/w/abcdefghjkmn. Leave it out for all of them together.`) }), annotations: { readOnlyHint: true, openWorldHint: true },
}, async ({ year: y, link }) => {
  try {
    if (link) {
      const id = link.startsWith(`${site}/w/`) && /^([a-z2-9]{12})\/?$/.exec(link.slice(site.length + 3))?.[1]; if (!id) return text(`That isn't the link of a shared page. They look like ${site}/w/abcdefghjkmn.`, { isError: true });
      const c = check((await ask(`/api/wrapped/${id}`))?.share); if (!c.ok) throw new Error("That page can't be read."); const out = inWords(c.share); return text(JSON.stringify(out), { structuredContent: out });
    }
    const year = yearOf(y), out = readTotals(await ask(`/api/totals?year=${year}`), year); if (!out) throw new Error("The statistics can't be read.");
    return text(out.enough ? JSON.stringify(out) : `Too few people have shared a page for ${year} to say anything about all of them. With the link of one shared page, this gets the numbers of that page.`, { structuredContent: out });
  } catch (e) { return text(`There are no statistics to give: ${e.message}`, { isError: true }); }
});

// The page asks for these. The model doesn't see them.
if (online) registerAppTool(server, "read_public", {
  title: "Read the public totals", description: "Gives the page the totals of all shared pages, to compare with, or only whether there are any yet. It sends nothing of the user's.", inputSchema: z.object({ year, offer: z.boolean().optional() }),
  annotations: { readOnlyHint: true, openWorldHint: true }, _meta: { ui: { resourceUri: PAGE, visibility: ["app"] } },
}, async ({ year: y, offer }) => {
  try {
    const year = yearOf(y); if (offer) { const r = await ask(`/api/compare?year=${year}`); return text("Whether to offer it.", { structuredContent: { offer: r?.offer === true } }); }
    const t = await ask(`/api/totals?year=${year}`); if (!readTotals(t, year)) throw new Error("The totals can't be read."); return text("The totals.", { structuredContent: { totals: t } });
  } catch (e) { return text(e.message, { isError: true }); }
});
registerAppTool(server, "read_wrapped", {
  title: "Read the numbers so far", description: "Gives the page the numbers so far.", inputSchema: z.object({ year, seen: z.number().int().optional() }),
  annotations: { readOnlyHint: true, openWorldHint: false }, _meta: { ui: { resourceUri: PAGE, visibility: ["app"] } },
}, async ({ year: y, seen = -1 }) => {
  const r = runs.get(yearOf(y)) ?? run(yearOf(y));
  if (r.k === seen && !r.over) await new Promise((go) => { r.waiting.add(go); setTimeout(go, 1500); });
  if (r.k === seen) return text("Nothing new.", { structuredContent: { k: r.k } });
  // The apps the page can show again are big, so the page asks for them one by one when it gets to them. A chat doesn't let an app load code from elsewhere, so those that have to are named, and open in the browser.
  const { data, ...rest } = r.update, saved = data && { here: data.replays.flatMap((x, i) => (x.from.length ? [] : [i])), away: [...new Set(data.replays.flatMap((x) => (x.from.length ? x.calls.map((c) => c.key) : [])))] };
  return text("The numbers so far.", { structuredContent: { k: r.k, ...rest, data: data && { ...data, replays: [], saved } } });
});
const PART = 384 * 1024;
registerAppTool(server, "read_app", {
  title: "Read a saved app", description: "Gives the page one of the apps it can show again, a part at a time.", inputSchema: z.object({ year, app: z.number().int().min(0), part: z.number().int().min(0) }),
  annotations: { readOnlyHint: true, openWorldHint: false }, _meta: { ui: { resourceUri: PAGE, visibility: ["app"] } },
}, async ({ year: y, app, part }) => {
  const r = runs.get(yearOf(y)), one = r?.over && r.update.data?.replays[app]; if (!one) return text("That app isn't here.", { isError: true });
  const packs = (r.packs ??= new Map()); if (!packs.has(app)) packs.set(app, gzipSync(JSON.stringify(one))); const pack = packs.get(app), parts = Math.ceil(pack.length / PART);
  const gz = pack.subarray(part * PART, (part + 1) * PART).toString("base64"); if (part >= parts - 1) packs.delete(app); return text("Part of an app.", { structuredContent: { gz, parts } });
});
registerAppTool(server, "wrapped_in_browser", {
  title: "Open the page in the browser", description: "Opens the finished page in the browser.", inputSchema: z.object({ year }),
  annotations: { readOnlyHint: true, openWorldHint: false }, _meta: { ui: { resourceUri: PAGE, visibility: ["app"] } },
}, async ({ year: y }) => { const r = runs.get(yearOf(y)); if (!r?.page || !r.over) return text("The page isn't finished yet.", { isError: true }); open(r.page); return text("Opened."); });

// For what the app that shows the page can't do itself: keep a picture or a video, and open a link. Both take only what the page makes.
const saving = new Map(), LIMIT = 96 * 1024 * 1024, looks = { png: (b) => b.subarray(1, 4).toString("latin1") === "PNG", mp4: (b) => b.subarray(4, 8).toString("latin1") === "ftyp" };
const drop = (id) => { const s = saving.get(id); if (!s) return; clearTimeout(s.late); saving.delete(id); rmSync(s.dir, { recursive: true, force: true }); };
registerAppTool(server, "save_file", {
  title: "Save a picture or video", description: "Saves the card or the video the page made in the user's home folder.", inputSchema: z.object({ id: z.string().regex(/^[\w-]{8,64}$/), name: z.string().regex(/^mcp-wrapped-\d{4}\.(?:png|mp4)$/), part: z.string().max(1024 * 1024), last: z.boolean() }),
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, _meta: { ui: { resourceUri: PAGE, visibility: ["app"] } },
}, async ({ id, name, part, last }) => {
  const [stem, end] = name.split("."); let s = saving.get(id); const bytes = Buffer.from(part, "base64");
  if (!s) { if (!looks[end](bytes)) return text("That isn't a picture or a video.", { isError: true }); const dir = mkdtempSync(join(tmpdir(), "mcp-wrapped-")); s = { dir, file: join(dir, name), size: 0 }; saving.set(id, s); }
  clearTimeout(s.late); s.late = setTimeout(drop, 120_000, id); s.late.unref();
  try {
    s.size += bytes.length; if (s.size > LIMIT) throw new Error("it is too big"); appendFileSync(s.file, bytes, { mode: 0o600 }); if (!last) return text("Got it.");
    // One that is already there stays, and the new one gets a number.
    for (let i = 1; ; i++) { const as = i > 1 ? `${stem}-${i}.${end}` : name, to = join(homedir(), as); try { copyFileSync(s.file, to, constants.COPYFILE_EXCL); } catch (e) { if (e.code === "EEXIST" && i < 1000) continue; throw e; } drop(id); reveal(to); return text(`Saved as ${as}.`, { structuredContent: { name: as } }); }
  } catch (e) { drop(id); return text(`It couldn't be saved: ${e.message}`, { isError: true }); }
});
registerAppTool(server, "open_link", {
  title: "Open a link of the page", description: "Opens one of the page's own links in the browser.", inputSchema: z.object({ year, url: z.string().max(20_000) }),
  annotations: { readOnlyHint: true, openWorldHint: true }, _meta: { ui: { resourceUri: PAGE, visibility: ["app"] } },
}, async ({ year: y, url }) => {
  const site = runs.get(yearOf(y))?.update.data?.site, own = site && url.startsWith(`${site}/share#`) && /^[\w-]+$/.test(url.slice(site.length + 7));
  if (!own && !/^https:\/\/github\.com\/modelcontextprotocol\/[\w.-]+\/(pull|issues|discussions|commit)\/[0-9a-f]+$/.test(url)) return text("That isn't one of the page's links.", { isError: true }); open(url); return text("Opened.");
});

registerAppResource(server, "MCP Wrapped", PAGE, { mimeType: RESOURCE_MIME_TYPE, description: "Your year in MCP" }, async () => ({ contents: [{ uri: PAGE, mimeType: RESOURCE_MIME_TYPE, text: readFileSync(new URL("../assets/app.html", import.meta.url), "utf8"), _meta: { ui: { prefersBorder: false } } }] }));

// What has been read so far is saved on the way out.
const leave = () => { for (const id of [...saving.keys()]) drop(id); stop.abort(new Error("the app closed")); setTimeout(() => process.exit(0), 1500).unref(); };
process.stdin.on("close", leave); process.on("SIGTERM", leave); process.on("SIGINT", leave);
await server.connect(new StdioServerTransport());
