import { readFile, readdir } from "node:fs/promises";
import { speakAll, type Person } from "./lines.ts";
import { findGaps, type Moment, type Word } from "./moments.ts";
import { place, type Placement } from "./place.ts";

export type ClipLine = { template: string; phrase: string; moment: number; end: number; proof: number[]; audio: string } & Placement;
export type Clip = {
  id: string; title: string; year: string; source: string; silent: boolean; duration: number;
  people: Person[]; words: Word[]; lines: ClipLine[]; skipped: { phrase: string; at: number; why: string }[];
};
/** One person across many videos. `links` holds only answers the family gave: which slots in which video. */
export type Relative = { id: string; hint: string; links: Record<string, string[]> };

const yearOf = (clip: Clip) => /\d{4}/.exec(clip.year)?.[0] ?? "";

export async function loadClips(dir: string): Promise<Clip[]> {
  const names = await readdir(dir, { withFileTypes: true });
  const clips = await Promise.all(names.filter((n) => n.isDirectory()).map(async (n) => JSON.parse(await readFile(`${dir}/${n.name}/clip.json`, "utf8")) as Clip));
  return clips.sort((a, b) => Number(a.silent) - Number(b.silent) || yearOf(a).localeCompare(yearOf(b)));
}

/** Everyone in a clip, with a name where the family linked that person and somebody typed one. */
export function withNames(clip: Clip, relatives: Relative[], names: Record<string, string>): Person[] {
  return clip.people.map((person) => {
    const relative = relatives.find((r) => r.links[clip.id]?.includes(person.id));
    const name = relative && names[relative.id];
    return name ? { ...person, name, confirmed: true } : { ...person, name: undefined, confirmed: false };
  });
}

/** Lines of a clip that mention one relative. */
export function linesAbout(clip: Clip, relative: Relative): number[] {
  const slots = relative.links[clip.id] ?? [];
  return clip.lines.flatMap((l, i) => (slots.some((slot) => l.template.includes(`{${slot}}`)) ? [i] : []));
}

/** A changed line has a new length, so every line in the clip is placed again. */
export function placeAll(clip: Clip, lengths: number[]): Placement[] {
  const gaps = findGaps(clip.words, clip.duration);
  const placed: Placement[] = [];
  clip.lines.forEach((l, i) => {
    const moment: Moment = { phrase: l.phrase, start: l.moment, end: l.end, kind: "point" };
    placed.push(place(moment, lengths[i], gaps, clip.words, placed));
  });
  return placed;
}

export const textsOf = (clip: Clip, relatives: Relative[], names: Record<string, string>) => speakAll(clip.lines.map((l) => l.template), withNames(clip, relatives, names));

/** A typed name is spoken aloud, so it may only hold letters, spaces, dots, hyphens and apostrophes. */
export function cleanName(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const name = raw.normalize("NFC").trim().replace(/\s+/g, " ");
  return name.length <= 24 && /^\p{L}[\p{L}\p{M} .'’-]*$/u.test(name) ? name : undefined;
}
