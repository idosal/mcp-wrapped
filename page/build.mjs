// Builds the page twice from one source: a single file for the plugin, and the website's assets.
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { bundle } from "./bundle.mjs";
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const font = readFileSync(at("../node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2"));
const js = async (entry, format = "iife") => (await build({ entryPoints: [at(`src/${entry}`)], bundle: true, minify: true, format, target: "es2022", write: false, charset: "utf8" })).outputFiles[0].text;
const css = (await build({ entryPoints: [at("src/style.css")], bundle: true, minify: true, write: false, external: ["*.woff2"], loader: { ".css": "css" } })).outputFiles[0].text;

const local = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src blob: data:; media-src blob:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#ff5a1f"><title>MCP Wrapped</title>
<style>${css.replace("/mona-sans.woff2", `data:font/woff2;base64,${font.toString("base64")}`)}</style></head>
<body><main id="app"></main><script id="data" type="application/json">/*DATA*/</script><script>"use strict";${(await js("local.js")).replaceAll("</script", "<\\/script")}</script></body></html>`;
mkdirSync(at("../plugin/assets"), { recursive: true }); writeFileSync(at("../plugin/assets/wrapped.html"), local);

// The page as an MCP App, and the server that brings it, with the MCP packages built in so that the plugin needs no install.
const script = (code) => code.replaceAll("</script", "<\\/script");
writeFileSync(at("../plugin/assets/app.html"), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MCP Wrapped</title><style>${css.replace(/@font-face\s*{[^}]*}/, "")}</style></head>
<body><main id="app"></main><script>window.FONT="${font.toString("base64")}"</script><script type="module">${script(await js("mcp.js", "esm"))}</script></body></html>`);
await build({ entryPoints: [at("server/server.js")], outfile: at("../plugin/scripts/server.mjs"), bundle: true, minify: true, platform: "node", format: "esm", target: "node18", define: { VERSION: JSON.stringify(JSON.parse(readFileSync(at("../package.json"), "utf8")).version) }, external: ["./make.mjs"], charset: "utf8", legalComments: "none", banner: { js: "// Built from page/server/server.js by npm run build." } });

// The icon, as the plugin directories want it.
const { Resvg, initWasm } = await import("@resvg/resvg-wasm");
await initWasm(readFileSync(at("../node_modules/@resvg/resvg-wasm/index_bg.wasm")));
writeFileSync(at("../plugin/assets/icon.png"), new Resvg(readFileSync(at("static/icon.svg"), "utf8"), { fitTo: { mode: "width", value: 512 } }).render().asPng());

const pub = at("../site/public/"); mkdirSync(pub, { recursive: true });
writeFileSync(pub + "mona-sans.woff2", font); writeFileSync(pub + "app.css", css);
if (existsSync(at("src/site.js"))) writeFileSync(pub + "app.js", await js("site.js"));
if (existsSync(at("static"))) for (const f of readdirSync(at("static"))) copyFileSync(at("static/") + f, pub + f);
writeFileSync(pub + "mcp-wrapped.mcpb", bundle(new URL("../", import.meta.url)));
// The front page's preview picture never changes, so it is drawn here instead of on the server.
const { siteSvg } = await import("../site/src/og.js");
const fonts = ["black", "medium"].map((f) => new Uint8Array(readFileSync(at(`../site/fonts/wrapped-${f}.ttf`))));
writeFileSync(pub + "og.png", new Resvg(siteSvg(), { font: { fontBuffers: fonts, defaultFontFamily: "Wrapped Medium" } }).render().asPng());
console.log(`plugin page ${(local.length / 1024).toFixed(0)} KB`);
