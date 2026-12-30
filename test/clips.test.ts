import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanName, linesAbout, placeAll, textOf, type Clip, type Relative } from "../src/clips.ts";

const clip = (id: string, slot: string): Clip => ({
  id, title: id, year: "1949", source: "", silent: true, duration: 30, words: [], skipped: [],
  people: [{ id: slot, looks: "a boy in a big hat", confirmed: false }, { id: "x", looks: "a man", confirmed: false }],
  lines: [
    { template: `{${slot}} sits on a pony.`, phrase: "", moment: 1, end: 1, proof: [], audio: "line-0.mp3", mode: "gap", at: 1, length: 3 },
    { template: "{x} waves.", phrase: "", moment: 10, end: 10, proof: [], audio: "line-1.mp3", mode: "gap", at: 10, length: 2 },
  ],
});
const boy: Relative = { id: "boy", hint: "the boy", links: { zoo: "p1", snow: "p4" } };

test("one name changes that person in every linked video and nobody else", () => {
  for (const c of [clip("zoo", "p1"), clip("snow", "p4")]) {
    assert.deepEqual(linesAbout(c, boy), [0]);
    assert.equal(textOf(c, c.lines[0], [boy], { boy: "Pam" }), "Pam sits on a pony.");
    assert.equal(textOf(c, c.lines[1], [boy], { boy: "Pam" }), "A man waves.");
  }
});

test("a video the family has not confirmed keeps its description", () => {
  const other = clip("park", "p1");
  assert.deepEqual(linesAbout(other, boy), []);
  assert.equal(textOf(other, other.lines[0], [boy], { boy: "Pam" }), "A boy in a big hat sits on a pony.");
});

test("a longer line is placed again without covering the next", () => {
  const [first, second] = placeAll(clip("zoo", "p1"), [12, 2]);
  assert.ok(second.mode === "hold" || second.at >= first.at + first.length);
});

test("typed names are names, not sentences or markup", () => {
  assert.equal(cleanName("  R.B. "), "R.B.");
  assert.equal(cleanName("Nana O’Neil"), "Nana O’Neil");
  for (const bad of ["", "<b>x</b>", "call 555", "a".repeat(25), 5, "{p1}"]) assert.equal(cleanName(bad), undefined);
});
