// A small synth. Every chapter has its own sounds, and they come from what somebody does to the dots. It is silent until the first click or tap, and stays silent once it is turned off.
const SCALE = [0, 2, 4, 7, 9];
/** A step on a scale where any two notes sound good together. 0 is the D above middle C. */
export const pitch = (step) => 293.66 * 2 ** (Math.floor(step / 5) + SCALE[((step % 5) + 5) % 5] / 12);
/** Which step a count gets: the more calls, the higher. */
export const step = (n, most, steps = 11) => Math.round((steps * Math.log1p(n)) / Math.log1p(Math.max(1, most)));

const VOICES = {
  pluck: { parts: [["triangle", 1, 0.5], ["sine", 2, 0.16]], fade: 0.75 },
  chime: { parts: [["sine", 2, 0.42], ["sine", 6.02, 0.1], ["triangle", 1, 0.1]], fade: 1.15 },
  bass: { parts: [["triangle", 1, 0.6], ["sine", 0.5, 0.4]], fade: 1.7 },
  soft: { parts: [["sine", 1, 0.5], ["sine", 2, 0.12]], fade: 0.9 },
  knock: { parts: [["sine", 0.5, 0.8], ["triangle", 1, 0.3]], fade: 0.2 },
  grain: { noise: 0.9, fade: 0.11 },
};

/** Lets something through at most once in so many milliseconds. */
export const spaced = (gap) => { let last = -1e9; return () => { const now = performance.now(); if (now - last < gap) return false; last = now; return true; }; };
/** Plays along with a pointer: a note every so many pixels, louder the faster it goes. at gives the step on the scale. */
export const along = (sound, at, { every = 64, gap = 70, voice = "pluck", loud = 0.5 } = {}) => {
  let far = 0; const free = spaced(gap);
  return (x0, y0, x1, y1, dt) => { const d = Math.hypot(x1 - x0, y1 - y0); far += d; if (far < every || !free()) return; far = 0; sound.play(pitch(Math.round(at(x1, y1))), Math.min(1, 0.3 + d / dt / 2400) * loud, voice); };
};

export class Sound {
  /** What a new one starts with, and what is told when somebody turns it on or off. */
  static muted = false; static told;
  on = false;
  /** Set when somebody turned it off. Playing doesn't turn it on again, only they do. */
  muted = Sound.muted;
  /** Has to be called from a click, a key or a finger that lifts, or the browser keeps it silent. */
  start() {
    if (this.muted || (this.on && this.ctx?.state === "running")) return; this.on = true; this.asked = performance.now(); this.onchange?.();
    try {
      if (!this.ctx) {
        const c = (this.ctx = new AudioContext()), out = (this.out = c.createGain()), echo = c.createDelay(1), back = c.createGain(), dull = c.createBiquadFilter(), soft = c.createDynamicsCompressor();
        out.gain.value = 0.5; echo.delayTime.value = 0.27; back.gain.value = 0.3; dull.frequency.value = 2200;
        out.connect(soft); out.connect(echo); echo.connect(dull); dull.connect(back); back.connect(echo); dull.connect(soft); soft.connect(c.destination);
      }
      this.ctx.resume(); this.out.gain.cancelScheduledValues(0); this.out.gain.setTargetAtTime(0.5, this.ctx.currentTime, 0.02);
    } catch { this.ctx = null; }
  }
  stop() { this.on = false; this.out?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04); this.onchange?.(); }
  /** Turns it off for good, or on again. */
  mute(off) { this.muted = Sound.muted = off; Sound.told?.(off); if (off) this.stop(); else this.start(); }
  /** Plays a note right away. loud goes from 0 to 1. */
  play(freq, loud = 0.6, voice = "pluck") {
    // The first click both starts the sound and plays something, and starting takes a moment.
    if (!this.on || !this.ctx || (this.ctx.state !== "running" && performance.now() - this.asked > 300)) return;
    const { ctx, out } = this, { parts = [], noise, fade } = VOICES[voice], t = ctx.currentTime + 0.005;
    if (noise) {
      if (!this.hiss) { this.hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate); const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.hiss; f.type = "bandpass"; f.frequency.value = freq * 6; f.Q.value = 1.1;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(noise * loud, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + fade); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.3, fade + 0.05);
    }
    for (const [type, times, part] of parts) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq * times;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(part * loud * 0.6, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + fade / Math.sqrt(times));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + fade + 0.05);
    }
  }
}
