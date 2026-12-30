/** "Who is who.txt": the one page a family fills in. A name counts only without a question mark. */

export type Entry = { video: string; person: string; looks: string; at: number; name?: string; sure: boolean };

const HEAD = [
  "Who is who",
  "",
  "Write a name after the = sign and save. The next time I look, I say that name in the video.",
  "A name with a ? is only my guess and I never say it. Delete the ? if I am right, or write the right name.",
  "Clear the name to make me stop saying it.",
  "",
];
const LINE = /^(.+?) \| (\w+) \| (.+), (\d+):(\d\d) =(.*)$/;

export function parseBook(text: string): Entry[] {
  return text.split(/\r?\n/).flatMap((row): Entry[] => {
    const hit = LINE.exec(row.trim());
    if (!hit) return [];
    const typed = hit[6].trim();
    const name = typed.replaceAll("?", "").trim();
    return [{ video: hit[1], person: hit[2], looks: hit[3], at: Number(hit[4]) * 60 + Number(hit[5]), name: name || undefined, sure: name !== "" && !typed.includes("?") }];
  });
}

export const formatBook = (entries: Entry[]) =>
  [...HEAD, ...entries.map((e) => `${e.video} | ${e.person} | ${e.looks}, ${Math.floor(e.at / 60)}:${String(Math.floor(e.at % 60)).padStart(2, "0")} = ${e.name ?? ""}${e.name && !e.sure ? "?" : ""}`.trimEnd()), ""].join("\n");

/** Adds people the page does not have yet. What the family wrote always wins. */
export function merge(written: Entry[], found: Entry[]): Entry[] {
  const known = new Set(written.map((e) => `${e.video}|${e.person}`));
  return [...written, ...found.filter((e) => !known.has(`${e.video}|${e.person}`))];
}
