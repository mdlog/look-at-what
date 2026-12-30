import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Placement } from "./place.ts";

const run = promisify(execFile);
export type Spoken = Placement & { file: string };

/** Time in the finished video for time `t` in the original, counting pictures held before it. */
export function shifted(t: number, spoken: Placement[]): number {
  return spoken.reduce((sum, s) => (s.mode === "hold" && s.at < t ? sum + s.length : sum), t);
}

/** Builds the ffmpeg filter: cut at each hold, freeze the last frame, lower the original sound under a line. */
export function filterFor(spoken: Spoken[], duration: number): string {
  const holds = spoken.filter((s) => s.mode === "hold").sort((a, b) => a.at - b.at);
  const cuts = [0, ...holds.map((h) => h.at), duration];
  const parts: string[] = [];
  const joined: string[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [from, to] = [cuts[i].toFixed(3), cuts[i + 1].toFixed(3)];
    const wait = holds[i]?.length ?? 0;
    const freeze = wait ? `,tpad=stop_mode=clone:stop_duration=${wait.toFixed(3)}` : "";
    const quiet = wait ? `,apad=pad_dur=${wait.toFixed(3)}` : "";
    parts.push(`[0:v]trim=${from}:${to},setpts=PTS-STARTPTS${freeze}[v${i}]`);
    parts.push(`[1:a]atrim=${from}:${to},asetpts=PTS-STARTPTS${quiet}[a${i}]`);
    joined.push(`[v${i}][a${i}]`);
  }
  parts.push(`${joined.join("")}concat=n=${joined.length}:v=1:a=1[v][base]`);
  const timed = [...spoken].sort((a, b) => a.at - b.at).map((s) => {
    const earlier = spoken.filter((o) => o !== s && (o.at < s.at || (o.at === s.at && o.mode === "hold" && s.mode === "gap")));
    return { ...s, from: s.at + earlier.reduce((sum, o) => (o.mode === "hold" ? sum + o.length : sum), 0) };
  });
  const under = timed.map((s) => `between(t,${s.from.toFixed(3)},${(s.from + s.length).toFixed(3)})`).join("+") || "0";
  parts.push(`[base]volume=0.25:enable='${under}'[low]`);
  timed.forEach((s, i) => {
    const input = 2 + spoken.findIndex((o) => o.file === s.file);
    parts.push(`[${input}:a]aresample=48000,adelay=${Math.round(s.from * 1000)}:all=1[s${i}]`);
  });
  parts.push(`[low]${timed.map((_, i) => `[s${i}]`).join("")}amix=inputs=${timed.length + 1}:duration=first:normalize=0[a]`);
  return parts.join(";");
}

/** Length in seconds, from the file itself. */
export async function lengthOf(file: string): Promise<number> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  return Number(stdout.trim());
}

async function hasSound(file: string): Promise<boolean> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file]);
  return stdout.trim() !== "";
}

/** Writes the described video. A silent original gets a silent track to speak over. */
export async function mix(video: string, spoken: Spoken[], out: string): Promise<void> {
  const duration = await lengthOf(video);
  const sound = (await hasSound(video)) ? ["-i", video] : ["-f", "lavfi", "-t", duration.toFixed(3), "-i", "anullsrc=r=48000:cl=stereo"];
  await run("ffmpeg", [
    "-y", "-v", "error", "-i", video, ...sound, ...spoken.flatMap((s) => ["-i", s.file]),
    "-filter_complex", filterFor(spoken, duration), "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", out,
  ], { maxBuffer: 1 << 24 });
}
