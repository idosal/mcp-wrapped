import test from "node:test";
import assert from "node:assert/strict";
import { briefly } from "../page/src/briefly.js";

test("a copy button says it copied, and then what it said before, also when it's pressed twice", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] }); const b = { textContent: "Copy" };
  briefly(b, "Copied!"); assert.equal(b.textContent, "Copied!");
  t.mock.timers.tick(1000); briefly(b, "Copied!"); t.mock.timers.tick(1000); assert.equal(b.textContent, "Copied!");
  t.mock.timers.tick(800); assert.equal(b.textContent, "Copy");
});
