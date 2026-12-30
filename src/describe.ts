import { mkdir } from "node:fs/promises";
import { listen, voice } from "./hear.ts";
import { check, speak, type Person } from "./lines.ts";
import { lengthOf, mix, type Spoken } from "./mix.ts";
import { findGaps, findMoments, sceneMoments, type Moment, type Word } from "./moments.ts";
import { place, wordBudget } from "./place.ts";
import { areShown, cuts, frames, withinShot, whatAreThose, type Question } from "./see.ts";

export type Line = Spoken & { template: string; phrase: string; said: string; moment: number; end: number; proof: number[]; model: string };
export type Described = { video: string; duration: number; words: Word[]; people: Person[]; lines: Line[]; skipped: { phrase: string; at: number; why: string }[] };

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

/** Answers every "look at that!" in one video. A moment with no provable answer stays unanswered. */
export async function describe(video: string, work: string, out: string, names: string[] = []): Promise<Described> {
  await mkdir(work, { recursive: true });
  const [duration, words, cutTimes] = await Promise.all([lengthOf(video), listen(video, work), cuts(video)]);
  const gaps = findGaps(words, duration);
  const result: Described = { video, duration, words, people: [], lines: [], skipped: [] };

  const moments = words.length ? findMoments(words) : sceneMoments(cutTimes, duration);
  const waiting: Open[] = await Promise.all(moments.map(async (moment) => {
    const shot = withinShot(Math.max(0, moment.start - 1), Math.min(duration - 0.1, moment.end + 3), moment.end, cutTimes);
    return {
    moment,
    phrase: moment.phrase,
    at: moment.end,
    speech: around(words, moment),
    budget: moment.kind === "scene" ? SCENE_LINE : budgetFor(moment, gaps),
    shots: await frames(video, shot.from, shot.to, 6, work),
  }; }));

  const ready: { q: Open; template: string; proof: number[]; model: string }[] = [];
  for (let from = 0; from < waiting.length; from += TOGETHER) {
  let open = waiting.slice(from, from + TOGETHER);
  for (let round = 0; round < 2 && open.length; round++) {
    const { answer, model } = await whatAreThose(open, result.people);
    const hopeful: typeof ready = [];
    const again = new Map<Open, string>(open.map((q) => [q, q.complaint ?? "no answer"]));
    for (const seen of answer) {
      const q = open[seen.moment];
      if (!q) continue;
      for (const p of seen.people) if (!result.people.some((k) => k.id === p.id)) result.people.push({ ...p, confirmed: false });
      const person = result.people.find((p) => p.id === seen.heardName?.id);
      if (person && !person.name) person.name = seen.heardName?.name;
      const heard = result.people.flatMap((p) => (p.name ? [p.name] : []));
      const rules = check(seen.line, result.people, [...names, ...heard], LONGEST_LINE);
      if (rules.ok) hopeful.push({ q, template: seen.line, proof: seen.frames.flatMap((f) => (q.shots[f] ? [q.shots[f].at] : [])), model });
      else again.set(q, rules.why);
    }
    if (hopeful.length) {
      const unnamed = result.people.map((p) => ({ ...p, confirmed: false }));
      const second = await areShown(hopeful.map((h) => ({ line: speak(h.template, unnamed), shots: h.q.shots, at: h.q.at })));
      hopeful.forEach((h, i) => {
        const verdict = second.answer.find((v) => v.moment === i);
        if (verdict?.shown) { ready.push(h); again.delete(h.q); } else again.set(h.q, verdict?.wrong ?? "not confirmed");
      });
    }
    open = [...again].map(([q, complaint]) => ({ ...q, complaint }));
  }
  result.skipped.push(...open.map((q) => ({ phrase: q.phrase, at: q.moment.start, why: q.complaint ?? "no answer" })));
  }

  ready.sort((a, b) => a.q.moment.start - b.q.moment.start);
  const lengths = await Promise.all(ready.map((r, i) => voice(speak(r.template, result.people), `${work}/line-${i}.wav`)));
  ready.forEach((r, i) => result.lines.push({
    ...place(r.q.moment, lengths[i], gaps, words, result.lines),
    file: `${work}/line-${i}.wav`, template: r.template, phrase: r.q.phrase, said: r.q.speech, moment: r.q.moment.start, end: r.q.moment.end, proof: r.proof, model: r.model,
  }));
  result.people = result.people.filter((p) => result.lines.some((l) => l.template.includes(`{${p.id}}`)));
  if (result.lines.length) await mix(video, result.lines, out);
  return result;
}
