import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
export type Provider = "gemini" | "deepgram" | "pinecone" | "box";

let known: Promise<Map<string, string>> | undefined;

async function connectors(): Promise<Map<string, string>> {
  const { stdout } = await run("sprite-env", ["connectors", "list"]);
  const { connections } = JSON.parse(stdout.slice(stdout.indexOf("{"))) as { connections: { provider: string; id: string }[] };
  return new Map(connections.map((c) => [c.provider, c.id]));
}

/** Base address of a connector. The Sprite holds no keys: the gateway adds them outside. The list is asked for once, even by many callers. */
async function base(provider: Provider): Promise<string> {
  known ??= connectors().catch((error: unknown) => { known = undefined; throw error; });
  const id = (await known).get(provider);
  if (!id) throw new Error(`No ${provider} connector is allowed for this Sprite`);
  return `http://sprite.internal/v1/gateway/${provider}/${id}`;
}

export class GatewayError extends Error {
  status: number;
  constructor(provider: Provider, status: number, body: string) {
    super(`${provider} answered ${status}: ${body.slice(0, 300)}`);
    this.status = status;
  }
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** One request through a connector. Tries again when the service is busy, not when we were wrong. */
export async function call(provider: Provider, path: string, init: RequestInit = {}, { tries = 3, timeout = 60_000 } = {}): Promise<Response> {
  const url = (await base(provider)) + path;
  for (let attempt = 1; ; attempt++) {
    let failure: Error;
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
      if (res.ok) return res;
      failure = new GatewayError(provider, res.status, await res.text());
      if (res.status < 500 && res.status !== 429) throw failure;
    } catch (error) {
      if (error instanceof GatewayError && error.status < 500 && error.status !== 429) throw error;
      failure = error as Error;
    }
    if (attempt >= tries) throw failure;
    await pause(1500 * 2 ** (attempt - 1));
  }
}

export const json = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});
