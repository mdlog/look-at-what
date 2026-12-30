import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export type Guess = { clip: string; ask: string; choices: string[]; right: number };

/** Counts guesses per choice in one file. Only counts are kept, nothing about who guessed. */
export async function openGuesses(file: string, guess: Guess) {
  const kept = JSON.parse(await readFile(file, "utf8").catch(() => "[]")) as number[];
  const counts = guess.choices.map((_, i) => kept[i] ?? 0);
  let saving = Promise.resolve();
  const save = async () => {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(`${file}.new`, JSON.stringify(counts));
    await rename(`${file}.new`, file);
  };
  return {
    /** Adds one guess. Anything that is not one of the choices is refused. */
    async add(choice: unknown): Promise<{ right: number; all: number } | undefined> {
      if (typeof choice !== "number" || !Number.isInteger(choice) || choice < 0 || choice >= counts.length) return undefined;
      counts[choice]++;
      const now = { right: counts[guess.right], all: counts.reduce((a, b) => a + b, 0) };
      saving = saving.then(save, save);
      await saving;
      return now;
    },
  };
}
