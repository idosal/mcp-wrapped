// Turns presses into play. A drag goes to whatever the chapter lets you grab. Holding still gathers the dots.
const TEXT = "button, a, summary, input, h1, h2, p, li, dt, dd, code, strong, .bar, .open, .band, .card-text, .card-top", STILL = 260;

/**
 * toy() is what can be grabbed right now: { grab(x, y, how) } returns { move(x, y, seconds), drop(vx, vy) }, or nothing when
 * there is nothing to grab there. Places are in the dots' own space. how is "mouse" or "finger".
 */
export function hands(dots, { toy = () => null, onstart = () => {}, onend = () => {} } = {}, signal) {
  let at = null, wait, used = false; const y0 = () => dots.offset;
  // A press while the dots are still on their way counts from the moment they arrive.
  const gather = () => { if (at && dots.m) return dots.at(1e9, () => (wait = setTimeout(gather, 60))); if (!at || at.tool || at.holding || !dots.hold(at.x, at.y)) return; at.holding = true; used = true; onstart(); };
  const end = (e) => {
    if (!at || e.pointerId !== at.id) return; clearTimeout(wait); const old = performance.now() - at.when > 70, vx = old ? 0 : at.vx, vy = old ? 0 : at.vy, was = at; at = null;
    was.tool?.drop?.(vx, vy); if (was.holding) dots.letGo(vx, vy); if (was.tool || was.holding) onend(); dots.wake();
  };
  addEventListener("pointerdown", (e) => {
    used = false; if (at || e.button > 0 || !e.isPrimary || e.target.closest?.(TEXT)) return;
    at = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, vx: 0, vy: 0, when: performance.now(), touch: e.pointerType !== "mouse" }; wait = setTimeout(gather, STILL);
    try { e.target.setPointerCapture(e.pointerId); } catch {}
  }, { signal });
  addEventListener("pointermove", (e) => {
    if (!at || e.pointerId !== at.id) return; const now = performance.now(), dt = Math.max(0.004, (now - at.when) / 1000), dx = e.clientX - at.x, dy = e.clientY - at.y, keep = Math.exp(-dt * 25);
    at.vx = at.vx * keep + (dx / dt) * (1 - keep); at.vy = at.vy * keep + (dy / dt) * (1 - keep); at.x = e.clientX; at.y = e.clientY; at.when = now;
    if (!at.tool && !at.holding) {
      if (dots.m) { at.x0 = at.x; at.y0 = at.y; return; }
      if (Math.hypot(at.x - at.x0, at.y - at.y0) < 6) return; clearTimeout(wait);
      // A finger going up or down is turning the page. To take something that way, press first.
      if (at.touch && Math.abs(at.y - at.y0) > Math.abs(at.x - at.x0)) { at = null; return; }
      at.tool = dots.still.matches && !toy()?.calm ? null : toy()?.grab?.(at.x0, at.y0 - y0(), at.touch ? "finger" : "mouse");
      if (at.tool) { used = true; onstart(); } else if (at.touch) { at = null; return; } else gather();
    }
    if (at.tool) at.tool.move(at.x, at.y - y0(), dt); else if (at.holding) dots.hold(at.x, at.y); dots.wake();
  }, { signal });
  addEventListener("pointerup", end, { signal }); addEventListener("pointercancel", end, { signal });
  // A finger that has something in it moves that, and not the page.
  addEventListener("touchmove", (e) => { if (at?.tool || at?.holding) e.preventDefault(); }, { passive: false, signal });
  return { /** The finger is turning the page, so it won't take anything on the way. */ leave() { if (at && !at.tool && !at.holding) { clearTimeout(wait); at = null; } }, get busy() { return Boolean(at?.tool || at?.holding); }, get used() { return used; } };
}
