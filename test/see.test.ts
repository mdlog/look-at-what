import assert from "node:assert/strict";
import { test } from "node:test";
import { withinShot } from "../src/see.ts";

test("frames never come from the shot before or after", () => {
  const { from, to } = withinShot(10, 16, 12.5, [4, 11, 13.8, 20]);
  assert.ok(from >= 11 && to <= 13.8);
  assert.deepEqual(withinShot(10, 16, 12, [11.8, 12.3]), { from: 11, to: 13 });
  assert.deepEqual(withinShot(1, 5, 3, []), { from: 1, to: 5 });
});
