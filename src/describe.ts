import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { listen, voice } from "./hear.ts";
import { check, speak, speakAll, type Person } from "./lines.ts";
import { lengthOf, mix, type Spoken } from "./mix.ts";
import { findGaps, findMoments, sceneMoments, type Moment, type Word } from "./moments.ts";
import { place, wordBudget } from "./place.ts";
import { areShown, cuts, frames, withinShot, whatAreThose, type Question } from "./see.ts";

/** One answered moment, before it is spoken. People are still slots. */
export type Answer = { template: string; phrase: string; said: string; moment: number; end: number; proof: number[]; model: string };
export type Understood = { video: string; duration: number; words: Word[]; people: Person[]; answers: Answer[]; skipped: { phrase: string; at: number; why: string }[] };
export type Line = Spoken & Answer;
export type Described = Omit<Understood, "answers"> & { lines: Line[] };

const HELD_LINE = 16;
/** The picture can wait for a longer line, but not for a speech. */
const LONGEST_LINE = 21;
const SCENE_LINE = 14;
const TOGETHER = 5;
const around = (words: Word[], m: Moment) => words.filter((w) => w.end > m.start - 6 && w.start < m.end + 6).map((w) => w.text).join(" ");

/** Room for a line right after the moment, in words. Short gaps get a held picture instead. */
function budgetFor(moment: Moment, gaps: { start: number; end: number }[]): number {
  const next = gaps.find((g) => g.end > moment.end && g.start < moment.end + 4);
  const room = next ? next.end - Math.max(next.start, moment.end) : 0;
  return room >= 2.5 ? Math.min(HELD_LINE, wordBudget(room)) : HELD_LINE;
}

type Open = Question & { moment: Moment };
type Known = Pick<Understood, "video" | "duration" | "words" | "people">;

/** Answers these moments of one video. A moment with no provable answer stays unanswered. New people are added to `film.people`. */
export async function answer(film: Known, moments: Moment[], work: string, names: string[] = []): Promise<Pick<Understood, "answers" | "skipped">> {
  await mkdir(work, { recursive: true });
  const { video, duration, words, people } = film;
  const cutTimes = await cuts(video);
  const gaps = findGaps(words, duration);
  const answers: Answer[] = [];
  const skipped: Understood["skipped"] = [];
  const waiting: Open[] = await Promise.all(moments.map(async (moment) => {
    const shot = withinShot(Math.max(0, moment.start - 1), Math.min(duration - 0.1, moment.end + 3), moment.end, cutTimes);
    return {
      moment,
      phrase: moment.phrase,
      at: moment.end,
      speech: around(words, moment),
      budget: moment.kind === "scene" ? SCENE_LINE : budgetFor(moment, gaps),
      shots: await frames(video, shot.from, shot.to, 6, work),
    };
  }));

  for (let from = 0; from < waiting.length; from += TOGETHER) {
    let open = waiting.slice(from, from + TOGETHER);
    for (let round = 0; round < 2 && open.length; round++) {
      const { answer: written, model } = await whatAreThose(open, people);
      const hopeful: { q: Open; template: string; proof: number[] }[] = [];
      const again = new Map<Open, string>(open.map((q) => [q, q.complaint ?? "no answer"]));
      for (const seen of written) {
        const q = open[seen.moment];
        if (!q) continue;
        for (const p of seen.people) if (!people.some((k) => k.id === p.id)) people.push({ ...p, confirmed: false });
        const person = people.find((p) => p.id === seen.heardName?.id);
        if (person && !person.name) person.name = seen.heardName?.name;
        const heard = people.flatMap((p) => (p.name ? [p.name] : []));
        const rules = check(seen.line, people, [...names, ...heard], LONGEST_LINE);
        if (rules.ok) hopeful.push({ q, template: seen.line, proof: seen.frames.flatMap((f) => (q.shots[f] ? [q.shots[f].at] : [])) });
        else again.set(q, rules.why);
      }
      if (hopeful.length) {
        const unnamed = people.map((p) => ({ ...p, confirmed: false }));
        const second = await areShown(hopeful.map((h) => ({ line: speak(h.template, unnamed), shots: h.q.shots, at: h.q.at })), model);
        hopeful.forEach(({ q, template, proof }, i) => {
          const verdict = second.answer.find((v) => v.moment === i);
          if (!verdict?.shown) return again.set(q, verdict?.wrong ?? "not confirmed");
          answers.push({ template, phrase: q.phrase, said: q.speech, moment: q.moment.start, end: q.moment.end, proof, model });
          again.delete(q);
        });
      }
      open = [...again].map(([q, complaint]) => ({ ...q, complaint }));
    }
    skipped.push(...open.map((q) => ({ phrase: q.phrase, at: q.moment.start, why: q.complaint ?? "no answer" })));
  }
  return { answers: answers.sort((a, b) => a.moment - b.moment), skipped };
}

/** Finds every "look at that!" in one video and answers it. */
export async function understand(video: string, work: string, names: string[] = []): Promise<Understood> {
  await mkdir(work, { recursive: true });
  const [duration, words] = await Promise.all([lengthOf(video), listen(video, work)]);
  const film: Known = { video, duration, words, people: [] };
  const moments = words.length ? findMoments(words) : sceneMoments(await cuts(video), duration);
  const found = await answer(film, moments, work, names);
  return { ...film, ...found, people: film.people.filter((p) => found.answers.some((l) => l.template.includes(`{${p.id}}`))) };
}

/** Speaks the answers with the names that are confirmed now, finds room for each, and writes the finished video. */
export async function render(found: Understood, work: string, out: string): Promise<Described> {
  await mkdir(work, { recursive: true });
  const { answers, ...rest } = found;
  const gaps = findGaps(found.words, found.duration);
  const texts = speakAll(answers.map((a) => a.template), found.people);
  const files = texts.map((t) => `${work}/voice-${createHash("sha256").update(t).digest("hex").slice(0, 16)}.wav`);
  const lengths = await Promise.all(texts.map((t, i) => (existsSync(files[i]) ? lengthOf(files[i]) : voice(t, files[i]))));
  const lines: Line[] = [];
  answers.forEach((a, i) => lines.push({ ...a, ...place({ phrase: a.phrase, start: a.moment, end: a.end, kind: "point" }, lengths[i], gaps, found.words, lines), file: files[i] }));
  if (lines.length) await mix(found.video, lines, out);
  return { ...rest, lines };
}

export async function describe(video: string, work: string, out: string, names: string[] = []): Promise<Described> {
  return render(await understand(video, work, names), work, out);
}
