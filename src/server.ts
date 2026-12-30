import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { cleanName, linesAbout, loadClips, placeAll, textsOf, type Clip, type Relative } from "./clips.ts";
import { openGuesses, type Guess } from "./guesses.ts";
import { voice } from "./hear.ts";
import { lengthOf } from "./mix.ts";
import { recall } from "./remember.ts";

const PUBLIC = resolve("public");
const VOICES = resolve(process.env.LOOK_DATA ?? "data", "voices");
const PORT = Number(process.env.PORT ?? 8080);
const NEW_VOICES_A_DAY = 1500;
const ASKS_A_MINUTE = 12;

await mkdir(VOICES, { recursive: true });
const clips = await loadClips(join(PUBLIC, "clips"));
const relatives = JSON.parse(await readFile(join(PUBLIC, "clips", "family.json"), "utf8")) as Relative[];

const guess = JSON.parse(await readFile(join(PUBLIC, "clips", "guess.json"), "utf8")) as Guess;
const guesses = await openGuesses(resolve(process.env.LOOK_DATA ?? "data", "guesses.json"), guess);

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".jpg": "image/jpeg" };

class Refused extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const AT_ONCE = 8;
let busy = 0;
const queue: (() => void)[] = [];
/** A name can change twenty lines at once. A few at a time keeps the connector responsive for other visitors. */
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (busy >= AT_ONCE) await new Promise<void>((go) => queue.push(go));
  busy++;
  try { return await work(); } finally { busy--; queue.shift()?.(); }
}

let day = "";
let made = 0;
const pending = new Map<string, Promise<number>>();
/** Speaks a sentence once and keeps it. The same words never cost twice. */
async function spoken(text: string): Promise<{ audio: string; length: number }> {
  const name = `${createHash("sha256").update(text).digest("hex").slice(0, 24)}.mp3`;
  const file = join(VOICES, name);
  if (existsSync(file)) return { audio: `/voices/${name}`, length: await (pending.get(name) ?? lengthOf(file)) };
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; made = 0; }
  if (!pending.has(name)) {
    if (made >= NEW_VOICES_A_DAY) throw new Refused(429, "The voice has said all it can for today. The prepared clips still play.");
    made++;
    pending.set(name, inTurn(async () => {
      const draft = `${file.slice(0, -4)}.draft.mp3`;
      const length = await voice(text, draft);
      await rename(draft, file);
      return length;
    }).finally(() => pending.delete(name)));
  }
  return { audio: `/voices/${name}`, length: await pending.get(name)! };
}

/** Says a new name in every video where the family linked that person. Nothing is stored for other visitors. */
async function nameEverywhere(names: Record<string, string>, relative: Relative) {
  const changed = await Promise.all(clips.map(async (clip: Clip) => {
    const about = linesAbout(clip, relative);
    if (!about.length) return undefined;
    const texts = textsOf(clip, relatives, names);
    const lengths = clip.lines.map((l) => l.length);
    const audio = clip.lines.map((l) => `/clips/${clip.id}/${l.audio}`);
    await Promise.all(about.map(async (i) => {
      const said = await spoken(texts[i]);
      lengths[i] = said.length;
      audio[i] = said.audio;
    }));
    const placed = placeAll(clip, lengths);
    return { clip: clip.id, changed: about, lines: clip.lines.map((l, i) => ({ text: texts[i], audio: audio[i], ...placed[i] })) };
  }));
  return changed.filter((c) => c !== undefined);
}

const asks = new Map<string, number[]>();
function limit(req: IncomingMessage): void {
  const who = String(req.headers["fly-client-ip"] ?? req.socket.remoteAddress);
  const recent = (asks.get(who) ?? []).filter((t) => t > Date.now() - 60_000);
  if (recent.length >= ASKS_A_MINUTE) throw new Refused(429, "That is a lot in one minute. Wait a little and try again.");
  asks.set(who, [...recent, Date.now()]);
  if (asks.size > 5000) asks.clear();
}

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 4000) throw new Refused(413, "Too long.");
  }
  try { return JSON.parse(text) as Record<string, unknown>; } catch { throw new Refused(400, "Not readable."); }
}

const send = (res: ServerResponse, status: number, data: unknown) => {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(data));
};

