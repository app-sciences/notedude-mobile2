// A fake notedude server for tests (spec §5.1: tests never talk to a real server).
export interface Call {
  readonly url: string;
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body: string;
}

type Handler = (call: Call) => { status?: number; json: unknown } | undefined;

export const SERVER = "https://notedude.test";

/** A fetch that answers from `handler` and records every call. */
export function fakeFetch(handler: Handler) {
  const calls: Call[] = [];
  const fetchFn = async (input: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
    const call: Call = { url: input, method: init.method ?? "GET", headers: init.headers ?? {}, body: init.body ?? "" };
    calls.push(call);
    const answer = handler(call);
    if (!answer) return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
    return new Response(JSON.stringify(answer.json), {
      status: answer.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetchFn, calls };
}

export const DISCOVERY = {
  issuer: SERVER,
  authorization_endpoint: `${SERVER}/oauth/authorize`,
  token_endpoint: `${SERVER}/oauth/token`,
  registration_endpoint: `${SERVER}/oauth/register`,
  revocation_endpoint: `${SERVER}/oauth/revoke`,
};

export interface ServerNote {
  id: string;
  content: string;
  title?: string;
  pinned?: boolean;
  tag_pinned?: boolean;
  created_at: string;
  updated_at: string;
  tags?: string[];
  has_audio?: boolean;
}

export const serverNote = (id: string, content: string, updatedMs: number, createdMs = updatedMs): ServerNote => ({
  id,
  content,
  title: content.split("\n")[0] ?? "",
  pinned: false,
  tag_pinned: false,
  created_at: new Date(createdMs).toISOString(),
  updated_at: new Date(updatedMs).toISOString(),
  tags: [],
  has_audio: false,
});

/** A JSON-RPC tool result as the MCP server sends it. */
export const toolResult = (id: unknown, structuredContent: unknown) => ({
  jsonrpc: "2.0",
  id,
  result: { content: [{ type: "text", text: JSON.stringify(structuredContent) }], structuredContent },
});

export const toolError = (id: unknown, text: string) => ({
  jsonrpc: "2.0",
  id,
  result: { isError: true, content: [{ type: "text", text }] },
});

/** A secret store in memory, standing in for the Keychain. */
export function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: async (key: string) => data.get(key) ?? null,
    set: async (key: string, value: string) => {
      data.set(key, value);
    },
    remove: async (key: string) => {
      data.delete(key);
    },
  };
}
