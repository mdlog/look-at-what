/** One round of work with nobody watching: new videos in, answers out, names read from the family's page. */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { download, folder, items, upload, type BoxFile } from "./box.ts";
import { formatBook, merge, parseBook, type Entry } from "./book.ts";
import { cleanName } from "./clips.ts";
import { render, understand, type Understood } from "./describe.ts";
import { speak } from "./lines.ts";
import { recall, remember } from "./remember.ts";

const DATA = process.env.LOOK_DATA ?? "data";
const PAGE = "Who is who.txt";
const VIDEO = /\.(mp4|mov|m4v|webm|mkv|avi|3gp)$/i;
const A_NIGHT = 5;

type Kept = { file: string; name: string; found: Understood; spokenNames: string };
export type Note = { at: string; text: string };

async function load<T>(file: string, otherwise: T): Promise<T> {
  try { return JSON.parse(await readFile(file, "utf8")) as T; } catch { return otherwise; }
}
const save = (file: string, data: unknown) => writeFile(file, JSON.stringify(data, null, 1));

/** Somebody the family already named, whose description is closest to this one. Only ever a guess. */
async function guess(looks: string, book: Entry[], video: string): Promise<string | undefined> {
  const sure = book.filter((e) => e.sure && e.name && e.video !== video);
  if (!sure.length) return undefined;
  for (const match of await recall(looks, 8)) {
    const entry = sure.find((e) => e.video === match.video && match.slots?.includes(e.person));
    if (entry) return entry.name;
  }
  return undefined;
}

export async function round(): Promise<Note[]> {
  await mkdir(`${DATA}/family`, { recursive: true });
  const notes: Note[] = [];
  const note = (text: string) => { notes.push({ at: new Date().toISOString(), text }); console.log(text); };
  const kept = await load<Kept[]>(`${DATA}/family.json`, []);
  const [inbox, outbox] = [await folder("Look at what - put videos here"), await folder("Look at what - described")];

  const page = (await items(outbox)).find((f) => f.name === PAGE);
  if (page) await download(page, `${DATA}/family/${PAGE}`);
  let book = page ? parseBook(await readFile(`${DATA}/family/${PAGE}`, "utf8")) : [];
  const before = formatBook(book);

  const waiting = (await items(inbox)).filter((f) => f.type === "file" && VIDEO.test(f.name) && !kept.some((k) => k.file === `${f.id}-${f.etag}`));
  for (const file of waiting.slice(0, A_NIGHT)) {
    try { kept.push(await watch(file)); await save(`${DATA}/family.json`, kept); } catch (error) { note(`Could not finish ${file.name}. I will try again next time.`); console.error(error); }
  }

  async function watch(file: BoxFile): Promise<Kept> {
    const work = `${DATA}/family/${file.id}`;
    await rm(work, { recursive: true, force: true });
    await mkdir(work, { recursive: true });
    const video = `${work}/original${/\.\w+$/.exec(file.name)?.[0] ?? ".mp4"}`;
    await download(file, video);
    const found = await understand(video, work, book.flatMap((e) => (e.sure && e.name ? [e.name] : [])));
    await remember(found.answers.map((a, i) => ({ _id: `box-${file.id}-${i}`, seen: speak(a.template, found.people.map((p) => ({ ...p, confirmed: false }))), said: a.said, video: file.name, at: a.moment, people: found.people.map((p) => p.looks), slots: found.people.map((p) => p.id) })));
    const entries = await Promise.all(found.people.map(async (p): Promise<Entry> => {
      const first = found.answers.find((a) => a.template.includes(`{${p.id}}`));
      return { video: file.name, person: p.id, looks: p.looks, at: first?.moment ?? 0, name: cleanName(p.name) ?? (await guess(p.looks, book, file.name)), sure: false };
    }));
    book = merge(book, entries);
    note(`Watched ${file.name}: ${found.answers.length} moments answered, ${found.skipped.length} left unanswered.`);
    return { file: `${file.id}-${file.etag}`, name: file.name, found, spokenNames: "never" };
  }

  for (const video of kept) {
    const people = video.found.people.map((p) => {
      const entry = book.find((e) => e.video === video.name && e.person === p.id);
      const name = entry?.sure ? cleanName(entry.name) : undefined;
      return { ...p, name, confirmed: name !== undefined };
    });
    const names = people.map((p) => p.name ?? "").join("|");
    if (names === video.spokenNames || !video.found.answers.length) continue;
    const work = `${DATA}/family/${video.file.split("-")[0]}`;
    const out = `${work}/described.mp4`;
    await render({ ...video.found, people }, work, out);
    await upload(out, `${video.name.replace(/\.\w+$/, "")} - described.mp4`, outbox);
    const said = people.flatMap((p) => p.name ?? []);
    note(said.length ? `Spoke ${video.name} again, now saying ${said.join(", ")}.` : `Put the described ${video.name} in Box.`);
    video.spokenNames = names;
    await save(`${DATA}/family.json`, kept);
  }

  const after = formatBook(book);
  if (after !== before) {
    await upload(Buffer.from(after), PAGE, outbox);
    const open = book.filter((e) => !e.sure).length;
    if (open) note(`Asked the family who ${open === 1 ? "one person is" : `${open} people are`}.`);
  }
  if (!notes.length) note("Looked in Box. Nothing new.");
  await save(`${DATA}/log.json`, [...(await load<Note[]>(`${DATA}/log.json`, [])), ...notes].slice(-200));
  return notes;
}

if (process.argv[1] === import.meta.filename) await round();
