/** Runs the second look over finished clips and compares it with lines a person marked wrong: node scripts/judge-the-judge.ts */
import { mkdirSync, readFileSync } from "node:fs";
import { loadClips } from "../src/clips.ts";
import { speak } from "../src/lines.ts";
import { areShown, frames } from "../src/see.ts";

const wrong = new Set(readFileSync("docs/second-look/wrong-lines.txt", "utf8").split("\n").map((l) => l.split(/\s+/)[0]).filter(Boolean));
const tally = { caught: 0, missed: 0, kept: 0, lost: 0 };
await Promise.all((await loadClips("public/clips")).map(async (clip) => {
  const work = `data/judge/${clip.id}`;
  mkdirSync(work, { recursive: true });
  const claims = await Promise.all(clip.lines.map(async (l) => ({ line: speak(l.template, clip.people), at: l.end, shots: await frames(`public/clips/${clip.id}/clip.mp4`, l.proof[0] ?? l.moment, l.proof.at(-1) ?? l.moment + 3, 6, work) })));
  try {
    const { answer, model } = await areShown(claims);
    clip.lines.forEach((_, i) => {
      const id = `${clip.id}#${i}`;
      const v = answer.find((a) => a.moment === i);
      const bad = wrong.has(id);
      const refused = !v?.shown;
      tally[bad ? (refused ? "caught" : "missed") : refused ? "lost" : "kept"]++;
      if (bad || refused) console.log(`${id} ${bad ? "WRONG" : "right"} ${refused ? "refused" : "passed"} [${model}] ${claims[i].line} || ${v?.happens} || ${v?.wrong}`);
    });
  } catch (error) { console.log(`${clip.id}: ${(error as Error).message.slice(0, 150)}`); }
}));
console.log(tally);
