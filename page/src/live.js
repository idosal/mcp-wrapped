// The first slide while the history is still being read. Its year starts as a faint outline, and the calls fly in and write it from left
// to right, as fast as the reading goes. Its words are there from the start, and a loader stands where the details go. When all of it
// is in, the same dots are the finished slide, in the colors they were given meanwhile. A click, a drag and the sound do what they do on a slide. A read that is over right away opens it as always, with the calls in their real order.
import { Dots } from "./dots.js";
import { el, grasp, heavy, made, mount, ring, speaker, wear } from "./app.js";
import { word } from "./layouts.js";
import { COLORS, nextSet, num } from "./story.js";
import { hands } from "./hands.js";
import { Sound } from "./sound.js";
import { swept } from "./toys.js";

const COUNT = 5200, EMPTY = 0.36, SOON = 3000;
/** The year when nobody asked for one. In January that is the last one. */
const thisYear = () => { const d = new Date(); return d.getFullYear() - (d.getMonth() ? 0 : 1); };

/** Writes a layout in its own order, from left to right. A dot that is in stays in, and one that isn't yet is small and marks its place. */
export class Fill {
  constructor(n) { this.n = n; this.in = 0; this.s = new Float32Array(n).fill(EMPTY); this.hot = new Float32Array(n); }
  /** Takes where the dots go. After a change of size the same number of them is in. */
  place(p) { const key = p.key ?? p.x; this.at = p; this.order = Array.from(key.keys()).sort((a, b) => key[a] - key[b]); this.s.fill(EMPTY); for (let k = 0; k < this.in; k++) this.s[this.order[k]] = 1; return { ...p, hot: this.hot, s: this.s }; }
  /** Takes how much is in, from 0 to 1. Returns the dots that are new. */
  set(part) { const to = Math.max(this.in, Math.round(Math.min(1, part) * this.n)), came = this.order.slice(this.in, to); this.in = to; for (const i of came) this.s[i] = this.hot[i] = 1; return came; }
}

/** Asks for the numbers until they are final. ask(seen) answers with the next ones, or with the ones it was told about when there is nothing new. */
export async function follow(ask, tell, wait = (ms) => new Promise((r) => setTimeout(r, ms))) {
  let seen = -1, missed = 0;
  while (missed < 5) {
    let u; try { u = await ask(seen); missed = 0; } catch { missed++; await wait(400 * missed); continue; }
    if (u.k === seen) continue; seen = u.k; tell(u); if (u.done || u.empty || u.stopped) return; // Only a missing answer is worth asking again for, not a page that can't show one.
  }
  tell({ stopped: true });
}

const GB = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(b < 1e10 ? 1 : 0)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
/** What is left, said loosely, since files differ a lot. */
export const left = (read, total, ms) => { if (ms < 4000 || read < total * 0.12) return ""; const s = ((ms / 1000) * (total - read)) / read; return s < 8 ? "Almost there." : s < 90 ? `About ${Math.ceil(s / 10) * 10} seconds to go.` : `About ${Math.round(s / 60)} minutes to go.`; };

/**
 * Shows the reading, then the page. listen(fn) calls fn with each update: { read, total, data }, then { whole, data }, then
 * { done, data }, or { empty, year } or { stopped }. Whoever wants to can start on the page before everything is in, unless the
 * page was asked for at one slide, which at() names. Then it waits for all of it and opens there.
 */
