import { readFile, writeFile } from "node:fs/promises";
import { call, json } from "./gateway.ts";

export type BoxFile = { id: string; name: string; etag: string; size: number; type: string };

export async function items(folder: string): Promise<BoxFile[]> {
  const res = await call("box", `/2.0/folders/${folder}/items?limit=1000&fields=id,name,etag,size,type`);
  return ((await res.json()) as { entries: BoxFile[] }).entries;
}

/** The id of a folder at the top of the account, made if it is missing. */
export async function folder(name: string): Promise<string> {
  const found = (await items("0")).find((i) => i.type === "folder" && i.name === name);
  if (found) return found.id;
  return ((await (await call("box", "/2.0/folders", json({ name, parent: { id: "0" } }))).json()) as { id: string }).id;
}

const PIECE = 48 * 1024 * 1024;

/** The gateway sends at most 64 MiB at once, so long videos come in pieces. */
export async function download(file: BoxFile, to: string): Promise<void> {
  const parts: Buffer[] = [];
  for (let from = 0; from < file.size; from += PIECE) {
    const headers = { Range: `bytes=${from}-${Math.min(from + PIECE, file.size) - 1}` };
    parts.push(Buffer.from(await (await call("box", `/2.0/files/${file.id}/content`, { headers }, { timeout: 180_000 })).arrayBuffer()));
  }
  await writeFile(to, Buffer.concat(parts));
}

/** Puts a file in a folder, as a new version when that name is already there. */
export async function upload(from: string | Buffer, name: string, parent: string): Promise<void> {
  const old = (await items(parent)).find((i) => i.type === "file" && i.name === name);
  const form = new FormData();
  form.set("attributes", JSON.stringify(old ? { name } : { name, parent: { id: parent } }));
  form.set("file", new Blob([new Uint8Array(typeof from === "string" ? await readFile(from) : from)]), name);
  await call("box", old ? `/upload/files/${old.id}/content` : "/upload/files/content", { method: "POST", body: form }, { timeout: 180_000 });
}
