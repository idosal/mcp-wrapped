import { Resvg, initWasm } from "@resvg/resvg-wasm";
import wasm from "@resvg/resvg-wasm/index_bg.wasm";
import black from "../fonts/wrapped-black.ttf";
import medium from "../fonts/wrapped-medium.ttf";
import { check } from "../../page/src/payload.js";
import { compare } from "../../page/src/pairing.js";
import { archetype, period, plural } from "../../page/src/story.js";
import { mark, totals } from "../../page/src/totals.js";
import { pairSvg, shareSvg } from "./og.js";

const HOUR_SECONDS = 3600, DAY_SECONDS = 86400, YEAR_SECONDS = 365 * DAY_SECONDS, MAX_BODY = 8192;
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; media-src blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const SAFE = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "strict-transport-security": "max-age=31536000" };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { ...SAFE, "cache-control": "no-store", ...headers } });
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const digest = (s) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));

function newId() {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789", b = crypto.getRandomValues(new Uint8Array(12));
  return [...b].map((x) => abc[x & 31]).join("");
}

function html({ page, title, description, image, url, data, status = 200, index = true }) {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="theme-color" content="#ff5a1f"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="preload" href="/mona-sans.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/app.css"></head><body data-page="${page}"><main id="app"><noscript><p>${esc(description)} This page needs JavaScript to draw the rest.</p></noscript></main><script id="data" type="application/json">${JSON.stringify(data ?? null).replace(/</g, "\\u003c")}</script><script src="/app.js" defer></script></body></html>`;
  // Without no-transform, Cloudflare adds its own analytics script to the page, which the content policy then blocks.
  return new Response(body, { status, headers: { ...SAFE, "content-type": "text/html; charset=utf-8", "content-security-policy": CSP, "cache-control": "no-cache, no-transform", ...(index ? {} : { "x-robots-tag": "noindex" }) } });
}

async function readBody(request) {
  const reader = request.body?.getReader(); if (!reader) return null;
  const parts = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > MAX_BODY) { await reader.cancel(); return null; } parts.push(value); }
  try { return JSON.parse(await new Blob(parts).text()); } catch { return null; }
}

async function publish(request, env, url) {
  if (request.headers.get("origin") !== url.origin || !request.headers.get("content-type")?.startsWith("application/json")) return json({ error: "Publish from the preview page." }, 403);
  const { success } = await env.PUBLISH_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "local" });
  if (!success) return json({ error: "That's a lot of pages in one minute. Wait a minute, then try again." }, 429);
  const result = check(await readBody(request));
  if (!result.ok) return json({ error: `The numbers don't add up (${result.field}). Make the page again and retry.` }, 400);
  if (result.share.year > new Date().getUTCFullYear()) return json({ error: "That year hasn't happened yet." }, 400);
  const id = newId(), key = hex(crypto.getRandomValues(new Uint8Array(16)));
  await env.PAGES.put(`w:${id}`, JSON.stringify({ share: result.share, key: hex(await digest(key)) }), { expirationTtl: YEAR_SECONDS, metadata: mark(result.share) });
  return json({ id, key, url: `${url.origin}/w/${id}` }, 201);
}

async function unpublish(request, env, id) {
  const saved = await env.PAGES.get(`w:${id}`, "json"), key = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!saved) return json({ error: "This page is already gone." }, 404);
  const a = new TextEncoder().encode(hex(await digest(key))), b = new TextEncoder().encode(saved.key);
  if (a.length !== b.length || !crypto.subtle.timingSafeEqual(a, b)) return json({ error: "Only the person who published this page can delete it." }, 403);
  await Promise.all([env.PAGES.delete(`w:${id}`), env.PAGES.delete(`og:${id}`)]);
  return json({ deleted: true });
}

/** The numbers of one page, for whoever has its link. */
async function numbers(env, id) { const saved = await env.PAGES.get(`w:${id}`, "json"); return saved ? json({ share: saved.share }) : json({ error: "There is no such page. It may have been deleted." }, 404); }

/** Pages on people's own computers read the totals too. */
const open = (all) => json(all, 200, { "access-control-allow-origin": "*" });

/** What all shared pages of a year have in common. It is counted once an hour, or every five minutes until there are enough pages, from what is kept next to each page, so a deleted page is out by then. */
async function together(env, asked, answer = (all) => all) {
  const year = Number(asked); if (!Number.isInteger(year) || year < 2024 || year > new Date().getUTCFullYear()) return json({ error: "Which year?" }, 400);
  const kept = await env.PAGES.get(`totals:${year}`, "json"); if (kept) return open(answer(kept));
  const marks = []; let cursor; do { const l = await env.PAGES.list({ prefix: "w:", cursor }); marks.push(...l.keys.map((k) => k.metadata)); cursor = l.list_complete ? undefined : l.cursor; } while (cursor);
  const all = totals(marks, year); await env.PAGES.put(`totals:${year}`, JSON.stringify(all), { expirationTtl: all.enough ? HOUR_SECONDS : 300 }); return open(answer(all));
}

let ready;
async function draw(svg) {
  ready ??= initWasm(wasm).catch((e) => { ready = undefined; throw e; }); await ready;
  return new Resvg(svg, { font: { fontBuffers: [new Uint8Array(black), new Uint8Array(medium)], defaultFontFamily: "Wrapped Medium" } }).render().asPng();
}
const PNG = { ...SAFE, "content-type": "image/png", "cache-control": "public, max-age=3600" };
/** The page comes first. After a delete the store can take a minute to notice, and a picture drawn in that minute must not outlive the page. */
async function picture(env, ctx, id) {
  const saved = await env.PAGES.get(`w:${id}`, "json"); if (!saved) return new Response("Not found", { status: 404, headers: SAFE });
  const kept = await env.PAGES.get(`og:${id}`, "stream"); if (kept) return new Response(kept, { headers: PNG });
  const png = await draw(shareSvg(saved.share)); ctx.waitUntil(env.PAGES.put(`og:${id}`, png, { expirationTtl: DAY_SECONDS }));
  return new Response(png, { headers: PNG });
}

