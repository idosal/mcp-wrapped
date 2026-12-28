// A chapter that nobody touches gives way to the next.
import test from "node:test";
import assert from "node:assert/strict";
import { pace } from "../page/src/pace.js";

const setup = (text = "word ".repeat(30), last = false) => { const s = { held: false, turned: 0, part: 0 }; s.p = pace({ words: () => text, held: () => s.held, show: (q) => { s.part = q; return last; }, next: () => s.turned++ }); s.run = (sec) => { for (let i = 0; i < sec * 4; i++) s.p.tick(0.25); }; s.p.start(); return s; };

test("it moves on after the time it takes to read, and longer words take longer", () => {
  const s = setup(); s.run(9.5); assert.equal(s.turned, 0); assert.ok(s.part > 0.9); s.run(1); assert.equal(s.turned, 1);
  const few = setup("two words"); few.run(7.5); assert.equal(few.turned, 0); few.run(1); assert.equal(few.turned, 1); const many = setup("word ".repeat(400)); many.run(12); assert.equal(many.turned, 0); many.run(2); assert.equal(many.turned, 1);
});
test("it doesn't move on before what plays by itself is over", () => { const s = setup("two words"); s.p.start(9.5); s.run(11); assert.equal(s.turned, 0); s.run(1); assert.equal(s.turned, 1); });
test("playing with it makes it wait, even in the last moment", () => {
  const s = setup(); s.run(9.75); s.p.wait(); s.run(7); assert.equal(s.turned, 0); s.run(2); assert.equal(s.turned, 1);
  const busy = setup(); for (let i = 0; i < 20; i++) { busy.run(4); busy.p.wait(); } assert.equal(busy.turned, 0);
});
test("it stays while something is open, and on the last chapter", () => { const s = setup(); s.held = true; s.run(60); assert.equal(s.turned, 0); s.held = false; s.run(13); assert.equal(s.turned, 1); const end = setup("word", true); end.run(60); assert.equal(end.turned, 0); });
