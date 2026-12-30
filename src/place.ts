import type { Gap, Moment, Word } from "./moments.ts";

/** Where a spoken line goes. "hold" freezes the picture at `at`, speaks, then continues. */
export type Placement = { mode: "gap" | "hold"; at: number; length: number };

const WORDS_PER_SECOND = 2.7;
const LONGEST_WAIT = 4;

/** How many words the model may use for a gap of this length. */
export const wordBudget = (seconds: number) => Math.max(4, Math.floor(seconds * WORDS_PER_SECOND));

/** The first instant at or after `t` when nobody is in the middle of a word. */
export function betweenWords(words: Word[], t: number): number {
  let at = t;
  for (const word of [...words].sort((a, b) => a.start - b.start)) {
    if (word.start < at && word.end > at) at = word.end;
  }
  return at;
}

/** Uses the first free gap soon after the moment. If the line does not fit, holds the picture. */
export function place(moment: Moment, length: number, gaps: Gap[], words: Word[], taken: Placement[] = []): Placement {
  for (const gap of gaps) {
    if (gap.end <= moment.end || gap.start > moment.end + LONGEST_WAIT) continue;
    let at = Math.max(gap.start, moment.end);
    for (const other of taken) {
      if (other.mode === "gap" && at < other.at + other.length && at + length > other.at) at = other.at + other.length + 0.2;
    }
    if (at + length <= gap.end) return { mode: "gap", at, length };
  }
  return { mode: "hold", at: betweenWords(words, moment.end), length };
}
