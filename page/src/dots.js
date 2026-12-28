// The dot engine. A move carries every dot from the last chapter to its place in the next one, and the next
// chapter's color spreads underneath. At rest each dot is held by a spring, so it can be pushed, gathered into a ball
// or thrown, and comes back.
import { take } from "./moves.js";

const SETS = 6, OFF = 5; // Colors: what was there before, up to four spreading on top of it, and dots outside the card.
const VS = `attribute vec4 p; attribute float l; uniform vec2 size; uniform float r, off, dpr, big; uniform vec3 ink[${SETS}], hot[${SETS}]; varying vec3 c; varying float R;
void main(){ int i=int(l+0.5); c=mix(ink[i],hot[i],clamp(p.z,0.0,1.0)); R=r*p.w*mix(1.0,big,clamp(p.z,0.0,1.0))*dpr; vec2 q=vec2(p.x,p.y+off)/size*2.0-1.0; gl_Position=vec4(q.x,-q.y,0.0,1.0); gl_PointSize=max(1.0,R*2.0+1.0); }`;
const FS = `precision highp float; varying vec3 c; varying float R;
void main(){ float d=length(gl_PointCoord-0.5)*max(1.0,R*2.0+1.0); float a=mix(min(1.0,R*1.25),1.0-smoothstep(R-0.5,R+0.5,d),smoothstep(0.6,1.4,R));
 if(a<=0.01) discard; gl_FragColor=vec4(c*a,a); }`;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), soft = (q) => q * q * (3 - 2 * q);