/** Both pages, or which of them are gone. Nothing about a comparison is stored but its picture, for a day. */
async function both(env, a, b) { const ids = [a, b], two = await Promise.all(ids.map((id) => env.PAGES.get(`w:${id}`, "json"))), gone = ids.filter((_, i) => !two[i]); return gone.length ? { gone } : { two: two.map((x) => x.share) }; }
async function pairPicture(env, ctx, a, b) {
  const { two } = await both(env, a, b); if (!two) return new Response("Not found", { status: 404, headers: SAFE });
  const kept = await env.PAGES.get(`og:${a}:${b}`, "stream"); if (kept) return new Response(kept, { headers: PNG });
  const png = await draw(pairSvg(compare(...two))); ctx.waitUntil(env.PAGES.put(`og:${a}:${b}`, png, { expirationTtl: DAY_SECONDS }));
  return new Response(png, { headers: PNG });
}

async function route(request, env, ctx) {
  const url = new URL(request.url), path = url.pathname, get = request.method === "GET" || request.method === "HEAD";
  if (url.hostname.startsWith("www.")) { url.hostname = url.hostname.slice(4); return new Response(null, { status: 308, headers: { ...SAFE, location: url.href } }); }
  const site = { title: "MCP Wrapped", description: "Your year in MCP: which servers your agents called, when, and how often. Made on your own computer.", image: `${url.origin}/og.png?2`, url: url.origin + path };
  if (path === "/api/wrapped" && request.method === "POST") return publish(request, env, url);
  let m = /^\/api\/wrapped\/([a-z2-9]{12})$/.exec(path); if (m && request.method === "DELETE") return unpublish(request, env, m[1]);
  if (m && get) return numbers(env, m[1]);
  if (path === "/api/totals" && get) return together(env, url.searchParams.get("year"));
  // Only whether there is something to compare with, for a page that has to decide if it offers it.
  if (path === "/api/compare" && get) return together(env, url.searchParams.get("year"), (all) => ({ year: all.year, offer: all.enough }));
  if (path.startsWith("/api/")) return json({ error: "Not found" }, 404);
  if (!get) return new Response("Method not allowed", { status: 405, headers: { ...SAFE, allow: "GET, HEAD" } });
  if (path === "/") return html({ ...site, page: "home" });
  if (path === "/example") return html({ ...site, page: "example", title: "An example MCP Wrapped" });
  if (path === "/compare") return html({ ...site, page: "compare", title: "Compare your MCP Wrapped", index: false });
  if (path === "/share") return html({ ...site, page: "share", title: "Preview your MCP Wrapped", index: false });
  if ((m = /^\/og\/([a-z2-9]{12})\.png$/.exec(path))) return picture(env, ctx, m[1]);
  if ((m = /^\/og\/([a-z2-9]{12})\/([a-z2-9]{12})\.png$/.exec(path))) return pairPicture(env, ctx, m[1], m[2]);
  let gone; // The pages that a comparison is missing. The browser forgets those, and only those.
  // The page of somebody who hasn't published one is never sent here. Their browser puts it next to this one.
  if ((m = /^\/w\/([a-z2-9]{12})\/with$/.exec(path))) {
    const saved = await env.PAGES.get(`w:${m[1]}`, "json");
    if (saved) return html({ ...site, page: "versus", title: "Compare your MCP Wrapped", image: `${url.origin}/og/${m[1]}.png`, data: { a: { id: m[1], share: saved.share }, b: null }, index: false });
    gone = [m[1]];
  }
  if ((m = /^\/w\/([a-z2-9]{12})\/with\/([a-z2-9]{12})$/.exec(path))) {
    const [, a, b] = m; if (a === b) return new Response(null, { status: 302, headers: { ...SAFE, location: `/w/${a}` } });
    const { two, gone: lost } = await both(env, a, b); gone = lost;
    if (two) { const { say } = compare(...two); return html({ page: "versus", title: `${say.alike}: ${say.names}`, description: `Two people's MCP Wrapped, compared. ${say.servers}.`, image: `${url.origin}/og/${a}/${b}.png`, url: site.url, data: { a: { id: a, share: two[0] }, b: { id: b, share: two[1] } }, index: false }); }
  }
  if ((m = /^\/w\/([a-z2-9]{12})$/.exec(path))) {
    const saved = await env.PAGES.get(`w:${m[1]}`, "json");
    if (saved) { const s = saved.share, t = archetype(s); return html({ page: "shared", title: `${t.name}: ${period(s).titled}`, description: `${plural(s.calls, "call")} to ${plural(s.serverCount, "MCP server")} on ${plural(s.activeDays, "day")}.`, image: `${url.origin}/og/${m[1]}.png`, url: site.url, data: { id: m[1], share: s }, index: false }); }
  }
  return html({ ...site, page: "missing", title: "Not here", data: gone && { gone }, status: 404, index: false });
}

export default {
  async fetch(request, env, ctx) {
    try { return await route(request, env, ctx); }
    catch (e) { console.error(JSON.stringify({ message: "request failed", path: new URL(request.url).pathname.replace(/[a-z2-9]{12}/g, ":id"), error: String(e?.stack ?? e) })); return json({ error: "Something broke on our side. Try again in a moment." }, 500); }
  },
};
