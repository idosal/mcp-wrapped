// Turns the page into a video. Nothing is recorded: a second copy of the page runs in a frame nobody sees, on a clock
// that only moves when a picture is done. Each picture is put together from its colors, its dots and its words, and goes
// to the browser's own encoder. It takes as long as it takes, no picture is skipped, and nothing leaves the device.
import { mp4 } from "./mp4.js";
import { pitch, step } from "./sound.js";

const W = 1080, H = 1920, FPS = 30, WIDE = 405, HIGH = 720, SCALE = W / WIDE, RATE = 48000;
// It is cut to a beat: two of them in a second, and so many for a chapter. The moves run a little faster than on the page.
const BEAT = 0.5, BEATS = 6, FIRST = 6, LAST = 9, FAST = 1.25;
const CODECS = ["avc1.640028", "avc1.4d0028", "avc1.42e028"];
// The script and the styles of the page this runs in, for the copy.
const me = typeof document === "undefined" ? null : (document.currentScript ?? document.querySelector("script[type=module]"));

const pictures = (codec) => ({ codec, width: W, height: H, framerate: FPS, bitrate: 5e6, latencyMode: "quality", avc: { format: "avc" } }), tones = { codec: "mp4a.40.2", sampleRate: RATE, numberOfChannels: 2, bitrate: 160000 };
const fits = async (Encoder, config) => { try { return (await Encoder.isConfigSupported(config)).supported === true; } catch { return false; } };
/** Some apps seal a page off so tightly that it can't reach a frame of its own. */
const reach = () => { const f = document.createElement("iframe"); f.hidden = true; document.body.append(f); try { return !!f.contentDocument; } catch { return false; } finally { f.remove(); } };
/** The first kind of H.264 this browser can write, or null when a video can't be made here. */
export async function codec() { if (typeof VideoEncoder === "undefined" || !me || !reach()) return null; for (const c of CODECS) if (await fits(VideoEncoder, pictures(c))) return c; return null; }
/** How long a film with so many chapters is, in beats. */
export const beats = (chapters) => FIRST + Math.max(0, chapters - 2) * BEATS + (chapters > 1 ? LAST : 0);
/** The beat each chapter starts on. */
export const cuts = (chapters) => Array.from({ length: chapters }, (_, i) => (i ? FIRST + (i - 1) * BEATS : 0));
/** The tune: the year cut into as many parts as there are beats, and the more calls in a part, the higher its note. A part without any is a rest. */
export function tune(days, parts) {
  const sums = Array(parts).fill(0); days.forEach((n, i) => (sums[Math.min(parts - 1, Math.floor((i * parts) / days.length))] += n)); const most = Math.max(...sums);
  return sums.map((n) => (n ? step(n, most, 10) - 2 : null));
}

/** A window that runs on our clock instead of its own. */
function tame(win, sound) {
  const c = { now: 0, id: 1, raf: new Map(), timers: new Map() }, doc = win.document, late = (fn, ms, again, args) => { c.timers.set(c.id, { fn: () => fn(...args), at: c.now + Math.max(0, +ms || 0), again: again ? Math.max(1, +ms || 0) : 0 }); return c.id++; };
  win.performance.now = () => c.now; win.requestAnimationFrame = (fn) => { c.raf.set(c.id, fn); return c.id++; }; win.cancelAnimationFrame = (id) => c.raf.delete(id);
  win.setTimeout = (fn, ms, ...a) => late(fn, ms, false, a); win.setInterval = (fn, ms, ...a) => late(fn, ms, true, a); win.clearTimeout = win.clearInterval = (id) => c.timers.delete(id);
  const real = win.matchMedia.bind(win); win.matchMedia = (q) => (/reduced-motion/.test(q) ? { matches: false, addEventListener() {} } : /pointer/.test(q) ? { matches: true, addEventListener() {} } : real(q));
  Object.defineProperty(win, "devicePixelRatio", { get: () => SCALE }); Object.defineProperty(doc, "hidden", { get: () => false }); win.AudioContext = sound;
  c.step = (ms) => {
    c.now += ms; for (let n = 0; n < 500; n++) { let next = null; for (const [id, t] of c.timers) if (t.at <= c.now && (!next || t.at < next[1].at)) next = [id, t]; if (!next) break; const [id, t] = next; if (t.again) t.at += t.again; else c.timers.delete(id); t.fn(); }
    const now = [...c.raf.values()]; c.raf.clear(); for (const fn of now) fn(c.now);
    // The browser's own transitions and animations are held, and set to the moment they would be at.
    for (const a of doc.getAnimations()) { if (!c.seen.has(a)) { a.pause(); c.seen.set(a, c.now); } const at = c.now - c.seen.get(a), end = a.effect.getComputedTiming().endTime; if (at >= end) a.finish(); else a.currentTime = at; }
  };
  c.seen = new WeakMap(); return c;
}

