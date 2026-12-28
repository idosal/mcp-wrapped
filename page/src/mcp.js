// The page inside a chat, as an MCP App: it asks the plugin's server for the numbers as they come in.
import { App } from "@modelcontextprotocol/ext-apps";
import { el, mount } from "./app.js";
import { live } from "./live.js";
import { crowd } from "./versus.js";

const root = document.getElementById("app"), app = new App({ name: "MCP Wrapped", version: "1.0.4" }, { availableDisplayModes: ["inline", "fullscreen"] }, { autoResize: false });
let year, at = null, begun = false;
const call = (name, args = {}) => app.callServerTool({ name, arguments: { ...(year && { year }), ...args } });

const PART = 384 * 1024, base64 = (blob) => new Promise((done, no) => { const r = new FileReader(); r.onload = () => done(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
/** Whether an app answered that it can't do something. No answer in time isn't that: it may still be asking the person. */
const unable = (e) => typeof e?.code === "number" && e.code !== -32001;

const begin = () => {
  if (begun) return; begun = true; const can = app.getHostCapabilities() ?? {};
  // Each of these answers with what to tell the person. The app the page is in goes first. When it can't do it at all, the plugin's server does, but never when it or the person said no.
  const host = {
    save: async (blob, name) => {
      if (can.downloadFile) try { const r = await app.downloadFile({ contents: [{ type: "resource", resource: { uri: `file:///${name}`, mimeType: blob.type, blob: await base64(blob) } }] }, { timeout: 600_000 }); return r.isError ? "It wasn't saved." : "Saved."; } catch (e) { if (!unable(e)) throw e; }
      const id = `f${Math.random().toString(36).slice(2)}${Date.now()}`; for (let i = 0; ; i += PART) { const last = i + PART >= blob.size, r = await call("save_file", { id, name, part: await base64(blob.slice(i, i + PART)), last }); if (r.isError) throw new Error(r.content?.[0]?.text); if (last) return `Saved in your home folder as ${r.structuredContent.name}.`; }
    },
    link: async (url) => {
      if (can.openLinks) try { return (await app.openLink({ url })).isError ? "This app didn't open the link. Open the page in the browser to use it from there." : ""; } catch (e) { if (!unable(e)) throw e; }
      if ((await call("open_link", { url })).isError) throw new Error("no link"); return "";
    },
    browser: async () => ((await call("wrapped_in_browser")).isError ? "The page isn't finished yet. Try again in a moment." : ""),
    /** Whether the chat is told the numbers in short. */
    told: Boolean(can.updateModelContext),
    /** The apps the page can show again, one at a time. */
    apps: async (saved, got) => {
      for (const i of saved.here) try {
        const packed = []; for (let part = 0, parts = 1; part < parts; part++) { const r = await call("read_app", { app: i, part }); if (r.isError) throw new Error("no app"); parts = r.structuredContent.parts; packed.push(Uint8Array.from(atob(r.structuredContent.gz), (c) => c.charCodeAt(0))); }
        got(JSON.parse(await new Response(new Blob(packed).stream().pipeThrough(new DecompressionStream("gzip"))).text()));
      } catch {}
    },
  };
  const read = async ({ share }, more) => { const r = await call("read_public", { year: share.year, ...more }); if (r.isError || !r.structuredContent) throw new Error("no answer"); return r.structuredContent; };
  const all = crowd(root, { offer: (data) => read(data, { offer: true }).then((r) => r.offer), totals: (data) => read(data).then((r) => r.totals) });
  live(root, async (tell) => {
    let seen = -1, missed = 0;
    while (missed < 5) {
      try {
        const r = await call("read_wrapped", { seen }), u = r.structuredContent; if (r.isError || !u) throw new Error("no numbers"); missed = 0; if (u.k === seen) continue; seen = u.k; tell({ ...u, data: u.data && { ...u.data, host } });
        if (u.done && u.summary && can.updateModelContext) app.updateModelContext({ content: [{ type: "text", text: `The user's MCP Wrapped is finished:\n${u.summary}` }] }).catch(() => {});
        if (u.done || u.empty || u.stopped) return;
      } catch { missed++; await new Promise((r) => setTimeout(r, 400 * missed)); }
    }
    tell({ stopped: true });
  }, { at: () => at, crowd: all, host, year });
};

// Full screen, and back. Only the app the page is in can do it, so the button is there when it says it can.
let mode = "inline"; const other = () => (mode === "fullscreen" ? "inline" : "fullscreen"), can = (m) => Boolean(app.getHostContext()?.availableDisplayModes?.includes(m)), tall = () => app.sendSizeChanged({ height: height() }).catch(() => {});
/** Low enough for all of it to be on a laptop's screen, with the chat around it. On a phone the words go above the dots, which takes more. */
const height = () => Math.min(innerWidth < 560 ? 640 : 560, app.getHostContext()?.containerDimensions?.maxHeight ?? Infinity);
const turn = async () => { if (!can(other())) return; try { be((await app.requestDisplayMode({ mode: other() })).mode); } catch {} };
const full = el("button", { type: "button", class: "small full", hidden: true, onclick: turn }), label = el("span"); full.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path/></svg>'; full.append(label); const arrows = full.querySelector("path"); if (!window.FILM) document.body.append(full);
const be = (to) => { const was = mode; if (to) mode = to; document.documentElement.classList.toggle("fullscreen", mode === "fullscreen"); arrows.setAttribute("d", mode === "fullscreen" ? "M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5" : "M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"); full.title = label.textContent = mode === "fullscreen" ? "Leave full screen" : "Full screen"; full.hidden = !can(other()); if (was === "fullscreen" && mode === "inline") tall(); };
const fit = (c) => { be(c?.displayMode); const i = c?.safeAreaInsets, html = document.documentElement; html.classList.toggle("inset", Boolean(i && (i.top || i.right || i.bottom || i.left))); if (i) for (const k of ["top", "right", "bottom", "left"]) html.style.setProperty(`--in-${k}`, `${i[k] ?? 0}px`); };
// Escape first closes what is open on the page, and only then leaves full screen.
if (!window.FILM) addEventListener("keydown", (e) => { if (e.key === "Escape" && mode === "fullscreen" && !document.querySelector("dialog[open], .screen.open, .request, .opened")) turn(); }, { capture: true });
app.ontoolinput = ({ arguments: a }) => { year = a?.year; begin(); };
// The tool for sharing opens the page at the card.
app.ontoolresult = ({ structuredContent: s }) => { if (s?.at === "card") at = s.at; };
app.onhostcontextchanged = () => fit(app.getHostContext()); app.onteardown = async () => ({});

// A host may not let the page load a font, not even its own, so it is handed over as bytes.
const font = new FontFace("Mona Sans", Uint8Array.from(atob(window.FONT), (c) => c.charCodeAt(0)), { weight: "200 900", stretch: "75% 125%" }); document.fonts.add(font);
if (window.FILM) { await font.load().catch(() => {}); window.FILM(mount); } // This is the copy that a video is made from.
else { await Promise.all([font.load().catch(() => {}), app.connect()]); fit(app.getHostContext()); tall(); setTimeout(begin, 1200); }
