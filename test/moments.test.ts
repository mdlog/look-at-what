import assert from "node:assert/strict";
import { test } from "node:test";
import { findGaps, findMoments, sceneMoments, type Word } from "../src/moments.ts";

/** "hello world" from 1s, one word every 0.4s, each 0.3s long. */
const say = (text: string, from: number): Word[] =>
  text.split(" ").map((t, i) => ({ text: t, start: from + i * 0.4, end: from + i * 0.4 + 0.3 }));

test("finds a pointing phrase through punctuation and curly quotes", () => {
  assert.equal(findMoments(say("Oh, Pam! Look at that!", 0))[0].phrase, "look at that");
  assert.equal(findMoments(say("What’s that?", 0))[0].kind, "ask");
});

test("ordinary talk is not a moment", () => {
  assert.deepEqual(findMoments(say("I looked at the bill and that was that", 0)), []);
});

test("phrases shouted close together are one moment, far apart are two", () => {
  assert.equal(findMoments([...say("look at that", 0), ...say("look at him", 2)]).length, 1);
  assert.equal(findMoments([...say("look at that", 0), ...say("look at him", 9)]).length, 2);
});

test("gaps stay clear of speech and skip pauses that are too short", () => {
  const words = [...say("one two", 1), ...say("three", 2.2), ...say("four", 6)];
  const gaps = findGaps(words, 10);
  assert.equal(gaps.length, 2);
  assert.ok(gaps[0].start >= 2.5 && gaps[0].end <= 6);
  assert.ok(gaps[1].start >= 6.3 && gaps[1].end === 10);
});

test("overlapping speakers do not create a false gap", () => {
  const words: Word[] = [{ text: "a", start: 0, end: 5 }, { text: "b", start: 1, end: 1.4 }];
  assert.deepEqual(findGaps(words, 5.5), []);
});

test("a silent video is one long gap", () => {
  assert.deepEqual(findGaps([], 30), [{ start: 0, end: 30 }]);
});

test("a silent film gets a line per scene, spaced out, with none at the very end", () => {
  const starts = sceneMoments([2, 12, 14, 55], 60).map((m) => m.start);
  assert.equal(starts[0], 0.4);
  assert.ok(starts.every((t, i) => i === 0 || t - starts[i - 1] >= 9 - 1e-9), String(starts));
  assert.ok(starts.some((t) => t > 20 && t < 50), "a long scene is not left silent");
  assert.ok(starts.at(-1)! < 57);
});

test("one surprise with several shouts gets one answer", () => {
  const say = (text: string, start: number) => text.split(" ").map((t, i) => ({ text: t, start: start + i * 0.3, end: start + i * 0.3 + 0.25 }));
  const words = [...say("What is that?", 6), ...say("Wow. Wow.", 8.3), ...say("Oh, wow.", 10.5), ...say("Oh, here it goes.", 54)];
  assert.deepEqual(findMoments(words).map((m) => m.phrase), ["what is that", "here it goes"]);
});
