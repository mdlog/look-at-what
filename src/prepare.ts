/** Makes one ready-to-play clip: node src/prepare.ts <video> <id> <start> <seconds> <year> <source> <title...> */
import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import type { Clip } from "./clips.ts";
import { describe } from "./describe.ts";
import { speak } from "./lines.ts";
import { remember } from "./remember.ts";

const run = promisify(execFile);
const [video, id, start, seconds, year, source, ...title] = process.argv.slice(2);
const dir = `public/clips/${id}`;
await mkdir(dir, { recursive: true });
await run("ffmpeg", ["-y", "-v", "error", "-ss", start, "-t", seconds, "-i", video, "-vf", "scale=-2:480", "-c:v", "libx264", "-crf", "27", "-preset", "slow", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", `${dir}/clip.mp4`]);

const work = `data/work/${id}`;
await mkdir(work, { recursive: true });
const found = await describe(`${dir}/clip.mp4`, work, `data/work/${id}/described.mp4`);
const lines = await Promise.all(found.lines.map(async (l, i) => {
  const audio = `line-${i}.mp3`;
  await run("ffmpeg", ["-y", "-v", "error", "-i", l.file, "-b:a", "64k", `${dir}/${audio}`]);
  return { template: l.template, phrase: l.phrase, moment: l.moment, end: l.end, proof: l.proof, audio, mode: l.mode, at: l.at, length: l.length };
}));
const clip: Clip = { id, title: title.join(" "), year, source, silent: found.words.length === 0, duration: found.duration, people: found.people, words: found.words, lines, skipped: found.skipped };
await writeFile(`${dir}/clip.json`, JSON.stringify(clip, null, 1));
await remember(found.lines.map((l, i) => ({
  _id: `${id}-${i}`, seen: speak(l.template, found.people), said: l.said, video: id, at: l.moment, year: Number(/\d{4}/.exec(year)?.[0]) || undefined, people: found.people.filter((p) => l.template.includes(`{${p.id}}`)).map((p) => p.looks),
})));
console.log(`${id}: ${lines.length} lines, ${found.skipped.length} left unanswered`);
for (const l of found.lines) console.log(`  ${l.moment.toFixed(1)}s ${l.mode} ${l.model} | ${l.template}`);
for (const p of found.people) console.log(`  {${p.id}} ${p.looks}`);
for (const s of found.skipped) console.log(`  not answered at ${s.at.toFixed(1)}s: ${s.why}`);