export class Dots {
  /** from: other dots to start out as. When there are more of these, several start in the same place. */
  constructor(canvas, ground, n, from) {
    this.canvas = canvas; this.back = ground.getContext("2d"); this.n = n;
    for (const k of ["x", "y", "h", "s", "vx", "vy", "k", "px", "py"]) this[k] = new Float32Array(n);
    this.set = new Uint8Array(n); this.out = new Float32Array(n * 5); this.s.fill(1);
    for (let i = 0; i < n; i++) this.k[i] = 26 + 60 * Math.random();
    this.still = matchMedia("(prefers-reduced-motion: reduce)");
    this.loose = new Uint8Array(n); this.grip = null;
    this.pointer = null; this.lit = this.litTo = -1; this.offset = 0; this.r = 1; this.layers = []; this.when = [];
    this.gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!this.gl || !this.#setup()) {
      // A canvas keeps its first context, so drawing without the GPU needs a fresh one.
      const plain = canvas.cloneNode(); canvas.replaceWith(plain); this.canvas = canvas = plain; this.gl = null; this.ctx = plain.getContext("2d");
    }
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => { this.#setup(); this.wake(); });
    document.addEventListener("visibilitychange", () => { this.last = 0; this.wake(); }, { signal: (this.over = new AbortController()).signal });
    this.resize();
    for (let i = 0; i < n; i++) { this.x[i] = Math.random() * this.w; this.y[i] = Math.random() * this.hgt; }
    if (from) { const on = []; for (let i = 0; i < from.n; i++) if (from.t.s[i]) on.push(i); if (on.length) { for (let i = 0; i < n; i++) { const j = on[Math.floor((i * on.length) / n)]; this.x[i] = from.x[j]; this.y[i] = from.y[j]; } this.r = from.r; this.base = from.base; this.old = from; this.t = { x: this.x, y: this.y, hot: this.h, r: from.r }; } }
  }
  #setup() {
    const gl = this.gl, prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    this.u = Object.fromEntries(["size", "r", "off", "dpr", "big", "ink", "hot"].map((k) => [k, gl.getUniformLocation(prog, k)]));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, this.out.byteLength, gl.DYNAMIC_DRAW);
    for (const [name, size, from] of [["p", 4, 0], ["l", 1, 16]]) { const a = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, gl.FLOAT, false, 20, from); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }
  resize() {
    this.w = innerWidth; this.hgt = innerHeight; this.dpr = Math.min(3, devicePixelRatio || 1);
    for (const c of [this.canvas, this.back.canvas]) { c.width = Math.round(this.w * this.dpr); c.height = Math.round(this.hgt * this.dpr); }
    this.wake();
  }
  /** Sends the dots to a layout. shift keeps them where they are on screen when the origin changes, and with no move the springs take them. */
  go(raw, colors, { move, play = {}, shift = 0 } = {}) {
    const first = !this.t, still = this.still.matches; this.m?.done?.(); this.m = null; this.when = []; this.light(); this.loose.fill(0); if (move) this.grip = null;
    if (shift) { for (let i = 0; i < this.n; i++) this.y[i] += shift; for (const l of this.layers) l.view.shift += shift; }
    if (first) this.base = colors; else if (this.base.off) this.base = { ...this.base, dot: this.base.off, hot: this.base.off };
    if (still || !move) {
      this.t = this.slot && this.slot.length === this.n ? take(raw, this.slot) : raw; this.base = colors; this.layers = [];
      if (this.old) { this.#near(this.old); this.old = null; }
      if (still || first) { this.x.set(this.t.x); this.y.set(this.t.y); this.h.set(this.t.hot); this.t.s ? this.s.set(this.t.s) : this.s.fill(1); this.vx.fill(0); this.vy.fill(0); this.r = raw.r; }
      if (still) this.t.arrive?.(this, this.t); play.count?.(1); this.wake(); return null;
    }
    // Dots that had not set off yet when the last move was cut short fade in on their way.
    this.late = this.s.some((v) => v === 0) ? this.s.map((v) => (v === 0 ? 1 : 0)) : null;
    const dots = this, view = Object.create(this, { shift: { value: 0, writable: true }, offset: { get() { return dots.offset + this.shift; } } });
    const m = move(view, raw, { ...play, first });
    if (m.late === false) this.late = null; this.t = m.T; this.slot = m.slot; this.m = m; this.time = 0; this.r0 = first ? raw.r : this.r;
    if (first || !m.wipe) { this.base = colors; this.layers = []; }
    else { if (this.layers.length > 3) this.base = this.layers.shift().colors; this.layers.push({ view, colors, wipe: m.wipe, side: m.side, time: 0, end: m.side ? Math.max(m.dur, m.wipe.end) : m.wipe.end }); }
    this.#step(m); this.#draw(); this.wake(); return m;
  }
  /** Starts each dot at the nearest one of a page that had the same picture, whatever its size was, so nothing flies across it. */
  #near({ x, y, n }) {
    const frame = (x, y) => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let i = 0; i < x.length; i++) { a = Math.min(a, x[i]); b = Math.max(b, x[i]); c = Math.min(c, y[i]); d = Math.max(d, y[i]); } return [a, b - a || 1, c, d - c || 1]; };
    const G = 64, cells = Array.from({ length: G * G }, () => []), [a, w, c, h] = frame(x, y), [ta, tw, tc, th] = frame(this.t.x, this.t.y), cell = (q) => Math.max(0, Math.min(G - 1, Math.floor(q * G)));
    for (let i = 0; i < n; i++) cells[cell((y[i] - c) / h) * G + cell((x[i] - a) / w)].push(i);
    for (let i = 0; i < this.n; i++) {
      const u = (this.t.x[i] - ta) / tw, v = (this.t.y[i] - tc) / th, cx = cell(u), cy = cell(v), px = a + u * w, py = c + v * h; let best = -1, far = Infinity;
      for (let r = 1; r < 8 && best < 0; r += 2) for (let q = Math.max(0, cy - r); q <= Math.min(G - 1, cy + r); q++) for (let p = Math.max(0, cx - r); p <= Math.min(G - 1, cx + r); p++) for (const j of cells[q * G + p]) { const d = (x[j] - px) ** 2 + (y[j] - py) ** 2; if (d < far) { far = d; best = j; } }
      this.x[i] = best < 0 ? px : x[best]; this.y[i] = best < 0 ? py : y[best];
    }
  }
  stop() { this.over.abort(); cancelAnimationFrame(this.raf); this.raf = 1; this.canvas.remove(); this.back.canvas.remove(); }
  /** Runs fn at a moment of the current move, or right away when there is none. */
  at(time, fn) { this.m ? this.when.push([time, fn]) : fn(); }
  /** A push outward from a point, like a stone in water. */
  splash(x, y, force = 1500) {
    if (this.m || this.still.matches) return; y -= this.offset; const reach = Math.min(300, this.w * 0.4);
    for (let i = 0; i < this.n; i++) { const dx = this.x[i] - x, dy = this.y[i] - y, d = Math.hypot(dx, dy) + 0.01; if (d < reach) { const f = (force * (1 - d / reach) ** 2) / d; this.vx[i] += dx * f; this.vy[i] += dy * f; } }
    this.wake();
  }
  /** Lights up the dots of one group, or of all groups from one to another. */
  light(from = -1, to = from) { this.lit = from; this.litTo = to; this.wake(); }
  /** Carries dots along with something that runs through them. */
  sweep(x0, y0, x1, y1, dt) {
    if (this.m || this.still.matches || !this.t) return; const reach = Math.min(95, this.w * 0.12), dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1, fast = Math.min(1, 2600 / (Math.sqrt(l2) / dt)), vx = (dx / dt) * fast * 0.75, vy = (dy / dt) * fast * 0.75;
    for (let i = 0; i < this.n; i++) { const a = this.x[i] - x0, b = this.y[i] - y0, q = Math.max(0, Math.min(1, (a * dx + b * dy) / l2)), d = Math.hypot(a - dx * q, b - dy * q); if (d < reach) { const f = (1 - d / reach) * 0.55; this.vx[i] += (vx - this.vx[i]) * f; this.vy[i] += (vy - this.vy[i]) * f; } }
    this.wake();
  }
  /** Shakes all of them, as scrolling does. */
  jolt(d, v = this.vy) { if (this.m || this.still.matches || !this.t) return; for (let i = 0; i < this.n; i++) v[i] -= d * (0.6 + 2.6 * Math.random()); this.wake(); }
  /** Makes the dots of a group jump, or of all groups from one to another. */
  hop(from, force, to = from) { const g = this.t?.grp; if (!g || this.m || this.still.matches) return; for (let i = 0; i < this.n; i++) if (g[i] >= from && g[i] <= to) this.vy[i] -= force * (0.7 + 0.6 * Math.random()); this.wake(); }
  /** Gathers dots around a point, more the longer it lasts, and carries them along when the point moves. */
  hold(x, y) {
    if (this.m || this.still.matches || !this.t) return false;
    this.grip ??= { n: 0, time: 0, turn: 0, own: new Int32Array(this.n).fill(-1) }; this.grip.x = x; this.grip.y = y; this.pointer = null; this.wake(); return true;
  }
  /** Lets go of them. They fly apart with the speed the hand had, and then go home. */
  letGo(vx = 0, vy = 0) {
    const g = this.grip; if (!g) return 0; this.grip = null; const cy = g.y - this.offset, force = 700 + 1500 * Math.min(1, (g.n * (this.t.many ?? 1)) / this.n);
    for (let i = 0; i < this.n; i++) if (g.own[i] >= 0) { const dx = this.x[i] - g.x, dy = this.y[i] - cy, d = Math.hypot(dx, dy) + 0.01, f = (force * (0.35 + Math.random())) / d; this.vx[i] = vx * 0.5 + dx * f; this.vy[i] = vy * 0.5 + dy * f; this.t.spill?.(i, this); }
    this.wake(); return g.n;
  }
  /** Sends the dots around a point on their way to their new places. */
  swirl(x, y, speed) { if (this.m || this.still.matches) return; for (let i = 0; i < this.n; i++) { const dx = this.x[i] - x, dy = this.y[i] - y, d = Math.hypot(dx, dy) + 40, f = speed * (0.5 + Math.random()); this.vx[i] -= (dy / d) * f; this.vy[i] += (dx / d) * f; } this.wake(); }
  /** Other colors, with the dots where they are. */
  paint(colors) { this.base = colors; this.layers = []; this.wake(); }
  /** Other colors that spread from a point, over the ground and the dots. */
  tint(colors, x, y) {
    if (this.m || this.still.matches || !this.t) return this.paint(colors);
    const all = Math.hypot(Math.max(x, this.w - x), Math.max(y, this.hgt - y)), long = 0.62, R = (t) => all * (1 - (1 - Math.min(1, t / long)) ** 3); if (this.layers.length > 3) this.base = this.layers.shift().colors;
    this.layers.push({ view: { shift: 0 }, colors, time: 0, end: long, wipe: { path: (g, t) => g.arc(x, y, R(t), 0, 6.2832), inside: (a, b, t) => (a - x) ** 2 + (b - y) ** 2 < R(t) ** 2 } }); this.wake();
  }
  /** With reduced motion nothing is animated, so a toy goes straight to where it would end up. */
  skip() { const t = this.t; if (t.step) for (let i = 0; i < 80; i++) if (t.step(0.05, t, this) === false) break; this.x.set(t.x); this.y.set(t.y); this.h.set(t.hot); t.s ? this.s.set(t.s) : this.s.fill(1); this.wake(); }
  wake() { if (!this.raf && this.t && !document.hidden) this.raf = requestAnimationFrame((t) => this.#frame(t)); }
  #frame(now) {
    this.raf = 0;
    const real = (now - (this.last || now - 16)) / 1000, dt = Math.min(1 / 30, real), long = Math.min(0.06, real), t = this.t, still = this.still.matches; this.last = now;
    let busy = this.layers.length > 0;
    for (const l of this.layers) l.time += long;
    for (let k = this.layers.length - 1; k >= 0; k--) if (this.layers[k].time >= this.layers[k].end) { this.base = this.layers[k].colors; this.layers.splice(0, k + 1); break; }
    if (this.m) {
      const m = this.m; this.time = Math.min(m.dur, this.time + long); t.step?.(long, t); this.#step(m); busy = true;
      this.r = this.r0 + (t.r - this.r0) * soft(this.time / m.dur);
      this.when = this.when.filter(([at, fn]) => at > this.time || (fn(), false));
      if (this.time >= m.dur) { this.m = null; m.done?.(); this.vx.fill(0); this.vy.fill(0); for (const [, fn] of this.when.splice(0)) fn(); }
    } else if (!still && this.#rest(dt, t)) busy = true;
    this.#draw();
    if (busy) this.wake(); else this.last = 0;
  }
  #step(m) {
    m.frame(this.time); if (!this.late) return; const part = Math.min(1, this.time / 0.9); for (let i = 0; i < this.n; i++) if (this.late[i]) this.s[i] *= part; if (part === 1) this.late = null;
  }
  #rest(dt, t) {
    const { x, y, h, s, vx, vy, k, px, py, n, lit, litTo, loose, grip } = this, own = grip?.own, p = t.grp ? null : this.pointer, near = p ? p.y - this.offset : 0, reach = Math.min(130, this.w * 0.14), reach2 = reach * reach, e = Math.min(1, dt * 7);
    // Dots move along with their places. A layout with slack leaves part of that to the springs, which makes it soft.
    let live = false, most = 0, grow = 0;
    if (t.step) { px.set(t.x); py.set(t.y); live = t.step(dt, t, this) !== false; const firm = 1 - (t.slack ?? 0); if (live && firm) for (let i = 0; i < n; i++) if (!own || own[i] < 0) { x[i] += (t.x[i] - px[i]) * firm; y[i] += (t.y[i] - py[i]) * firm; } }
    let gx = 0, gy = 0, gap = 0, far2 = 0;
    if (grip) { grip.time += dt; grip.turn += dt * 1.6; gx = grip.x; gy = grip.y - this.offset; const far = Math.min(t.reach ?? 1e9, 40 + 130 * grip.time + 330 * grip.time ** 2); far2 = far * far; gap = Math.min(this.r * 1.8 + 0.25, (Math.min(this.w, this.hgt) * 0.3) / Math.sqrt(Math.max(1, grip.n))); }
    for (let i = 0; i < n; i++) {
      if (own && own[i] < 0) { const dx = x[i] - gx, dy = y[i] - gy; if (dx * dx + dy * dy < far2 && s[i] > 0) { own[i] = grip.n++; t.lift?.(i, this); loose[i] = 0; } }
      if (own && own[i] >= 0) {
        const q = own[i], d = gap * Math.sqrt(q + 0.5), a = q * GOLDEN + grip.turn, kk = 70 + k[i], c = 1.15 * Math.sqrt(kk), dx = gx + d * Math.cos(a) - x[i], dy = gy + d * Math.sin(a) - y[i];
        vx[i] += (dx * kk - dy * 14 - vx[i] * c) * dt; vy[i] += (dy * kk + dx * 14 - vy[i] * c) * dt; x[i] += vx[i] * dt; y[i] += vy[i] * dt; s[i] += (1 - s[i]) * e; continue;
      }
      if (loose[i]) { s[i] += (1 - s[i]) * e; continue; }
      const kk = k[i], c = 1.5 * Math.sqrt(kk);
      let ax = (t.x[i] - x[i]) * kk - vx[i] * c, ay = (t.y[i] - y[i]) * kk - vy[i] * c;
      if (p) { const dx = x[i] - p.x, dy = y[i] - near, d2 = dx * dx + dy * dy; if (d2 < reach2) { const d = Math.sqrt(d2) + 0.01, f = ((1 - d / reach) * 5200) / d; ax += dx * f; ay += dy * f; } }
      vx[i] += ax * dt; vy[i] += ay * dt; x[i] += vx[i] * dt; y[i] += vy[i] * dt; h[i] += (t.hot[i] - h[i]) * e;
      const ds = (t.s ? t.s[i] : 1) * (lit < 0 || !t.grp ? 1 : t.grp[i] >= lit && t.grp[i] <= litTo ? 1.45 : 0.6) - s[i]; s[i] += ds * e; if (t.s && !t.s[i] && s[i] < 0.02) s[i] = 0;
      const v = Math.abs(vx[i]) + Math.abs(vy[i]); if (v > most) most = v; if (ds > grow) grow = ds; else if (-ds > grow) grow = -ds;
    }
    const dr = t.r - this.r; this.r += dr * e;
    if (grip) this.onhold?.(grip);
    return live || grip || most > 0.6 || grow > 0.004 || Math.abs(dr) > 0.004;
  }
  /** Which color each dot has: the one of the last layer that has reached it. */
  #sides() {
    const { x, y, set, n, layers, offset } = this; set.fill(0);
    layers.forEach((l, k) => { const { inside } = l.wipe, { side, time } = l; for (let i = 0; i < n; i++) { const Y = y[i] + offset; if (side) { if (side(x[i], Y, time)) set[i] = k + 1; else if (inside(x[i], Y, time)) set[i] = OFF; } else if (inside(x[i], Y, time)) set[i] = k + 1; } });
  }
  #ground() {
    const g = this.back; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.layers.length) { if (this.painted) g.clearRect(0, 0, this.w, this.hgt); this.painted = false; return; }
    this.painted = true; g.fillStyle = this.base.ground; g.fillRect(0, 0, this.w, this.hgt);
    for (const l of this.layers) { g.fillStyle = l.colors.ground; g.beginPath(); l.wipe.path(g, l.time); g.fill(); }
  }
  #draw() {
    this.#ground(); this.#sides();
    const { gl, x, y, h, s, set, out, n } = this, big = this.t.big ?? 1, sets = Array.from({ length: SETS }, (_, i) => (i ? this.layers[i === OFF ? this.layers.length - 1 : i - 1]?.colors : null) ?? this.base), ink = sets.map((c, i) => rgb((i === OFF && c.off) || c.dot)), hot = sets.map((c, i) => rgb((i === OFF && c.off) || c.hot));
    if (!gl) {
      const c = this.ctx, css = (a) => `rgb(${a.map((v) => Math.round(v * 255)).join()})`, base = Math.max(0.5, this.r);
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.hgt);
      for (const q of new Set(set)) for (const on of [false, true]) { const r0 = on ? base * big : base; c.fillStyle = css(on ? hot[q] : ink[q]); c.beginPath(); for (let i = 0; i < n; i++) if (set[i] === q && h[i] > 0.5 === on && s[i] > 0) { const cy = y[i] + this.offset, r = r0 * s[i]; if (r < 1.2) c.rect(x[i] - r, cy - r, r * 2, r * 2); else { c.moveTo(x[i] + r, cy); c.arc(x[i], cy, r, 0, 6.29); } } c.fill(); }
      return;
    }
    // What is drawn later covers what came before, so a layout with depth has its far side drawn first.
    const deep = this.m?.deep ? s : this.t.deep && this.t.s; let j = 0;
    for (let side = deep ? 0 : 1; side < 2; side++) for (let i = 0; i < n; i++) if (!deep || deep[i] >= 1 === (side === 1)) { out[j++] = x[i]; out[j++] = s[i] > 0 ? y[i] : -1e5; out[j++] = h[i]; out[j++] = s[i]; out[j++] = set[i]; }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.u.size, this.w, this.hgt); gl.uniform1f(this.u.r, this.r); gl.uniform1f(this.u.big, big); gl.uniform1f(this.u.off, this.offset); gl.uniform1f(this.u.dpr, this.dpr);
    gl.uniform3fv(this.u.ink, ink.flat()); gl.uniform3fv(this.u.hot, hot.flat());
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, out); gl.drawArrays(gl.POINTS, 0, n);
  }
}