async function file(req: IncomingMessage, res: ServerResponse, root: string, path: string): Promise<void> {
  const target = normalize(join(root, path));
  if (target !== root && !target.startsWith(root + sep)) throw new Refused(404, "Not found.");
  const info = await stat(target).catch(() => undefined);
  if (!info?.isFile()) throw new Refused(404, "Not found.");
  const type = TYPES[extname(target)] ?? "application/octet-stream";
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": /html|css|javascript|json/.test(type) ? "no-cache" : "public, max-age=86400", "X-Content-Type-Options": "nosniff" };
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
  if (range) {
    const from = Number(range[1]);
    const to = range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
    if (from > to) { res.writeHead(416, { "Content-Range": `bytes */${info.size}` }).end(); return; }
    res.writeHead(206, { ...headers, "Content-Range": `bytes ${from}-${to}/${info.size}`, "Content-Length": to - from + 1 });
    createReadStream(target, { start: from, end: to }).pipe(res);
    return;
  }
  res.writeHead(200, { ...headers, "Content-Length": info.size });
  if (req.method === "HEAD") res.end(); else createReadStream(target).pipe(res);
}

const clipList = () => ({
  guess,
  relatives: relatives.map((r) => ({ id: r.id, hint: r.hint, clips: Object.keys(r.links) })),
  clips: clips.map((c) => {
    const texts = textsOf(c, relatives, {});
    return { ...c, video: `/clips/${c.id}/clip.mp4`, lines: c.lines.map((l, i) => ({ ...l, text: texts[i], audio: `/clips/${c.id}/${l.audio}` })) };
  }),
});

async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://local");
  const path = decodeURIComponent(url.pathname);
  if (path === "/api/clips") return send(res, 200, clipList());
  if (path === "/api/name" && req.method === "POST") {
    limit(req);
    const input = await body(req);
    const relative = relatives.find((r) => r.id === input.who);
    const name = cleanName(input.name);
    if (!relative) throw new Refused(400, "Choose who you are naming.");
    if (!name) throw new Refused(400, "Use letters only, up to 24 of them.");
    return send(res, 200, { name, videos: await nameEverywhere({ [relative.id]: name }, relative) });
  }
  if (path === "/api/guess" && req.method === "POST") {
    limit(req);
    const count = await guesses.add((await body(req)).choice);
    if (!count) throw new Refused(400, "Choose one of the answers.");
    return send(res, 200, count);
  }
  if (path === "/api/ask") {
    limit(req);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
    if (!q) throw new Refused(400, "Type what you want to find.");
    const found = await recall(q, 4);
    return send(res, 200, { found: found.map((f) => ({ clip: f.video, at: f.at, seen: f.seen })) });
  }
  if (path === "/api/log") {
    const notes = JSON.parse(await readFile(join(process.env.LOOK_DATA ?? "data", "log.json"), "utf8").catch(() => "[]")) as { at: string; text: string }[];
    return send(res, 200, { notes: notes.slice(-12).reverse() });
  }
  if (req.method !== "GET" && req.method !== "HEAD") throw new Refused(405, "Not allowed.");
  if (path.startsWith("/voices/")) return file(req, res, VOICES, path.slice(8));
  return file(req, res, PUBLIC, path === "/" ? "index.html" : path.slice(1));
}

/** Writes a copy that needs no server: every clip, plus one name already spoken everywhere. */
async function exportTo(dir: string, name: string): Promise<void> {
  await cp(PUBLIC, dir, { recursive: true });
  await writeFile(join(dir, "clips.json"), JSON.stringify(clipList()));
  const [relative] = relatives;
  if (!relative) return;
  const videos = await nameEverywhere({ [relative.id]: name }, relative);
  await mkdir(join(dir, "voices"), { recursive: true });
  for (const { lines } of videos) for (const { audio } of lines) if (audio.startsWith("/voices/")) await cp(join(VOICES, audio.slice(8)), join(dir, audio));
  await writeFile(join(dir, "name.json"), JSON.stringify({ name, videos }));
}

if (process.argv[2] === "export") {
  await exportTo(resolve(process.argv[3] ?? "dist"), process.argv[4] ?? "R.B.");
  process.exit(0);
}

createServer((req, res) => {
  route(req, res).catch((error: unknown) => {
    const refused = error instanceof Refused;
    if (!refused) console.error(error);
    if (res.headersSent) res.destroy();
    else send(res, refused ? error.status : 502, { error: refused ? error.message : "The voice did not answer. Try again in a minute." });
  });
}).listen(PORT, () => console.log(`Look at What? on ${PORT}, ${clips.length} clips`));
