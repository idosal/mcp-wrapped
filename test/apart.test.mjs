import test from "node:test";
import assert from "node:assert/strict";
import { apart } from "../page/src/app.js";

test("a slide that breaks takes only itself off the page", (t) => {
  const said = t.mock.method(console, "error", () => {}), page = [], gone = [], add = (id) => page.push({ id, node: { remove: () => gone.push(id) } });
  apart(page, () => add("cover")); apart(page, () => { throw new Error("before it was there"); }); apart(page, () => { add("extras"); throw new Error("after"); }); apart(page, () => add("card"));
  assert.deepEqual([page.map((c) => c.id), gone, said.mock.callCount()], [["cover", "card"], ["extras"], 2]);
});
