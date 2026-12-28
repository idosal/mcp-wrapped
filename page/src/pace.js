// When a chapter moves on by itself: after the time it takes to read, and never while someone is busy with it.
const READ = 0.2, LEAST = 8, MOST = 13, AFTER = 5, LEFT = 3;

/** words() is the text on the page, held() says that it has to stay, show(part) draws how far along it is and says whether it is the last, next() turns the page. */
export function pace({ words, held, show, next }) {
  let stay = LEAST, gone = 0, still = 0;
  return {
    /** A new chapter is on the page. When something in it plays by itself, it stays until that is over. */
    start(plays = 0) { stay = Math.max(LEAST, plays + 2, Math.min(MOST, 4 + READ * words().trim().split(/\s+/).length)); gone = still = 0; show(0); },
    /** Someone did something. It waits a moment, and leaves time to do something else. */
    wait() { still = AFTER; if (gone > stay - LEFT) { gone = stay - LEFT; show(gone / stay); } },
    tick(dt) { if (held()) { still = Math.max(still, 1); return; } if (still > 0) { still -= dt; return; } gone += dt; if (show(Math.min(1, gone / stay))) { gone = 0; return; } if (gone >= stay) { gone = 0; next(); } },
  };
}