const pause = () => new Promise((done) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); done(); }; c.port2.postMessage(0); });
/** Waits until the encoder has done another picture. In a tab that isn't in front a timer alone would take a second each time. */
const room = (encoder) => new Promise((done) => { encoder.addEventListener("dequeue", done, { once: true }); setTimeout(done, 40); });
const base64 = async (blob) => new Promise((done, no) => { const r = new FileReader(); r.onload = () => done(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = no; r.readAsDataURL(blob); });
/** All styles of the page with the font inside, since a picture can't load anything. */
async function styles() {
  let css = ""; for (const s of document.querySelectorAll("style, link[rel=stylesheet]")) css += s.tagName === "STYLE" ? s.textContent : await (await fetch(s.href)).text();
  if (window.FONT) return `@font-face{font-family:"Mona Sans";src:url(data:font/woff2;base64,${window.FONT}) format("woff2");font-weight:200 900;font-stretch:75% 125%}${css}`;
  const own = css.match(/url\(["']?(\/[^"')]+\.woff2)["']?\)/); return own ? css.replace(own[0], `url(data:font/woff2;base64,${await base64(await (await fetch(own[1])).blob())})`) : css;
}

/** Whether anything is drawn on a canvas. */
const tiny = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d", { willReadFrequently: true });
const inked = (canvas) => { tiny.canvas.width = 96; tiny.canvas.height = 96; tiny.drawImage(canvas, 0, 0, 96, 96); return tiny.getImageData(0, 0, 96, 96).data.some((v, i) => i % 4 === 3 && v > 24); };
/** Puts one picture together from what the copy of the page shows right now. */
function painter(win, css, g) {
  const doc = win.document, kept = new Map(), xml = new XMLSerializer(), sheet = `${css}\nsvg{background:none!important}*,*::before,*::after{transition:none!important;animation:none!important}.film-off{visibility:hidden!important}.film-on,.film-on *{visibility:visible!important}.film-on{opacity:1!important;clip-path:none!important}`.replaceAll("]]>", "");
  /** The words of one part of a chapter as a picture, drawn by the browser from the same HTML and styles. It is made again only when the words change. */
  const words = async (chapter, node) => {
    const key = `${chapter.id} ${node.className}`, sign = node.innerHTML + chapter.className.replace("away", "") + (chapter.style.cssText + node.style.color), was = kept.get(key); if (was?.sign === sign) return was;
    const all = chapter.getBoundingClientRect(), b = node.getBoundingClientRect(), path = []; for (let n = node; n !== chapter; n = n.parentNode) path.unshift([...n.parentNode.children].indexOf(n));
    const html = doc.documentElement.cloneNode(false), body = doc.body.cloneNode(false), main = doc.getElementById("app").cloneNode(false), copy = chapter.cloneNode(true); html.append(body); body.append(main); main.append(copy); copy.classList.add("film-off"); let on = copy; for (const i of path) on = on.children[i]; on.classList.add("film-on");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE}" height="${HIGH}"><style><![CDATA[${sheet}]]></style><foreignObject width="${WIDE}" height="${HIGH}">${xml.serializeToString(html)}</foreignObject></svg>`, im = new Image(); im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; await im.decode();
    // More than the part itself, for letters that reach over its edge.
    const pad = 24, x = b.left - all.left - pad, y = b.top - all.top - pad, out = was?.out ?? document.createElement("canvas"); out.width = Math.ceil((b.width + pad * 2) * SCALE); out.height = Math.ceil((b.height + pad * 2) * SCALE); const o = out.getContext("2d");
    // Safari can call a picture ready before the font inside it is, and draws it without its words then. So the first time, it is looked at.
    for (let i = 0; i < 40; i++) { o.clearRect(0, 0, out.width, out.height); o.drawImage(im, -x * SCALE, -y * SCALE, W, H); if (was || !node.textContent.trim() || inked(out)) break; await new Promise((r) => setTimeout(r, 25)); }
    const made = { sign, out, pad }; kept.set(key, made); return made;
  };
  return async () => {
    const show = [...doc.querySelectorAll(".chapter")].map((node) => ({ node, at: node.getBoundingClientRect() })).filter(({ at }) => at.bottom > 0.5 && at.top < HIGH - 0.5), dots = doc.querySelector("canvas.dots"), ground = doc.querySelector("canvas.ground");
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = win.getComputedStyle(doc.documentElement).backgroundColor; g.fillRect(0, 0, W, H); g.drawImage(ground, 0, 0, W, H);
    /** The card opens in a circle, and so does everything on it. */
    const opened = (card) => { const b = card.getBoundingClientRect(), m = card.style.clipPath.match(/circle\(([\d.]+)px at ([-\d.]+)px ([-\d.]+)px/); g.save(); if (m) { g.beginPath(); g.arc((b.left + +m[2]) * SCALE, (b.top + +m[3]) * SCALE, m[1] * SCALE, 0, 7); g.clip(); } return b; };
    const cards = show.flatMap(({ node }) => (node.classList.contains("on") ? [...node.querySelectorAll(".card")] : []));
    for (const card of cards) { const b = opened(card); g.fillStyle = win.getComputedStyle(card.querySelector(".card-ground")).backgroundColor; g.beginPath(); g.roundRect(b.left * SCALE, b.top * SCALE, b.width * SCALE, b.height * SCALE, 6 * SCALE); g.fill(); g.restore(); }
    g.drawImage(dots, 0, 0, W, H);
    const put = async (chapter, node) => { const alpha = +win.getComputedStyle(node).opacity; if (alpha < 0.01 || !node.childNodes.length) return; const p = await words(chapter, node), b = node.getBoundingClientRect(); g.globalAlpha = alpha; g.drawImage(p.out, (b.left - p.pad) * SCALE, (b.top - p.pad) * SCALE); g.globalAlpha = 1; };
    for (const { node } of show) for (const part of node.querySelectorAll(":scope > .numeral, :scope > .copy, :scope > .marks, :scope > .front")) await put(node, part);
    for (const card of cards) { opened(card); for (const part of card.querySelectorAll(".card-top, .card-text")) await put(card.closest(".chapter"), part); g.restore(); }
  };
}
/** Makes the film. data is what the copy of the page shows. onstart gets the canvas the pictures are put together on, and onprogress how far it is, from 0 to 1. */
export async function film(data, { onstart, onprogress, signal } = {}) {
  const kind = await codec(); if (!kind) throw new Error("This browser can't make a video. Open the page in Chrome, Edge or Safari."); const stopped = () => signal?.throwIfAborted();
  const css = await styles(), frame = document.createElement("iframe"); frame.className = "backstage"; frame.setAttribute("aria-hidden", "true"); frame.tabIndex = -1; Object.assign(frame.style, { position: "fixed", left: "0", top: "0", width: `${WIDE}px`, height: `${HIGH}px`, border: "0", opacity: "0", pointerEvents: "none", zIndex: "-1" }); document.body.append(frame);
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H; const g = canvas.getContext("2d", { alpha: false }); let encoder = null, voice = null;
  try {
    const win = frame.contentWindow, doc = frame.contentDocument; if (!doc) throw new Error("A video can't be made here. Open the page in your browser."); let time = 0, off = null;
    // The page's sounds are written down at the moment they come, and turned into sound in one go at the end.
    const sound = function () { return new Proxy(off, { get: (t, k) => { if (k === "currentTime") return time; if (k === "state") return "running"; if (k === "resume") return () => {}; const v = Reflect.get(t, k, t); return typeof v === "function" ? v.bind(t) : v; } }); };
    // Only the doctype is written, since a page that is served from somewhere else can have things put in where its tags are.
    doc.open(); doc.write("<!doctype html><title>MCP Wrapped</title>"); doc.close(); doc.documentElement.className = "film"; doc.documentElement.lang = "en"; doc.body.append(Object.assign(doc.createElement("main"), { id: "app" }));
    const clock = tame(win, sound); if (window.FONT) win.FONT = window.FONT;
    for (const s of document.querySelectorAll("style, link[rel=stylesheet]")) { const copy = doc.createElement(s.localName), there = s.localName === "link" && new Promise((done) => (copy.onload = copy.onerror = done)); if (there) { copy.rel = "stylesheet"; copy.href = s.href; } else copy.textContent = s.textContent; doc.head.append(copy); await there; }
    const mount = await new Promise((ready, no) => { win.FILM = ready; const s = doc.createElement("script"); if (me.type) s.type = me.type; s.onerror = () => no(new Error("The page couldn't be read.")); if (me.src) s.src = me.src; else s.textContent = me.textContent; doc.body.append(s); });
    const page = mount(data, doc.getElementById("app")); for (let i = 0; !doc.documentElement.classList.contains("ready"); i++) { if (i > 400) throw new Error("The page didn't load."); stopped(); await new Promise((r) => setTimeout(r, 25)); }
    const count = page.chapters.length, long = beats(count) * BEAT, frames = Math.round(long * FPS), cut = cuts(count), notes = tune(data.share.days, beats(count) - LAST + 3); off = new OfflineAudioContext(2, Math.ceil((long + 0.1) * RATE), RATE); page.sound.start();
    const video = { kind: "video", scale: FPS * 512, width: W, height: H, samples: [] }, take = (list, track, unit) => (chunk, meta) => { // How the sound is written is known, and browsers describe it in different ways.
      const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); const c = track.kind === "video" && meta?.decoderConfig; if (c?.description) track.config = new Uint8Array(ArrayBuffer.isView(c.description) ? c.description.buffer.slice(c.description.byteOffset, c.description.byteOffset + c.description.byteLength) : c.description); if (c?.colorSpace?.primaries) track.color = c.colorSpace; list.push({ data, dur: unit, at: (track.kind === "video" ? Math.round((chunk.timestamp * track.scale) / 1e6 / unit) : list.length) * unit, key: chunk.type === "key" }); };
    let broke = null; encoder = new VideoEncoder({ output: take(video.samples, video, 512), error: (e) => (broke = e) }); encoder.configure(pictures(kind)); onstart?.(canvas, long); const paint = painter(win, css, g); let next = 1, beat = -1;
    // It opens with the dots flying in. The first picture is the one people see before they press play, so what they make can already be read in it.
    const { dots } = page; for (let i = 0; i < dots.n; i++) { const a = Math.random() * 6.2832, far = 9 + 170 * Math.random() ** 6; dots.x[i] += Math.cos(a) * far; dots.y[i] += Math.sin(a) * far; dots.vx[i] = -Math.sin(a) * far * 4; dots.vy[i] = Math.cos(a) * far * 4; }
    for (let i = 0; i < frames; i++) {
      stopped(); if (broke) throw broke; time = i / FPS;
      // On each beat a note of the year, on each cut a low one, and the page is turned a moment before it so that the new color lands on it.
      const on = Math.floor(time / BEAT + 1e-6); if (on !== beat) { beat = on; const n = notes[on]; if (n != null) page.sound.play(pitch(n), 0.26, on % 2 ? "soft" : "pluck"); if (cut.includes(on)) page.sound.play(pitch([-10, -8, -7, -9][cut.indexOf(on) % 4]), 0.55, "bass"); if (on === beats(count) - 4) for (const k of [-5, 0, 2, 5]) page.sound.play(pitch(k), 0.4, "chime"); }
      if (next < count && time >= cut[next] * BEAT - 0.32) page.leave(page.chapters[next - 1]?.id);
      if (next < count && time >= cut[next] * BEAT - 0.2) { page.turn(1); next++; }
      // Dots that have come to rest are drawn again too, since a browser may clear their canvas once it was shown.
      dots.wake(); clock.step((1000 / FPS) * FAST); await paint();
      const shot = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) }); encoder.encode(shot, { keyFrame: i % (FPS * 2) === 0 }); shot.close();
      while (encoder.encodeQueueSize > 6) await room(encoder); if (i % 3 === 0) { onprogress?.(i / frames); await pause(); }
    }
    await encoder.flush(); if (broke) throw broke; stopped(); const tracks = [video];
    if (typeof AudioEncoder !== "undefined" && (await fits(AudioEncoder, tones))) {
      const heard = await off.startRendering(), sides = [0, 1].map((k) => heard.getChannelData(Math.min(k, heard.numberOfChannels - 1))), most = Math.max(0.01, sides[0].reduce((m, v) => Math.max(m, Math.abs(v)), 0)), loud = 0.8 / most, total = Math.round(long * RATE), track = { kind: "audio", scale: RATE, rate: RATE, channels: 2, config: Uint8Array.of(0x11, 0x90), samples: [] };
      voice = new AudioEncoder({ output: take(track.samples, track, 1024), error: (e) => (broke = e) }); voice.configure(tones);
      for (let at = 0; at < total; at += 4800) { const n = Math.min(4800, total - at), both = new Float32Array(n * 2); sides.forEach((s, k) => { for (let j = 0; j < n; j++) both[k * n + j] = s[at + j] * loud * Math.min(1, (total - at - j) / 9600); }); const part = new AudioData({ format: "f32-planar", sampleRate: RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((at * 1e6) / RATE), data: both }); voice.encode(part); part.close(); }
      await voice.flush(); if (broke) throw broke; if (track.samples.length) tracks.push(track);
    }
    onprogress?.(1); return { blob: mp4(tracks), seconds: long, frames, chapters: count, silent: tracks.length < 2 };
  } finally { for (const e of [encoder, voice]) if (e && e.state !== "closed") e.close(); frame.remove(); }
}
