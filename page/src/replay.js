// A small MCP Apps host. It runs an app's own page in a sealed frame, and gives it the input and the result a call had the first time.
// Every big dot of the chapter is such a call. The app draws each of them once, and its picture goes on the dot.
// An app shorter than LEAST is a line of text, which says little in a window this big.
const WAIT = 12000, LEAST = 100;
// How many apps draw at the same time, how long one gets to draw a call, and how long it stays open when nobody points at it.
const AT_ONCE = 2, SETTLE = 130, SHOW = 2600, REST = 650;
// A picture with less in it than this is an empty chart or a line saying that nothing was found. It is never shown as a preview.
const EMPTY = 5.5;
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), near = (v, to, dt, speed) => to + (v - to) * Math.exp(-dt * speed), soft = (v) => { const q = clamp(v, 0, 1); return q * q * (3 - 2 * q); };

/** Runs inside each frame. It says when the app tried to reach something it can't from here, and makes a picture of the app when asked. */
const inside = () => {
  const tell = (m, more) => parent.postMessage({ mcpWrapped: m, ...more }, "*"), d = document;
  addEventListener("securitypolicyviolation", (e) => { if (/^(connect|frame)-src/.test(e.effectiveDirective)) tell("blocked"); });
  const quiet = (ms) => new Promise((done) => { let t = setTimeout(end, ms); const last = setTimeout(end, 900), o = new MutationObserver(() => { clearTimeout(t); t = setTimeout(end, ms); }); function end() { o.disconnect(); clearTimeout(last); done(); } o.observe(d, { subtree: true, childList: true, characterData: true, attributes: true }); });
  const shoot = async ({ id, wait }) => {
    await quiet(wait); const w = innerWidth, h = innerHeight, copy = d.documentElement.cloneNode(true), both = (q) => [...d.querySelectorAll(q)].map((x, i) => [x, copy.querySelectorAll(q)[i]]);
    // A copy of a page has none of what was drawn, typed or picked in it.
    for (const [x, y] of both("input")) { y.setAttribute("value", x.value); y.toggleAttribute("checked", x.checked); } for (const [x, y] of both("option")) y.toggleAttribute("selected", x.selected);
    for (const [x, y] of both("canvas")) { const m = d.createElement("img"); m.src = x.toDataURL(); m.className = x.className; m.setAttribute("style", `${x.getAttribute("style") ?? ""};width:${x.clientWidth}px;height:${x.clientHeight}px`); y.dataset.gone = ""; y.before(m); }
    for (const x of copy.querySelectorAll("script, style, link, [data-gone]")) x.remove(); let css = ""; for (const s of [...d.styleSheets, ...(d.adoptedStyleSheets ?? [])]) try { for (const r of s.cssRules) css += r.cssText + "\n"; } catch { return { id, rough: true }; }
    const style = d.createElement("style"); style.textContent = css + ":root,html{color-scheme:light}html,body{overflow:hidden!important}*{animation:none!important;transition:none!important}"; (copy.querySelector("head") ?? copy).append(style);
    const image = new Image(); image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" style="color-scheme:light"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(copy)}</foreignObject></svg>`); await image.decode();
    const c = d.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(image, 0, 0, w, h); return new Promise((done) => c.toBlob((blob) => done({ id, blob }), "image/webp", 0.9));
  };
  addEventListener("message", (e) => { if (e.data?.mcpWrapped !== "shoot") return; e.stopImmediatePropagation(); shoot(e.data).catch(() => ({ id: e.data.id })).then((r) => tell("shot", r)); }, true);
};
const TELL = `<script>(${inside})()</script>`;

/** What the server answered when the app's own call is one that was saved, and null when it asks for anything else. */
export const answer = (call, asked) => (asked?.name === call.tool && Object.entries(call.input ?? {}).every(([k, v]) => JSON.stringify(asked.arguments?.[k]) === JSON.stringify(v)) ? call.result : null);

