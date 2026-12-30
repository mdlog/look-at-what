/**
 * Makes ready-to-play clips.
 *   node src/prepare.ts <video> <id> <start> <seconds> <year> <source> <title...>
 *   node src/prepare.ts again <id...>     tries once more to answer the moments that were left unanswered
 *   node src/prepare.ts voice <id...>     speaks the lines in clip.json again, after a person corrected them there
 */
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import type { Clip } from "./clips.ts";
import { answer, render, understand, type Understood } from "./describe.ts";
import { check, speak } from "./lines.ts";
import { forget, remember } from "./remember.ts";

const run = promisify(execFile);

async function save(about: Pick<Clip, "id" | "title" | "year" | "source">, found: Understood) {
  const { id, title, year, source } = about;
  const dir = `public/clips/${id}`;
  const done = await render(found, `data/work/${id}`, `data/work/${id}/described.mp4`);
  const lines = await Promise.all(done.lines.map(async (l, i) => {
    const audio = `line-${i}.mp3`;
    await run("ffmpeg", ["-y", "-v", "error", "-i", l.file, "-b:a", "64k", `${dir}/${audio}`]);
    return { template: l.template, phrase: l.phrase, moment: l.moment, end: l.end, proof: l.proof, audio, mode: l.mode, at: l.at, length: l.length };
  }));
  const clip: Clip = { id, title, year, source, silent: done.words.length === 0, duration: done.duration, people: done.people, words: done.words, lines, skipped: done.skipped };
  await writeFile(`${dir}/clip.json`, JSON.stringify(clip, null, 1));
  await remember(done.lines.map((l, i) => ({
    _id: `${id}-${i}`, seen: speak(l.template, done.people), said: l.said, video: id, at: l.moment, year: Number(/\d{4}/.exec(year)?.[0]) || undefined, people: done.people.filter((p) => l.template.includes(`{${p.id}}`)).map((p) => p.looks),
  })));
  await forget(Array.from({ length: 20 }, (_, i) => `${id}-${lines.length + i}`));
  console.log([`${id}: ${lines.length} lines, ${done.skipped.length} left unanswered`,
    ...done.lines.map((l) => `  ${l.moment.toFixed(1)}s ${l.mode} ${l.model} | ${l.template}`),
    ...done.people.map((p) => `  {${p.id}} ${p.looks}`),
    ...done.skipped.map((s) => `  not answered at ${s.at.toFixed(1)}s: ${s.why}`)].join("\n"));
}

async function fresh(video: string, id: string, start: string, seconds: string, year: string, source: string, title: string) {
  const dir = `public/clips/${id}`;
  await mkdir(dir, { recursive: true });
  await run("ffmpeg", ["-y", "-v", "error", "-ss", start, "-t", seconds, "-i", video, "-vf", "scale=-2:480", "-c:v", "libx264", "-crf", "27", "-preset", "slow", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", `${dir}/clip.mp4`]);
  await save({ id, title, year, source }, await understand(`${dir}/clip.mp4`, `data/work/${id}`));
}

/** Good lines stay as they are. Lines that break a rule added later are asked again too. */
async function again(id: string, ask: boolean) {
  const clip = JSON.parse(await readFile(`public/clips/${id}/clip.json`, "utf8")) as Clip;
  const good = clip.lines.filter((l) => check(l.template, clip.people, [], 21).ok);
  const open = [...clip.skipped.map((s) => ({ phrase: s.phrase, start: s.at })), ...clip.lines.filter((l) => !good.includes(l)).map((l) => ({ phrase: l.phrase, start: l.moment }))].sort((a, b) => a.start - b.start);
  const film = { video: `public/clips/${id}/clip.mp4`, duration: clip.duration, words: clip.words, people: clip.people };
  const found = !ask || !open.length ? { answers: [], skipped: clip.skipped } : await answer(film, open.map((o) => ({ ...o, end: o.start, kind: "scene" as const })), `data/work/${id}`);
  const answers = [...good.map((l) => ({ ...l, said: "", model: "kept" })), ...found.answers].sort((a, b) => a.moment - b.moment);
  await save(clip, { ...film, answers, skipped: found.skipped, people: film.people.filter((p) => answers.some((l) => l.template.includes(`{${p.id}}`))) });
}

const [first, ...rest] = process.argv.slice(2);
if (first === "again" || first === "voice") {
  const results = await Promise.allSettled(rest.map((id) => again(id, first === "again")));
  results.forEach((r, i) => { if (r.status === "rejected") console.log(`${rest[i]}: ${(r.reason as Error).message.slice(0, 200)}`); });
} else {
  const [id, start, seconds, year, source, ...title] = rest;
  await fresh(first, id, start, seconds, year, source, title.join(" "));
}
