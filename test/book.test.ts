import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBook, merge, parseBook, type Entry } from "../src/book.ts";

const guess: Entry = { video: "beach, day 1.mp4", person: "p1", looks: "a boy in a striped shirt", at: 72, name: "Dani", sure: false };

test("the page survives a round trip, guesses included", () => {
  const empty: Entry = { ...guess, person: "p2", name: undefined };
  assert.deepEqual(parseBook(formatBook([guess, empty])), [guess, empty]);
});

test("deleting the question mark confirms, clearing the name takes it back", () => {
  const page = formatBook([guess]);
  assert.equal(parseBook(page.replace("Dani?", "Dani"))[0].sure, true);
  assert.equal(parseBook(page.replace("Dani?", ""))[0].name, undefined);
  assert.equal(parseBook(page.replace("Dani?", "?"))[0].sure, false);
});

test("a new guess never replaces what the family wrote", () => {
  const written = { ...guess, name: "Nana", sure: true };
  const other = { ...guess, person: "p2" };
  assert.deepEqual(merge([written], [guess, other]), [written, other]);
});

test("Windows line ends and stray notes do no harm", () => {
  assert.equal(parseBook(`hello\r\n${formatBook([guess]).replaceAll("\n", "\r\n")}\r\nthanks!`).length, 1);
});
