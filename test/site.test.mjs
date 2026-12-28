import test from "node:test";
import { get } from "node:http";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { sample } from "../page/src/sample.js";
import { startSite } from "./server.mjs";
import { SITE } from "../plugin/scripts/make.mjs";

const site = await startSite(), { origin } = site; test.after(() => site.stop());
const post = (body, headers = {}) => fetch(`${origin}/api/wrapped`, { method: "POST", headers: { origin, "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const share = sample(2026);

test("publish, open, preview picture, delete", async () => {
  const r = await post({ ...share, note: "never stored" }); assert.equal(r.status, 201, await r.clone().text());
  const { id, key, url } = await r.json(); assert.match(id, /^[a-z2-9]{12}$/); assert.match(key, /^[0-9a-f]{32}$/); assert.equal(url, `${origin}/w/${id}`);
  const page = await fetch(url), html = await page.text(); assert.equal(page.status, 200); assert.equal(page.headers.get("x-robots-tag"), "noindex"); assert.match(page.headers.get("content-security-policy"), /default-src 'none'/);
  const data = JSON.parse(html.match(/type="application\/json">(.*?)<\/script>/s)[1]); assert.deepEqual(data, { id, share }); assert.ok(!html.includes(key)); assert.match(html, /8,412 calls to 14 MCP servers/); assert.ok(html.includes(`${origin}/og/${id}.png`));
  for (let i = 0; i < 2; i++) { const og = await fetch(`${origin}/og/${id}.png`), b = Buffer.from(await og.arrayBuffer()); assert.equal(og.status, 200); assert.equal(og.headers.get("content-type"), "image/png"); assert.equal(b.toString("latin1", 1, 4), "PNG"); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1200, 630]); }
  const del = (k) => fetch(`${origin}/api/wrapped/${id}`, { method: "DELETE", headers: k ? { authorization: `Bearer ${k}` } : {} });
  assert.equal((await del()).status, 403); assert.equal((await del("0".repeat(32))).status, 403); assert.equal((await fetch(url)).status, 200);
  assert.equal((await del(key)).status, 200); assert.equal((await fetch(url)).status, 404); assert.equal((await fetch(`${origin}/og/${id}.png`)).status, 404); assert.equal((await del(key)).status, 404);
});
test("refuses other sites, other types, bad numbers and big bodies", async () => {
  assert.equal((await post(share, { origin: "https://evil.example" })).status, 403); assert.equal((await post(share, { "content-type": "text/plain" })).status, 403);
  for (const b of [{ ...share, calls: 1 }, "{", "x".repeat(20000)]) { const r = await post(b); assert.equal(r.status, 400); assert.match((await r.json()).error, /don't add up/); }
});
test("limits how fast one address can publish", async () => { const codes = []; for (let i = 0; i < 8; i++) codes.push((await post("{")).status); assert.ok(codes.includes(429), codes.join()); });
test("pages", async () => {
  for (const [p, code] of [["/", 200], ["/example", 200], ["/share", 200], ["/w/aaaaaaaaaaaa", 404], ["/nope", 404], ["/api/nope", 404], ["/og/aaaaaaaaaaaa.png", 404], ["/app.js", 200], ["/app.css", 200], ["/mona-sans.woff2", 200], ["/og.png", 200], ["/icon.svg", 200]]) assert.equal((await fetch(origin + p)).status, code, p);
  assert.equal((await fetch(origin, { method: "PUT" })).status, 405); assert.equal((await fetch(origin, { method: "HEAD" })).status, 200);
});
test("www goes to the main address, with the same path", async () => {
  const { port } = new URL(origin), r = await new Promise((ok, no) => get({ host: "127.0.0.1", port, path: "/w/abcdefghjkmn?a=1", headers: { host: `www.example.test:${port}` } }, (r) => { r.resume(); ok(r); }).on("error", no));
  assert.equal(r.statusCode, 308); assert.equal(new URL(r.headers.location).hostname, "example.test"); assert.ok(r.headers.location.endsWith("/w/abcdefghjkmn?a=1"));
});
test("the package links to the address the site is put on", () => {
  const { env: { live } } = JSON.parse(readFileSync(new URL("../site/wrangler.jsonc", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "")), host = new URL(SITE).host;
  assert.deepEqual(live.routes.map((r) => r.pattern), [host, `www.${host}`]); assert.ok(live.routes.every((r) => r.custom_domain)); assert.equal(live.workers_dev, false);
});
