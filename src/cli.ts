import { writeFile } from "node:fs/promises";
import { describe } from "./describe.ts";
import { speak } from "./lines.ts";

const [video, out] = process.argv.slice(2);
if (!video || !out) throw new Error("Usage: node src/cli.ts <video> <out.mp4>");
const result = await describe(video, `${out}.work`, out);
await writeFile(`${out}.json`, JSON.stringify(result, null, 2));
for (const l of result.lines) console.log(`${l.moment.toFixed(1)}s "${l.phrase}" -> [${l.mode} at ${l.at.toFixed(1)}s, ${l.length.toFixed(1)}s, ${l.model}] ${speak(l.template, result.people)}`);
for (const s of result.skipped) console.log(`${s.at.toFixed(1)}s "${s.phrase}" -> not answered: ${s.why}`);
