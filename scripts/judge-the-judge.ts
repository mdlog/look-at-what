/** Runs the second look over the 53 marked lines and counts what it refuses: node scripts/judge-the-judge.ts */
import { mkdirSync, readFileSync } from "node:fs";
import { areShown, frames } from "../src/see.ts";

type Marked = { id: string; line: string; frames_at: number[]; right: boolean };
const marked = JSON.parse(readFileSync("docs/second-look/lines.json", "utf8")) as Marked[];
const tally = { caught: 0, missed: 0, kept: 0, lost: 0 };
await Promise.all([...Map.groupBy(marked, (m) => m.id.split("#")[0])].map(async ([clip, lines]) => {
  const work = `data/judge/${clip}`;
  mkdirSync(work, { recursive: true });
  const claims = await Promise.all(lines.map(async (l) => {
    const from = l.frames_at[0];
    return { line: l.line, at: from, shots: await frames(`public/clips/${clip}/clip.mp4`, from, l.frames_at.at(-1) ?? from + 3, 6, work) };
  }));
  try {
    const { answer, model } = await areShown(claims);
    lines.forEach((l, i) => {
      const v = answer[i];
      tally[l.right ? (v.shown ? "kept" : "lost") : v.shown ? "missed" : "caught"]++;
      if (!l.right || !v.shown) console.log(`${l.id} ${l.right ? "right" : "WRONG"} ${v.shown ? "passed" : "refused"} [${model}] ${l.line} || ${v.happens} || ${v.wrong}`);
    });
  } catch (error) { console.log(`${clip}: ${(error as Error).message.slice(0, 150)}`); }
}));
console.log(tally);
