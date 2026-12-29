// Draws the picture that links to the front page show, from real slides of the example page. Needs Chrome: node page/preview.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { startSite } from "../test/server.mjs";
const at = (p) => fileURLToPath(new URL(p, import.meta.url)), b64 = (x) => Buffer.from(x).toString("base64"), site = await startSite(), browser = await chromium.launch({ channel: "chrome" });
const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
const slides = {}; await phone.goto(`${site.origin}/example`); await phone.waitForTimeout(3500);
for (const id of await phone.evaluate(() => [...document.querySelectorAll(".chapter")].map((x) => x.id))) {
  if (id !== "cover") { await phone.keyboard.press("ArrowDown"); await phone.waitForTimeout(3300); }
  if (["apps", "servers", "clock"].includes(id)) slides[id] = b64(await phone.screenshot()); if (Object.keys(slides).length === 3) break;
}
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>@font-face { font-family: M; src: url(data:font/woff2;base64,${b64(readFileSync(at("../site/public/mona-sans.woff2")))}); font-weight: 200 900; font-stretch: 75% 125%; }
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #ff5a1f; color: #1a0b12; font-family: M; position: relative; }
  h1 { position: absolute; left: 60px; top: 168px; margin: 0; font: 900 88px/.96 M; font-stretch: 125%; letter-spacing: -.035em; white-space: nowrap; } p { position: absolute; left: 64px; bottom: 60px; margin: 0; font: 600 34px/1 M; }
  img { position: absolute; top: 52px; width: 250px; border-radius: 22px; }</style><h1>How was<br>your year?</h1><p>MCP Wrapped</p>${["apps", "servers", "clock"].map((id, i) => `<img src="data:image/png;base64,${slides[id]}" style="left:${594 + i * 266}px">`).join("")}`);
await page.evaluate(() => Promise.all([document.fonts.load("900 88px M"), ...[...document.images].map((x) => x.decode())])); writeFileSync(at("static/og.png"), await page.screenshot());
await browser.close(); await site.stop(); process.exit();
