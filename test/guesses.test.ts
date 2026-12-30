import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openGuesses } from "../src/guesses.ts";

const guess = { clip: "dive", ask: "What?", choices: ["A whale", "A shark", "I can't tell"], right: 1 };

test("guesses are counted, survive a restart, and refuse anything else", async () => {
  const file = join(await mkdtemp(join(tmpdir(), "guess-")), "data", "guesses.json");
  const first = await openGuesses(file, guess);
  await Promise.all([first.add(1), first.add(2), first.add(0)]);
  for (const bad of [3, -1, 1.5, "1", null, undefined]) assert.equal(await first.add(bad), undefined);
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), [1, 1, 1]);
  assert.deepEqual(await (await openGuesses(file, guess)).add(1), { right: 2, all: 4 });
});
