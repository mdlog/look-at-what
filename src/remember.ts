import { call, json } from "./gateway.ts";

const INDEX = "/indexes/look-moments/namespaces/family/documents";
const VERSION = { "X-Pinecone-Api-Version": "2026-10" };

/** One described moment. Pictures and faces stay on the Sprite: only words are stored. */
export type Memory = { _id: string; seen: string; said: string; video: string; at: number; year?: number; people: string[]; slots?: string[] };

export async function remember(memories: Memory[]): Promise<void> {
  for (let i = 0; i < memories.length; i += 90) {
    await call("pinecone", `${INDEX}/upsert`, json({ documents: memories.slice(i, i + 90) }, VERSION));
  }
}

/** Removes moments whose line was taken back, so a search cannot find them any more. */
export async function forget(ids: string[]): Promise<void> {
  await call("pinecone", `${INDEX}/delete`, json({ ids }, VERSION));
}

/** Finds moments by meaning and by exact words together, so "Pam" and "the sea" both work. */
export async function recall(query: string, topK = 5): Promise<(Memory & { _score?: number })[]> {
  const res = await call("pinecone", `${INDEX}/search`, json({
    top_k: topK,
    score_by: [{ type: "embed", fields: ["seen"], query }, { type: "text", fields: ["seen", "said"], query }],
    fusion: { type: "rrf" },
    include_fields: ["seen", "said", "video", "at", "year", "people", "slots"],
  }, VERSION));
  return ((await res.json()) as { matches: (Memory & { _score?: number })[] }).matches;
}
