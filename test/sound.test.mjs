// Whether the page makes a sound.
import test from "node:test";
import assert from "node:assert/strict";
import { Sound } from "../page/src/sound.js";

test("a page that opens in another's place is as quiet as that one was", () => {
  const told = []; Sound.told = (off) => told.push(off);
  try {
    const a = new Sound(); assert.equal(a.muted, false); a.mute(true); assert.equal(new Sound().muted, true);
    const b = new Sound(); b.start(); assert.equal(b.on, false, "playing doesn't turn it on"); b.mute(false); assert.equal(b.on, true); assert.equal(new Sound().muted, false); assert.deepEqual(told, [true, false]);
  } finally { Sound.told = undefined; Sound.muted = false; }
});
