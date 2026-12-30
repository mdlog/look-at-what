import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { call, json } from "./gateway.ts";
import { lengthOf } from "./mix.ts";
import type { Word } from "./moments.ts";

const run = promisify(execFile);
const VOICE = "aura-2-thalia-en";

type Listened = { results: { channels: { alternatives: { words: { word: string; punctuated_word?: string; start: number; end: number; speaker?: number }[] }[] }[] } };

/** Every word in the video with its times. An empty list for a silent film. */
export async function listen(video: string, work: string): Promise<Word[]> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", video]);
  if (!stdout.trim()) return [];
  const sound = `${work}/sound.flac`;
  await run("ffmpeg", ["-y", "-v", "error", "-i", video, "-vn", "-ac", "1", "-ar", "16000", sound]);
  const res = await call("deepgram", "/v1/listen?model=nova-3&smart_format=true&diarize=true", {
    method: "POST", headers: { "Content-Type": "audio/flac" }, body: await readFile(sound),
  }, { timeout: 120_000 });
  const heard = (await res.json()) as Listened;
  const words = heard.results.channels[0]?.alternatives[0]?.words ?? [];
  return words.map((w) => ({ text: w.punctuated_word ?? w.word, start: w.start, end: w.end, speaker: w.speaker }));
}

/** Speaks a line into a .wav or .mp3 file and returns its real length, which decides where it goes. */
export async function voice(text: string, file: string): Promise<number> {
  const format = file.endsWith(".mp3") ? "encoding=mp3&bit_rate=48000" : "encoding=linear16&container=wav&sample_rate=48000";
  const res = await call("deepgram", `/v1/speak?model=${VOICE}&${format}`, json({ text }));
  await writeFile(file, Buffer.from(await res.arrayBuffer()));
  return lengthOf(file);
}