/** How much there is to see in what a call returned: how many different numbers it has, and then how many different words. */
export function rich(result) {
  const nums = new Set(), words = new Set(); let left = 4000; const go = (x) => {
    if (left-- < 0) return; if (typeof x === "number") { if (x) nums.add(x); } else if (typeof x === "string") { if (words.size < 400) for (const w of x.slice(0, 4000).match(/[^\s"',:{}[\]]{4,}/g) ?? []) words.add(w); } else if (x && typeof x === "object") Object.values(x).forEach(go);
  }; go(result?.structuredContent ?? result?.content); return nums.size + Math.min(words.size, 400) / 1000;
}

/** One app that runs. give() hands it a call, shoot() draws that call and resolves to a picture, or to null when it can't be shown here. */
class Stage {
  constructor(app, el, size) {
    this.app = app; this.asks = false; this.tall = Infinity; this.busy = Promise.resolve(); this.size = size; this.waiting = new Map(); this.used = false;
    this.frame = el("iframe", { sandbox: "allow-scripts", referrerpolicy: "no-referrer", title: `${app.label}: ${app.tool}`, tabindex: "-1" });
    this.ready = new Promise((done) => { this.start = done; setTimeout(done, WAIT, false); });
    this.hear = (e) => { if (e.source === this.frame.contentWindow && e.data) this.take(e.data); }; addEventListener("message", this.hear);
    const from = app.from.join(" "), rule = `default-src 'none'; script-src 'unsafe-inline' ${from}; style-src 'unsafe-inline' ${from}; font-src data: ${from}; img-src data: blob: ${from}; connect-src 'none'; form-action 'none'`, meta = `<meta http-equiv="Content-Security-Policy" content="${rule}">${TELL}`;
    this.frame.srcdoc = /<head[^>]*>/i.test(app.html) ? app.html.replace(/<head[^>]*>/i, (h) => h + meta) : meta + app.html;
  }
  say(m) { this.frame.contentWindow?.postMessage({ jsonrpc: "2.0", ...m }, "*"); }
  take(m) {
    if (m.mcpWrapped === "blocked") this.asks = true; if (m.rough) this.rough = true; if (m.mcpWrapped === "shot") { this.waiting.get(m.id)?.(m.blob ?? null); this.waiting.delete(m.id); } if (m.jsonrpc !== "2.0") return;
    if (m.method === "ui/initialize") this.say({ id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? "2026-01-26", hostInfo: { name: "mcp-wrapped", version: "1.0.0" }, hostCapabilities: {}, hostContext: { theme: "light", displayMode: "inline", availableDisplayModes: ["inline"], locale: "en-US", containerDimensions: { width: this.size.w, maxHeight: this.size.h } } } });
    else if (m.method === "ui/notifications/initialized") this.start(true);
    else if (m.method === "ui/notifications/size-changed") { if (m.params?.height > 0) this.tall = m.params.height; } else if (m.method === "ping") this.say({ id: m.id, result: {} });
    else if (m.method && m.id !== undefined) {
      const call = m.method === "tools/call" && [this.call, ...this.app.calls].find((c) => c && answer(c, m.params)); if (call) { this.shows = call; return this.say({ id: m.id, result: call.result }); }
      // Once the person is using the app, a button that needs the server does nothing, and the app stays.
      if (/^(tools|resources)\//.test(m.method) && !this.used) this.asks = true; this.say({ id: m.id, error: { code: -32601, message: "This is a saved copy" } });
    }
  }
  give(call) { this.call = this.shows = call; this.say({ method: "ui/notifications/tool-input", params: { arguments: call.input } }); this.say({ method: "ui/notifications/tool-result", params: call.result }); }
  /** One thing at a time: the next one waits for the last. */
  next(fn) { return (this.busy = this.busy.then(fn, fn)); }
  shoot(call) {
    return this.next(async () => {
      if (!(await this.ready)) return null; const first = !this.call; this.used = false; if (this.call !== call) this.give(call);
      // The first time an app may still be starting, or waiting for what it asked.
      if (first) for (let i = 0; i < 12 && !this.asks && this.tall < LEAST; i++) await new Promise((r) => setTimeout(r, 200)); if (this.asks || this.tall < LEAST) return null;
      const id = Math.random(), blob = await new Promise((done) => { this.waiting.set(id, done); setTimeout(done, 5000, null); this.frame.contentWindow?.postMessage({ mcpWrapped: "shoot", id, wait: first ? SETTLE * 3 : SETTLE }, "*"); });
      return blob && !this.asks ? { blob, h: Math.min(this.size.h, this.tall), shows: this.shows } : null;
    });
  }
  end() { removeEventListener("message", this.hear); this.start(false); for (const f of this.waiting.values()) f(null); this.frame.remove(); }
}

/**
 * Where a dot goes when an app opens at c, a wide and b high to each side, in a window of w by h. It moves out of the way, toward
 * the edge, and gets smaller the less room there is. Without an app it stays, at its own size.
 */
export function aside(x, y, c, a, b, w, h) {
  const dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy); if (d < 0.01 || !(a > 0)) return [x, y, 1]; const ux = dx / d, uy = dy / d, to = (v, u, end) => (u > 1e-6 ? (end - v) / u : u < -1e-6 ? -v / u : Infinity);
  const edge = Math.min(to(c.x, ux, w), to(c.y, uy, h)), out = Math.min(edge, a / Math.abs(ux), b / Math.abs(uy)), k = edge > 0 ? 1 - out / edge : 0; return [c.x + ux * (out + d * k), c.y + uy * (out + d * k), k];
}

/**
 * Which call each of n big dots is. groups: the tools that opened an app, with how many calls each. The calls that are saved come
 * first, and no dot repeats another. A tool with a name of three words or more is the same one on a server with another name.
 */
export function deal(n, groups, share, apps) {
  const saved = new Map(), others = new Map(), into = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); }, many = share(n, groups.map((g) => g.n)), long = (t) => t.split(/[^a-z0-9]+/i).filter(Boolean).length > 2;
  for (const app of apps) for (const call of app.calls) into(saved, call.key, { app, call });
  groups.forEach((g, i) => { if (long(g.tool)) for (const x of (saved.get(g.key) ?? []).slice(many[i])) into(others, g.tool, x); });
  return groups.flatMap((g, i) => { const mine = saved.get(g.key) ?? [], more = others.get(g.tool) ?? []; return Array.from({ length: many[i] }, (_, j) => { const x = mine[j] ?? more.shift(), app = x?.app ?? mine[0]?.app ?? null; return { of: g, app, call: x?.call ?? null }; }); });
}

/** The window the dots make, where each big dot is a call that opened an app. */
export function screen(groups, el, date, { reload, hosted, colors, share, font, heard = () => {} }) {
  const still = matchMedia("(prefers-reduced-motion: reduce)"), touch = matchMedia("(pointer: coarse)").matches, field = el("canvas", { class: "field", "aria-hidden": "true" }), frames = el("div", { class: "frames" }), glass = el("div", { class: "glass" }, frames, field), title = el("span", { class: "plate title", role: "status" }), caption = el("p", { class: "caption", role: "status" });
  const size = { w: 760, h: 500, k: 1 }, stages = new Map(), dead = new Set(), at = { x: 0, y: 0, a: 0, b: 0, on: 0 }, clear = new Map();
  let apps = [], dots = [], state = "shut", order = new Map(), place = null, engine = null, seen = null, holes = [], home = [], focus = -1, over = null, live = null, asked = null, calm = 0, tour = { time: 0, up: false, seen: new Map() }, drawing = 0, turn = 0, tapped = 0, list = [], away = new Set(), more = null, coming = false;
  const small = (label, text, go) => el("button", { type: "button", class: "small", "aria-label": label, onclick: go }, text), back = small("Previous app", "←", () => step(-1)), next = small("Next app", "→", () => step(1)), shut = small("Close the app", "Close", () => close()), begin = el("button", { type: "button", class: "small begin", onclick: () => open(dots[focus]?.pic ? focus : dots.reduce((a, d, i) => (d.pic && !(dots[a]?.life >= d.life) ? i : a), -1)) }, "Try one");
  const node = el("div", { class: "screen" }, glass, el("div", { class: "band" }, title, back, next, shut, begin), caption), seenNow = () => node.isConnected && node.closest(".chapter")?.classList.contains("on") && !document.hidden;
  const host = (app) => app.from.map((x) => new URL(x).host).join(" and "), waits = (d) => d.app && d.app.from.length > 0 && !stages.has(d.app) && !dead.has(d.app);
  /** Whether a dot's app can't run in the chat the page is in, but does in the browser. */
  const outside = (d) => !d.app && away.has(d.of.key);
  /** Why a dot has no picture. */
  const why = (d) => (outside(d) ? "Click to open the page in the browser" : !d.app ? (coming ? "Getting it…" : "Its page isn't on this computer") : dead.has(d.app) ? "It needs its own server to draw" : !d.call ? "What it showed isn't saved" : d.dull ? "It came back almost empty that time" : waits(d) ? `Click to load it from ${host(d.app)}` : stages.get(d.app)?.rough ? "Click to open it" : "Drawing it…");

  /** Puts the words and buttons in line with the state. */
  const paint = () => {
    const d = dots[focus], on = at.on > 0.3 || state !== "shut", any = dots.some((x) => x.pic && !x.dull); node.classList.toggle("open", state !== "shut"); node.classList.toggle("live", Boolean(live)); 
    for (const s of stages.values()) { s.frame.classList.toggle("now", s === live); s.frame.inert = s !== live; s.frame.tabIndex = s === live ? 0 : -1; }
    begin.hidden = state !== "shut" || !any; shut.hidden = state === "shut"; for (const x of [back, next]) x.hidden = state === "shut" || dots.filter((x) => x.pic && !x.dull).length < 2;
    title.hidden = !d || !on; const day = d?.shows?.d ?? d?.call?.d; if (d && title.dataset.of !== d.of.key + day) { title.dataset.of = d.of.key + day; title.replaceChildren(el("b", {}, d.of.label), ` ${d.of.tool}`); }
    const text = state !== "shut" && d ? `What it showed on ${date(day)}. A button that needs the server does nothing here.` : any || drawing || apps.some((a) => !dead.has(a)) ? `${touch ? "Tap a dot to see its app. Tap it again" : "Point at a dot to see its app. Click it"} to use it. This is your own data${hosted ? "" : ", and it stays on this computer"}.` : `${touch ? "Tap" : "Point at"} a dot to see which app that call opened.`; if (caption.textContent !== text) caption.textContent = text;
  };
  const wake = () => { if (still.matches) { settle(); draw(); } else engine?.wake(); };

  /** Draws the calls that have a dot, app by app. A dot somebody is looking at goes first. */
  const film = () => {
    if (!place || !seenNow()) return;
    for (const app of apps) {
      if (drawing >= AT_ONCE || state !== "shut") return; if (dead.has(app) || app.drawing || (app.from.length && !stages.has(app)) || stages.get(app)?.rough || !dots.some((d) => d.app === app && d.call && !d.pic)) continue;
      app.drawing = true; drawing++; reel(app).finally(() => { app.drawing = false; drawing--; paint(); film(); });
    }
  };
  const reel = async (app) => {
    const s = begun(app);
    for (;;) {
      if (!seenNow() || state !== "shut" || turn !== s.turn) return; const want = dots.filter((d) => d.app === app && d.call && !d.pic), d = want.includes(dots[focus]) ? dots[focus] : want.reduce((a, x) => (a && order.get(a.call) <= order.get(x.call) ? a : x), null); if (!d) return;
      const p = await s.shoot(d.call); if (s.rough) return; if (!p) { if (s.asks || !stages.has(app) || !dots.some((x) => x.app === app && x.pic)) { bury(app); return; } d.call = null; continue; }
      await develop(d, p); wake(); paint();
    }
  };
  const begun = (app) => { let s = stages.get(app); if (!s) { s = new Stage(app, el, size); stages.set(app, s); fit(s.frame); frames.append(s.frame); paint(); } s.turn = turn; return s; };
  const bury = (app) => { dead.add(app); stages.get(app)?.end(); if (live && live === stages.get(app)) live = null; stages.delete(app); for (const d of dots) if (d.app === app) d.pic = null; paint(); };
  /** The part of a picture with the most color in it, as a square. The rest of an app is mostly empty at the size of a dot. */
  const liveliest = (image, h) => {
    const K = 10, w = Math.floor(size.w / K), t = Math.max(1, Math.floor(h / K)), q = Math.min(w, t, 17), c = new OffscreenCanvas(w, t), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(image, 0, 0, w * K, t * K, 0, 0, w, t); const { data } = g.getImageData(0, 0, w, t), sum = new Float32Array((w + 1) * (t + 1)); let best = -1, bx = 0, by = 0;
    for (let j = 0; j < t; j++) for (let i = 0; i < w; i++) { const p = (j * w + i) * 4, hi = Math.max(data[p], data[p + 1], data[p + 2]), lo = Math.min(data[p], data[p + 1], data[p + 2]), v = hi - lo + (255 - hi) * 0.25; sum[(j + 1) * (w + 1) + i + 1] = v + sum[j * (w + 1) + i + 1] + sum[(j + 1) * (w + 1) + i] - sum[j * (w + 1) + i]; }
    for (let j = 0; j + q <= t; j++) for (let i = 0; i + q <= w; i++) { const v = sum[(j + q) * (w + 1) + i + q] - sum[j * (w + 1) + i + q] - sum[(j + q) * (w + 1) + i] + sum[j * (w + 1) + i]; if (v > best) { best = v; bx = i; by = j; } }
    return [bx * K, by * K, q * K, best / (q * q)];
  };
  /** The small round picture on the dot. The big one is only kept packed, since a hundred of them would fill the memory. */
  const develop = async (d, { blob, h, shows }) => {
    const image = await createImageBitmap(blob), N = 96, c = document.createElement("canvas"), g = c.getContext("2d"), [x, y, side, life] = liveliest(image, h); c.width = c.height = N; g.beginPath(); g.arc(N / 2, N / 2, N / 2 - 8, 0, TAU); g.clip(); g.fillStyle = "#fff"; g.fillRect(0, 0, N, N); g.imageSmoothingQuality = "high"; g.filter = "contrast(1.4) saturate(1.7)"; g.drawImage(image, x, y, side, side, 0, 0, N, N);
    image.close(); Object.assign(d, { life, dull: life < EMPTY, shown: 0, pic: { blob, h, small: c }, shows, grown: still.matches ? 1 : 0 });
  };
  /** The big picture of a dot, unpacked. Until it is, the small one stands in. */
  const sharp = (d) => { const had = clear.get(d); if (had) { clear.delete(d); clear.set(d, had); return had.image; } const x = {}; clear.set(d, x); createImageBitmap(d.pic.blob).then((i) => { x.image = i; wake(); }, () => {}); if (clear.size > 14) { const [k, v] = clear.entries().next().value; v.image?.close(); clear.delete(k); } return null; };

  /** How big the app under the pointer gets, to each side. */
  const extent = (d) => { const q = place.inner; if (state !== "shut") return [q.w / 2, q.h / 2]; if (!d.pic || d.dull) return [Math.min(q.w * 0.46, 170), Math.min(q.h * 0.4, 64)]; const w = Math.min(q.w * 0.68, 620); return [w / 2, ((w / 2) * d.pic.h) / size.w]; };
  const nearest = (x, y) => { let best = 1e9, k = -1; for (let i = 0; i < home.length; i++) { const d = (home[i][0] - x) ** 2 + (home[i][1] - y) ** 2; if (d < best) { best = d; k = i; } } return best < (place.cell.q * 1.2) ** 2 ? k : -1; };
  const look = (i) => { if (i < 0 || i === focus) return; focus = i; if (at.on < 0.05) [at.x, at.y] = home[i]; const d = dots[i]; if (d?.app && d.call && !d.pic) film(); paint(); };
  /** One moment of the window. Answers whether anything in it still moves. */
  const move = (dt, T) => {
    const q = place.inner, d = dots[focus], quick = still.matches ? 1e3 : 1, grip = calm > 0; if (state === "shut" && !grip) roam(dt); const up = d && !grip && (state !== "shut" || over || tour.up), [a, b] = d ? extent(d) : [0, 0], gap = 5;
    at.on = near(at.on, up ? 1 : 0, dt, 11 * quick); if (at.on < 0.004 && !up) at.on = 0; at.a = near(at.a, a, dt, 13 * quick); at.b = near(at.b, b, dt, 13 * quick); if (!at.on) { at.a = a; at.b = b; }
    const p = state !== "shut" ? { x: q.w / 2, y: q.h / 2 } : over ?? (d ? { x: home[focus][0], y: home[focus][1] } : at), m = state === "shut" ? 4 : 0, to = [clamp(p.x, a + m, Math.max(a + m, q.w - a - m)), clamp(p.y, b + m, Math.max(b + m, q.h - b - m))]; if (d) { const [hx, hy] = home[focus], e = soft(at.on * 1.4); at.x = near(at.x, hx + (to[0] - hx) * e, dt, 16 * quick); at.y = near(at.y, hy + (to[1] - hy) * e, dt, 16 * quick); }
    const w = at.a * at.on, h = at.b * at.on; let busy = up ? at.on < 0.997 : at.on > 0; if (Math.abs(at.a - a) + Math.abs(at.b - b) > 0.4 || (d && up && Math.hypot(at.x - to[0], at.y - to[1]) > 0.4)) busy = true;
    for (let i = 0; i < holes.length; i++) {
      const j = holes[i], n = T.nth[j] - 1, x = dots[n], [hx, hy] = home[n], [px, py, k] = n === focus && at.on > 0 ? [at.x, at.y, 1] : aside(hx, hy, at, w && w + gap, h && h + gap, q.w, q.h); T.x[j] = q.x + px; T.y[j] = q.y + py;
      const face = x.pic && !x.dull; if (face && x.grown < 1) { x.grown = Math.min(1, x.grown + dt * 3.2); busy = true; } x.k = Math.max(0.1, k); T.s[j] = place.size * x.k * (face ? clamp(1 - x.grown * 1.6, 0.001, 1) : 1);
    }
    if (state === "open" && at.on > 0.99 && Math.abs(at.a - a) < 1 && d && asked !== d && !still.matches) use(d); return busy || calm > 0 || (tour.up !== null && state === "shut" && !over && dots.some((x) => x.pic && !x.dull));
  };
  /** With no pointer in the window, one dot after another opens by itself. */
  const roam = (dt) => {
    if (over || still.matches) { tour.up = false; tour.time = 0; return; } if (tapped > 0) { tapped -= dt; if (tapped > 0) return; tour.up = false; tour.time = 0; } tour.time += dt * 1000; if (tour.time < (tour.up ? SHOW : REST)) return; tour.time = 0; if (tour.up) { tour.up = false; return; }
    const by = new Map(); dots.forEach((d, i) => { if (d.pic && !d.dull && i !== focus) by.set(d.app, [...(by.get(d.app) ?? []), i]); }); if (!by.size) return;
    // The app with the most to see goes first, then the others in turn, each with its best call that hasn't been up yet.
    const next = (l) => l.reduce((a, b) => (dots[a].shown - dots[b].shown || dots[b].life - dots[a].life) <= 0 ? a : b), l = [...by].map(([app, some]) => [app, next(some)]).sort((a, b) => dots[b[1]].life - dots[a[1]].life), least = Math.min(...l.map(([app]) => tour.seen.get(app) ?? 0)), [app, i] = l.find(([app]) => (tour.seen.get(app) ?? 0) === least); tour.seen.set(app, least + 1); dots[i].shown++; look(i); tour.up = true; paint();
  };
  /** With reduced motion everything is where it ends up right away. */
  const settle = () => { if (engine && seen) { move(1, seen); for (const j of holes) { engine.x[j] = seen.x[j]; engine.y[j] = seen.y[j]; engine.s[j] = seen.s[j]; } engine.wake(); if (state === "open" && asked !== dots[focus] && dots[focus]) use(dots[focus]); } };

  /** The pictures on the dots, and the open one on top. */
  const draw = () => {
    if (!place || !engine) return; const q = place.inner, dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(q.w * dpr), H = Math.round(q.h * dpr), g = field.getContext("2d"), base = engine.r * (engine.t.big ?? 1) * place.size; if (field.width !== W || field.height !== H) { field.width = W; field.height = H; } g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, q.w, q.h); g.imageSmoothingQuality = "medium";
    for (const j of holes) { const n = seen.nth[j] - 1, d = dots[n]; if (!d.pic || d.dull || (n === focus && at.on > 0.02)) continue; const e = Math.max(0, d.grown), r = base * 1.06 * d.k * (e < 1 ? 1 + 2.2 * (e - 1) ** 3 + 1.2 * (e - 1) ** 2 : 1); if (r > 0.4) g.drawImage(d.pic.small, engine.x[j] - q.x - r, engine.y[j] - q.y - r, r * 2, r * 2); }
    const d = dots[focus]; if (!d || at.on <= 0.02) return; const e = at.on, a = Math.max(base, at.a * e), b = Math.max(base, at.b * e), full = state !== "shut" ? soft((at.a * 2) / q.w * 4 - 3) : 0, round = Math.min(a, b, base + (12 - base) * soft(e * 1.3)) * (1 - full), x = at.x - a, y = at.y - b, box = (m) => { g.beginPath(); g.roundRect(x - m, y - m, (a + m) * 2, (b + m) * 2, round + m); };
    g.fillStyle = colors.ground; if (full < 1) { box(3); g.fill(); } g.save(); box(0); g.clip();
    if (d.pic && (!d.dull || state !== "shut")) { const image = sharp(d), cut = Math.min(d.pic.h, size.h); g.fillStyle = "#fff"; g.fillRect(x, y, a * 2, b * 2); if (image) { const s = (a * 2) / size.w; g.imageSmoothingQuality = "high"; g.drawImage(image, 0, 0, size.w, size.h, x, y, a * 2, size.h * s); } else { const r = Math.max(a, b); g.globalAlpha = 0.5; g.drawImage(d.pic.small, at.x - r, at.y - r, r * 2, r * 2); g.globalAlpha = 1; } }
    else {
      g.fillStyle = colors.hot; g.fillRect(x, y, a * 2, b * 2); g.globalAlpha = soft((e - 0.45) * 2.4); g.fillStyle = "#1a0b12"; g.textBaseline = "alphabetic"; g.textAlign = "center"; const line = (t, weight, px, dy) => { g.font = `${weight} ${px}px ${font}`; const w = g.measureText(t).width, k = Math.min(1, (at.a * 2 - 28) / w); g.font = `${weight} ${px * k}px ${font}`; g.fillText(t, at.x, at.y + dy); };
      line(d.of.label, 900, 24, -18); line(d.of.tool, 500, 14, 5); line(why(d), 700, 14, 36);
    }
    g.restore();
  };

  /** Runs the call of a dot in the window, to be used. */
  const use = async (d) => { asked = d; const s = stages.get(d.app), mine = ++turn; if (!s || !d.call) return; live = null; await s.next(async () => { if (mine !== turn || dead.has(d.app)) return; s.give(d.call); await new Promise((r) => setTimeout(r, 260)); }); if (mine !== turn || state !== "open" || dots[focus] !== d) return; s.used = true; live = s; paint(); };
  const open = async (i) => {
    const d = dots[i]; if (!d) return; if (outside(d)) return reload?.(); if (d.pic || (d.call && stages.get(d.app)?.rough)) { look(i); live = asked = null; state = "open"; paint(); return wake(); } if (!waits(d) || !d.call) return; if (reload) return reload();
    look(i); drawing++; const s = begun(d.app); paint(); wake(); const p = await s.shoot(d.call); drawing--; if (!p && !s.rough) bury(d.app); else { if (p) await develop(d, p); film(); if (focus === i && (over || tapped > 0)) open(i); } paint(); wake();
  };
  const close = () => { if (state === "shut") return; state = "shut"; live = asked = null; turn++; for (const s of stages.values()) s.turn = turn; tour = { time: 0, up: false, seen: tour.seen }; paint(); film(); wake(); };
  /** The next call with a picture, in the order of the dots. */
  const step = (by) => { const l = dots.flatMap((d, i) => (d.pic && !d.dull ? [i] : [])); if (l.length < 2) return; live = null; const k = l[(l.indexOf(focus) + by + l.length) % l.length]; focus = k; at.x = place.inner.w / 2; at.y = place.inner.h / 2; paint(); wake(); };
  const fit = (f) => { f.style.width = `${size.w}px`; f.style.height = `${size.h}px`; f.style.transform = `scale(${size.k})`; };
  const spot = (e) => { const r = glass.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * place.inner.w, y: ((e.clientY - r.top) / r.height) * place.inner.h }; };
  glass.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || !place || state !== "shut" || calm > 0 || engine?.grip) return; over = spot(e); const was = focus; look(nearest(over.x, over.y)); if (focus !== was && over) heard(1 - over.y / place.inner.h); wake(); });
  glass.addEventListener("pointerleave", () => { if (!over) return; over = null; tour.time = -900; wake(); });
  glass.addEventListener("click", (e) => { if (state !== "shut" || calm > 0 || !place) return; e.stopPropagation(); const p = spot(e), inside = at.on > 0.5 && Math.abs(p.x - at.x) < at.a && Math.abs(p.y - at.y) < at.b; if (over) return open(focus); if (inside) return open(focus); const i = nearest(p.x, p.y); if (i < 0) return; look(i); heard(1 - p.y / place.inner.h); tour.up = true; tapped = 7; wake(); });
  /** Apps that can be drawn. They can come after the page, when the history was still being read. */
  const add = (all) => {
    list = all; const much = new Map(list.flatMap((app) => app.calls.map((c) => [c, rich(c.result)]))), best = (a, b) => much.get(b) - much.get(a), known = new Map(apps.map((a) => [a.of, a])); apps = list.map((app) => known.get(app) ?? { ...app, of: app, calls: [...app.calls].sort(best) }).sort((a, b) => much.get(b.calls[0]) - much.get(a.calls[0])); order = new Map([...much.keys()].sort(best).map((c, i) => [c, i]));
    if (!dots.length) return; const had = new Map(dots.filter((d) => d.call && d.pic).map((d) => [d.call, d])), at = dots[focus]; dots = deal(dots.length, groups, share, apps);
    // One more app can move the others to other dots. They keep their pictures, and the open one stays open.
    for (const d of dots) { const o = had.get(d.call); if (o) for (const k of ["pic", "life", "dull", "shown", "shows", "grown"]) d[k] = o[k]; else d.grown = still.matches ? 1 : 0; }
    if (at?.call) { const i = dots.findIndex((d) => d.call === at.call); if (i >= 0) { focus = i; if (asked === at) asked = dots[i]; } else if (state !== "shut") close(); } if (place && seen) { paint(); film(); }
  };
  /** In a chat the apps are only asked for once somebody gets here. */
  const gather = () => { if (!more || !place) return; const get = more; more = null; coming = true; paint(); get((app) => node.isConnected && add([...list, app])).finally(() => { coming = false; paint(); wake(); }); };
  document.addEventListener("visibilitychange", film); paint();
  return {
    node, close, /** A finger that runs over the dots shows the apps under it. */ trace(x, y) { if (state !== "shut" || !place) return; const was = focus, i = dots.reduce((best, d, j) => { const far = d.pic && !d.dull ? Math.hypot(home[j][0] - x, home[j][1] - y) : 1e9; return far < best[1] ? [j, far] : best; }, [-1, 70])[0]; if (i < 0) return; look(i); tour.up = true; tapped = 7; if (i !== was) heard(1 - y / place.inner.h); wake(); }, end() { document.removeEventListener("visibilitychange", film); turn++; apps = []; for (const s of stages.values()) s.end(); stages.clear(); }, get busy() { return state !== "shut"; }, get dots() { return dots; },
    add, /** The apps that a chat can hand over later, and those that only the browser can show. */ expect(saved, get) { away = new Set(saved.away); if (saved.here.length) more = (got) => get(saved, got); gather(); paint(); },
    /** Called when the chapter comes into view, with where its window is and which dots are the big ones. */
    place(p) {
      const q = p.inner, was = size.w / size.h; if (state !== "shut") close(); place = p; engine = seen = null; over = null; calm = 0; at.on = 0; focus = -1; tour = { time: -700, up: false, seen: new Map() }; turn++; const n = p.nth.reduce((a, v) => Math.max(a, v), 0);
      size.w = Math.round(Math.max(q.w, q.w < 500 ? 600 : 760)); size.k = q.w / size.w; size.h = Math.round(q.h / size.k); if (Math.abs(size.w / size.h - was) > 0.01) for (const d of dots) d.pic = null; for (const s of stages.values()) fit(s.frame); if (dots.length !== n) dots = deal(n, groups, share, apps); for (const d of dots) d.grown = still.matches ? 1 : -Math.random() * 1.4;
      home = []; holes = []; for (let j = 0; j < p.nth.length; j++) if (p.nth[j]) home[p.nth[j] - 1] = [p.x[j] - q.x, p.y[j] - q.y]; clear.clear(); field.getContext("2d").clearRect(0, 0, field.width, field.height);
      for (const [k, v] of Object.entries({ "--x": p.x0, "--y": p.y0, "--w": p.w, "--h": p.h, "--ix": q.x - p.x0, "--iy": q.y - p.y0, "--iw": q.w, "--ih": q.h })) node.style.setProperty(k, `${v.toFixed(1)}px`); paint(); gather();
    },
    /** One frame of the dots. D is only there once they have arrived. */
    tick(dt, T, D) {
      if (!D || !place) return false; if (T !== seen) { engine = D; seen = T; holes = []; for (let i = 0; i < D.n; i++) if (T.nth[i]) holes.push(i); paint(); film(); }
      // While the dots are in somebody's hand, or on their way back, they are only dots.
      if (D.grip) { calm = 1.4; if (state !== "shut") close(); } else calm = Math.max(0, calm - dt); const busy = move(dt, T); draw(); if (state === "shut" && title.hidden === at.on > 0.3) paint(); return busy;
    },
    /** With reduced motion there are no frames, so the pictures come as soon as the dots are there. */
    still(D, T) { if (!still.matches) return; engine = D; seen = T; holes = []; for (let i = 0; i < D.n; i++) if (T.nth[i]) holes.push(i); wake(); setTimeout(film, 700); },
  };
}
