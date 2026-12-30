import { findMoments, type Word } from "./moments.ts";

/** Lines keep people as slots, so a confirmed name changes the words without asking the model again. */

export type Person = { id: string; looks: string; name?: string; confirmed: boolean };
export type Checked = { ok: true } | { ok: false; why: string };

const SLOT = /\{(\w+)\}/g;
const FEELINGS = /\b(happy|happily|sad|sadly|joyful|joyfully|excited|excitedly|lovely|beautiful|adorable|cute|proud|proudly|nervous|nervously|loving|lovingly|heartwarming|magical)\b/i;

const PEOPLE = /\b(boys?|girls?|m[ae]n|wom[ae]n|child|children|kids?|toddlers?|bab(y|ies)|lady|ladies|photographers?|someone|somebody|person)\b/i;
const SHORTEST = 5;

/** Confirmed people by name. Everyone else by how they look: "a boy in a striped shirt", then "the boy in a striped shirt". */
export function speak(line: string, people: Person[], seen = new Set<string>()): string {
  const byId = new Map(people.map((p) => [p.id, p]));
  const text = line.replace(SLOT, (_, id: string) => {
    const person = byId.get(id);
    if (!person) return "someone";
    if (person.confirmed && person.name) return person.name;
    const again = seen.has(id);
    seen.add(id);
    return again ? person.looks.replace(/^an? /i, "the ") : person.looks;
  });
  return text.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

/** All lines of one video, so that somebody described early is "the boy" later on. */
export function speakAll(lines: string[], people: Person[]): string[] {
  const seen = new Set<string>();
  return lines.map((line) => speak(line, people, seen));
}

/** Rules a line must pass before anyone hears it. The model cannot talk its way around these. */
export function check(line: string, people: Person[], knownNames: string[], budget: number): Checked {
  for (const [, id] of line.matchAll(SLOT)) {
    if (!people.some((p) => p.id === id)) return { ok: false, why: `unknown person ${id}` };
  }
  const outsideSlots = line.replace(SLOT, " ");
  for (const name of knownNames) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").test(outsideSlots)) return { ok: false, why: `name written outside a slot: ${name}` };
  }
  if (/\b(scene|close-?up|camera (pans|moves|zooms)|footage|the (film|video|clip))\b/i.test(outsideSlots)) return { ok: false, why: "talks about the film, not about what happens in it" };
  const unslotted = PEOPLE.exec(outsideSlots.replace(/\b(baby|man-made)(?= (elephant|goat|animal|bird|duck|pony|horse|carriage|doll))/gi, ""));
  if (unslotted) return { ok: false, why: `"${unslotted[0]}" must be a slot such as {p1}, with the description in people` };
  const feeling = FEELINGS.exec(outsideSlots);
  if (feeling) return { ok: false, why: `says a feeling, not an action: ${feeling[0]}` };
  if (/^(he|she|they|it|him|her|them|this|that|there|here)\b/i.test(line.trim())) return { ok: false, why: "starts with a pronoun, so the listener still does not know who or what" };
  const asWords: Word[] = outsideSlots.split(/\s+/).filter(Boolean).map((text, i) => ({ text, start: i, end: i }));
  if (findMoments(asWords).length) return { ok: false, why: "points instead of answering" };
  const count = speak(line, people).split(/\s+/).filter(Boolean).length;
  if (count < SHORTEST) return { ok: false, why: "a label, not a sentence that says what happens" };
  if (count > budget) return { ok: false, why: `${count} words, room for ${budget}` };
  return { ok: true };
}
