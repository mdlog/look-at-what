import assert from "node:assert/strict";
import { test } from "node:test";
import type { Moment, Word } from "../src/moments.ts";
import { betweenWords, place } from "../src/place.ts";

const moment: Moment = { phrase: "look at that", start: 2, end: 3, kind: "point" };

test("uses the gap right after the moment when the line fits", () => {
  assert.deepEqual(place(moment, 2, [{ start: 3.2, end: 6 }], []), { mode: "gap", at: 3.2, length: 2 });
});

test("never speaks before the moment, even inside a gap that began earlier", () => {
  assert.equal(place(moment, 2, [{ start: 0, end: 9 }], []).at, 3);
});

test("holds the picture when the line is too long or the gap is too late", () => {
  assert.equal(place(moment, 5, [{ start: 3.2, end: 6 }], []).mode, "hold");
  assert.equal(place(moment, 1, [{ start: 20, end: 30 }], []).mode, "hold");
});

test("a hold never lands inside a word", () => {
  const words: Word[] = [{ text: "that", start: 2.6, end: 3 }, { text: "wow", start: 2.9, end: 3.4 }];
  assert.equal(place(moment, 9, [], words).at, 3.4);
  assert.equal(betweenWords(words, 1), 1);
});

test("two lines in one gap do not overlap", () => {
  const gaps = [{ start: 3.2, end: 10 }];
  const first = place(moment, 2, gaps, []);
  const second = place({ ...moment, end: 3.3 }, 2, gaps, [], [first]);
  assert.ok(second.at >= first.at + first.length);
});
