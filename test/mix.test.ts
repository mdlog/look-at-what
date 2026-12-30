import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { lengthOf, mix, shifted } from "../src/mix.ts";

const dir = mkdtempSync(join(tmpdir(), "look-"));
after(() => rmSync(dir, { recursive: true }));
const make = (...args: string[]) => execFileSync("ffmpeg", ["-y", "-v", "error", ...args]);
const tone = (name: string, hz: number, seconds: number) => {
  const file = join(dir, name);
  make("-f", "lavfi", "-i", `sine=frequency=${hz}:duration=${seconds}`, file);
  return file;
};
/** Loudness in dB of one pitch between two times. */
const loud = (file: string, hz: number, from: number, to: number) => {
  const log = execFileSync("sh", ["-c", `ffmpeg -hide_banner -ss ${from} -t ${to - from} -i '${file}' -af "bandpass=f=${hz}:w=60,volumedetect" -f null - 2>&1`]).toString();
  return Number(/mean_volume: (-?[\d.]+)/.exec(log)?.[1]);
};

test("a gap line and a held picture land where they should", async () => {
  const video = join(dir, "in.mp4");
  make("-f", "lavfi", "-i", "testsrc=size=160x120:rate=25:duration=6", "-f", "lavfi", "-i", "sine=frequency=300:duration=6", "-shortest", "-pix_fmt", "yuv420p", video);
  const spoken = [
    { mode: "hold" as const, at: 2, length: 1.5, file: tone("hold.wav", 1500, 1.5) },
    { mode: "gap" as const, at: 4, length: 1, file: tone("gap.wav", 3000, 1) },
  ];
  const out = join(dir, "out.mp4");
  await mix(video, spoken, out);

  assert.ok(Math.abs((await lengthOf(out)) - 7.5) < 0.15);
  assert.equal(shifted(4, spoken), 5.5);
  assert.ok(loud(out, 1500, 2.1, 3.4) > loud(out, 1500, 0.2, 1.8) + 20, "held line is heard during the hold");
  assert.ok(loud(out, 3000, 5.6, 6.4) > loud(out, 3000, 4, 5.3) + 20, "gap line moves later by the length of the hold");
  assert.ok(loud(out, 300, 2.1, 3.4) < loud(out, 300, 0.5, 1.8) - 20, "the original is quiet while the picture is held");
  assert.ok(loud(out, 300, 5.6, 6.4) < loud(out, 300, 0.5, 1.8) - 8, "the original is lowered under a line");
});

test("a silent reel can be described", async () => {
  const video = join(dir, "silent.mp4");
  make("-f", "lavfi", "-i", "testsrc=size=160x120:rate=25:duration=3", "-pix_fmt", "yuv420p", video);
  const out = join(dir, "silent-out.mp4");
  await mix(video, [{ mode: "gap", at: 1, length: 1, file: tone("s.wav", 1500, 1) }], out);
  assert.ok(loud(out, 1500, 1.1, 1.9) > -40);
});