export function live(root, listen, { reload, at = () => null, crowd, host, year = thisYear() } = {}) {
  const began = performance.now(), quiet = matchMedia("(prefers-reduced-motion: reduce)"), fill = new Fill(COUNT); let last = null, open = null, whole = null, final = null, ended = false;
  const title = el("h1", { id: "reading-h" }, `Your ${year} in MCP`), lead = el("p", {}, made({ host })), count = el("p", {}, "Reading your history"), how = el("p", { class: "how", role: "status" }), bar = el("i"), loader = el("div", { class: "loader", "aria-hidden": "true" }, bar);
  const start = el("button", { type: "button", hidden: true, onclick: () => begin(last.data) }, "Start with what's here"), stage = el("div", { class: "stage" }), rest = el("div", {}, count, loader, how, el("div", { class: "row" }, start));
  const node = el("section", { class: "chapter on set", id: "reading", "aria-labelledby": "reading-h" }, el("div", { class: "copy" }, title, lead, rest), stage);
  root.append(node);
  let worn = "cover"; wear(COLORS[worn]);
  const canvas = el("canvas", { class: "dots", "aria-hidden": "true" }), ground = el("canvas", { class: "ground", "aria-hidden": "true" }); root.before(ground, canvas);
  const dots = new Dots(canvas, ground, COUNT), over = new AbortController(); let shown = 0, ticking, pouring, part = 0, now = 0, top = 0, low = 0; dots.word = String(year);
  /** The year, in the room above the text. On a phone it takes two lines, as on the first slide. */
  const measure = () => { const a = node.getBoundingClientRect(), b = stage.getBoundingClientRect(), box = { x: b.left - a.left, y: b.top - a.top, w: Math.max(40, b.width), h: Math.max(40, b.height) }, y = String(year), p = word(COUNT, box, box.h > box.w ? [y.slice(0, 2), y.slice(2)] : [y], heavy); top = Math.min(...p.y); low = Math.max(...p.y); dots.go(fill.place(p), COLORS[worn], {}); };
  /** The dots that are due come in from the side, at the height of what they write, a few in every frame. */
  const pour = () => {
    cancelAnimationFrame(pouring); let last = performance.now();
    const step = (t) => {
      const dt = Math.min(0.05, Math.max(0, t - last) / 1000); last = t; now = quiet.matches ? part : Math.min(part, now + Math.max(part === 1 ? 0.5 : 0.02, (part - now) * 2.2) * dt); let warm = false;
      for (let i = 0; i < COUNT; i++) if (fill.hot[i]) { fill.hot[i] = Math.max(0, fill.hot[i] - dt * 1.4); warm = true; }
      for (const i of fill.set(now)) if (quiet.matches) fill.hot[i] = 0; else { dots.x[i] = dots.w + 20 + Math.random() * 160; dots.y[i] = top + (low - top) * (0.12 + 0.76 * Math.random()); dots.s[i] = 2; dots.h[i] = 1; dots.vx[i] = -200; dots.vy[i] = (Math.random() - 0.5) * 900; }
      dots.wake(); if (warm || now < part) pouring = requestAnimationFrame(step);
    }; pouring = requestAnimationFrame(step);
  };
  /** The number runs up to the new count instead of jumping. */
  const roll = (to, more) => { cancelAnimationFrame(ticking); const from = shown, t0 = performance.now(); const step = (t) => { const q = quiet.matches ? 1 : Math.min(1, (t - t0) / 650); shown = Math.round(from + (to - from) * (1 - (1 - q) ** 3)); count.replaceChildren(el("b", {}, `${num(shown)} ${shown === 1 ? "call" : "calls"}`), more); if (q < 1) ticking = requestAnimationFrame(step); }; step(t0); };
  const begin = (data) => {
    if (!node.isConnected) return; over.abort(); cancelAnimationFrame(pouring); cancelAnimationFrame(ticking); removeEventListener("resize", size); removeEventListener("pointermove", point); mute.remove();
    node.remove(); ground.remove(); scrollTo(0, 0); const same = fill.in > 0;
    // The words of the slide stay as they are, and only the details come in. An outline that nothing was written on yet fades away.
    root.classList.add("written"); setTimeout(() => root.classList.remove("written"), 1500); show(data, same ? dots : undefined, { sound, ...(worn !== "cover" && { worn: { cover: worn } }) }); dots.stop(); if (same || quiet.matches) canvas.remove(); else { root.before(canvas); requestAnimationFrame(() => canvas.classList.add("going")); setTimeout(() => canvas.remove(), 900); } if (at()) open.go(at());
  };
  // A comparison takes the place of the page, and gives it back. What comes in meanwhile waits.
  let away = false, here = null, some = false, kept = null; const keep = () => ({ worn: open.wear(), sound: open.sound, on: open.sound.on }), view = { leave() { away = true; kept = keep(); open.close(); pill.remove(); scrollTo(0, 0); }, back() { away = false; some = false; show((final ?? whole)?.data ?? here, undefined, kept); open.go("card"); } };
  const show = (data, from, had) => { here = data; open = mount({ ...data, reload, ...(crowd && { offered: crowd.offered, versus: (d) => crowd.versus(d, view) }) }, root, from, had); if (had?.on) open.sound.start(); if (final) open.apps(final.data); note(); };
  /** While part of it is still coming, a line at the bottom says so, and then offers the rest. */
  const pill = el("button", { type: "button", class: "small rest", onclick: () => { const at = open.at(), had = keep(); open.close(); pill.remove(); some = false; show((final ?? whole).data, undefined, had); open.go(at); } });
  const note = () => { if (away) return; if (whole && !some) return; if (!some) { some = true; document.body.append(pill); } pill.disabled = !whole; pill.textContent = whole ? `All ${num(whole.data.share.calls)} calls are in. Show them` : `Still reading: ${last.total ? Math.floor((last.read / last.total) * 100) : 0}%`; };
  const sound = new Sound(), mute = speaker(root, sound, over.signal), toy = swept({ dots, sound }), fist = grasp(sound, COUNT), hand = hands(dots, { toy: () => toy, onend: fist.release }, over.signal); dots.onhold = (g) => fist.more(g.n);
  node.addEventListener("click", () => {}); // Safari on a phone only sends clicks to something that listens for them itself.
  addEventListener("click", (e) => { if (e.target.closest?.("button, a, dialog") || hand.used || String(getSelection())) return; dots.splash(e.clientX, e.clientY); worn = nextSet("cover", worn, ["total"]); wear(COLORS[worn]); dots.tint(COLORS[worn], e.clientX, e.clientY); ring(sound, worn); }, { signal: over.signal });
  let was = null; const size = () => { dots.resize(); measure(); }, point = (e) => { if (dots.grip || e.pointerType !== "mouse") return (was = null); const dt = was ? (e.timeStamp - was.t) / 1000 : 1; if (dt < 0.004) return; if (dt < 0.12) toy.brush(was.x, was.y, e.clientX, e.clientY, dt); was = { x: e.clientX, y: e.clientY, t: e.timeStamp }; };
  addEventListener("resize", size); addEventListener("pointermove", point, { passive: true });
  const say = (head, text) => { ended = true; cancelAnimationFrame(ticking); title.textContent = head; lead.textContent = text; rest.hidden = true; };
  listen((u) => {
    if (ended) return;
    if (u.stopped) return open ? (pill.remove(), (ended = true)) : say("It stopped halfway", "What it has read so far is saved. Run it again and it carries on from there.");
    if (u.empty) return say("Nothing to show", `There are no MCP calls from ${u.year} on this computer. Chats on claude.ai and chatgpt.com are not stored here.`);
    if (u.whole || u.done) {
      whole ??= u; if (u.done) { final = u; ended = true; } if (open) { if (u.done && !some && !away) open.apps(u.data); return note(); }
      const s = u.data.share; if (String(s.year) !== dots.word) { year = s.year; dots.word = String(year); title.textContent = `Your ${year} in MCP`; measure(); } if (!fill.in && !at()) return begin(u.data); part = 1; pour(); roll(s.calls, ""); bar.style.scale = "1 1"; how.textContent = "That's all of it."; start.disabled = true;
      // The page takes over once the last ones have landed. In a tab nobody looks at nothing moves, so it doesn't wait for long.
      const go = () => open || begin((final ?? whole).data), late = performance.now() + 3000, land = () => (now === 1 || performance.now() > late ? setTimeout(go, 750) : setTimeout(land, 50)); return void (quiet.matches || (at() && !last) ? setTimeout(go, quiet.matches ? 0 : 250) : land());
    }
    last = u; if (open) return note();
    if (u.total) { bar.style.scale = `${u.read / u.total} 1`; loader.classList.add("known"); how.textContent = `${GB(u.read)} of ${GB(u.total)} read. ${left(u.read, u.total, performance.now() - began)}`; if (performance.now() - began > SOON) { part = 0.97 * (u.read / u.total); pour(); } } if (!u.data?.share.calls) return;
    const s = u.data.share; roll(s.calls, " so far"); start.hidden = s.calls < 20 || Boolean(at());
  });
  measure(); document.fonts.ready.then(() => { document.documentElement.classList.add("ready"); if (node.isConnected) size(); });
}
