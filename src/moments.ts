/** Finds where somebody points with words, and where there is room to answer. Plain code, no model. */

export type Word = { text: string; start: number; end: number; speaker?: number };
export type Moment = { phrase: string; start: number; end: number; kind: "point" | "ask" | "exclaim" | "scene" };
export type Gap = { start: number; end: number };

const PATTERNS: [Moment["kind"], RegExp][] = [
  ["ask", /^(what is|what's|whats|who is|who's|whos) (that|this|it|he|she)\b/],
  ["ask", /^(did|do) you see (that|this|it|him|her)\b/],
  ["point", /^(look at|check out|watch|see) (that|this|it|him|her|them|you)\b/],
  ["point", /^(there|here) (he|she|it|they) (is|are|goes|go|comes|come)\b/],
  ["point", /^look( look)+\b/],
  ["point", /^(over|up|down) there\b/],
  ["exclaim", /^oh (no|wow|my god|my gosh|my goodness)\b/],
];
const LONGEST = 5;

export const normalise = (text: string) =>
  text.toLowerCase().replaceAll("’", "'").replace(/[^\p{L}\p{N}']/gu, "");

/** Pointing phrases, in order. "What is that? ... Oh, wow!" is one moment: phrases closer than `merge` seconds get one answer. */
export function findMoments(words: Word[], merge = 4): Moment[] {
  const plain = words.map((w) => normalise(w.text));
  const found: Moment[] = [];
  for (let i = 0; i < words.length; i++) {
    const ahead = plain.slice(i, i + LONGEST).join(" ");
    for (const [kind, pattern] of PATTERNS) {
      const hit = pattern.exec(ahead)?.[0];
      if (!hit) continue;
      const last = i + hit.split(" ").length - 1;
      const moment: Moment = { phrase: hit, start: words[i].start, end: words[last].end, kind };
      const before = found.at(-1);
      if (before && moment.start - before.end < merge) before.end = Math.max(before.end, moment.end);
      else found.push(moment);
      i = last;
      break;
    }
  }
  return found;
}

/** Stretches with no speech, trimmed by `pad` on both sides so a line never touches a word. */
export function findGaps(words: Word[], duration: number, shortest = 0.9, pad = 0.15): Gap[] {
  const gaps: Gap[] = [];
  let quietFrom = 0;
  const close = (until: number) => {
    const start = quietFrom === 0 ? 0 : quietFrom + pad;
    const end = until === duration ? duration : until - pad;
    if (end - start >= shortest) gaps.push({ start, end });
  };
  for (const word of [...words].sort((a, b) => a.start - b.start)) {
    if (word.start > quietFrom) close(word.start);
    quietFrom = Math.max(quietFrom, word.end);
  }
  if (duration > quietFrom) close(duration);
  return gaps;
}

/** A silent film has nobody to point, so each new scene is a moment, never closer together than `apart` seconds. */
export function sceneMoments(cutTimes: number[], duration: number, apart = 9): Moment[] {
  const moments: Moment[] = [];
  let last = -Infinity;
  const add = (at: number) => { moments.push({ phrase: "", start: at, end: at, kind: "scene" }); last = at; };
  for (const cut of [0, ...cutTimes, duration]) {
    while (cut - last > apart * 2 && last !== -Infinity && last + apart < duration - 3) add(last + apart);
    const at = cut + 0.4;
    if (at - last >= apart && at < duration - 3) add(at);
  }
  return moments;
}
