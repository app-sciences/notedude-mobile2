// A fake notedude server with sign-in and note tools, plus the account deps that use it (spec §5.1:
// tests never talk to a real server).
import type { Note } from "@/domain/types";
import type { AccountDeps } from "@/store/account";

import { DISCOVERY, SERVER, fakeFetch, memoryStore, serverNote, toolError, toolResult, type Call, type ServerNote } from "./fakeServer";

export const REDIRECT = "exp://192.168.1.5:8081/--/oauth";

export function fakeAccount(initial: ServerNote[] = []) {
  const notes: ServerNote[] = [...initial];
  let serial = 1;
  const tool = (c: Call) => (JSON.parse(c.body) as { id: number; params: { name: string; arguments: Record<string, unknown> } });
  const server = fakeFetch((c) => {
    if (c.url.endsWith("/.well-known/oauth-authorization-server")) return { json: DISCOVERY };
    if (c.url === DISCOVERY.registration_endpoint) return { status: 201, json: { client_id: "client-1" } };
    if (c.url === DISCOVERY.token_endpoint) {
      return { json: { access_token: `at-${serial}`, refresh_token: `rt-${serial++}`, expires_in: 3600 } };
    }
    if (c.url === DISCOVERY.revocation_endpoint) return { json: {} };
    if (c.url === `${SERVER}/mcp`) {
      const { id, params } = tool(c);
      const args = params.arguments;
      switch (params.name) {
        case "list_notes":
          return { json: toolResult(id, { notes }) };
        case "create_note": {
          const created = serverNote(`s${serial++}`, String(args.content), 9_000_000 + serial);
          notes.unshift(created);
          return { json: toolResult(id, { note: created }) };
        }
        case "update_note": {
          const at = notes.findIndex((n) => n.id === args.note_id);
          if (at < 0) return { json: toolError(id, `Note ${String(args.note_id)} was not found.`) };
          notes[at] = { ...notes[at]!, content: String(args.content), updated_at: new Date(9_500_000 + serial++).toISOString() };
          return { json: toolResult(id, { note: notes[at] }) };
        }
        default:
          return { json: toolError(id, `Unknown tool ${params.name}`) };
      }
    }
    return undefined;
  });
  const store = memoryStore();
  const open = jest.fn(async (url: string, redirect: string) => {
    const state = new URL(url).searchParams.get("state");
    return { type: "success" as const, url: `${redirect}?code=code-1&state=${state}` };
  });
  let byte = 0;
  const deps: AccountDeps = {
    server: SERVER,
    redirectUri: () => REDIRECT,
    fetchFn: server.fetchFn,
    open,
    store,
    randomBytes: (n) => Uint8Array.from({ length: n }, () => byte++ % 256),
    sha256: async (s) => new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))),
    now: () => Date.now(),
    deleteAccountFiles: jest.fn(),
  };
  /** The tools the app called on the account, in order. */
  const toolCalls = () => server.calls.filter((c) => c.url === `${SERVER}/mcp`).map((c) => tool(c).params);
  return { deps, store, open, notes, calls: server.calls, toolCalls };
}

export const sampleNote = (id: string, content: string, t: number): Note => ({ id, content, createdAt: t, updatedAt: t, pinned: false });
