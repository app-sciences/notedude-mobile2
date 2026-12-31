// Reads and writes the account's notes through the notedude server's tools (JSON-RPC over HTTP,
// the MCP "streamable HTTP" transport, which this server answers statelessly with JSON).
import type { Note } from "@/domain/types";

import type { FetchFn } from "./oauth";

/** Where the client gets the sign-in token, and a fresh one when the server refuses it. */
export interface TokenSource {
  access(): Promise<string>;
  /** A new access token; throws if the sign-in can't be renewed. */
  refresh(): Promise<string>;
}

export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolError";
  }
}
/** The note changed in the account since the phone last read it; nothing was written. */
export class ConflictError extends ToolError {}
/** The account doesn't have that note (deleted elsewhere). */
export class NotFoundError extends ToolError {}
/** The sign-in is no longer accepted; the person has to sign in again. */
export class SignedOutError extends Error {
  constructor() {
    super("Your sign-in has ended. Please sign in again.");
    this.name = "SignedOutError";
  }
}

interface ServerNote {
  id: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

/** An account note as the phone keeps it: its id is the account's until the phone gives it another. */
export function fromServer(s: ServerNote): Note {
  const updatedAt = Date.parse(s.updated_at);
  return {
    id: s.id,
    content: s.content,
    createdAt: Date.parse(s.created_at),
    updatedAt,
    pinned: s.pinned,
    remoteId: s.id,
    remoteUpdatedAt: updatedAt,
  };
}

const PAGE = 100;

export class McpClient {
  readonly #server: string;
  readonly #tokens: TokenSource;
  readonly #fetch: FetchFn;
  #nextId = 1;

  constructor(options: { server: string; tokens: TokenSource; fetchFn: FetchFn }) {
    this.#server = options.server;
    this.#tokens = options.tokens;
    this.#fetch = options.fetchFn;
  }

  /** Sends a request with the sign-in, renewed once if the server refuses it. */
  async #send(request: (token: string) => Promise<Response>): Promise<Response> {
    const response = await request(await this.#tokens.access());
    if (response.status !== 401) return response;
    // A refused renewal throws SignedOutError; anything else (offline, busy) passes and is retried later.
    const again = await request(await this.#tokens.refresh());
    if (again.status === 401) throw new SignedOutError();
    return again;
  }

  async #post(token: string, name: string, args: Record<string, unknown>): Promise<Response> {
    return this.#fetch(`${this.#server}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: this.#nextId++, method: "tools/call", params: { name, arguments: args } }),
    });
  }

  /** Calls a tool and returns its structured result. */
  async callTool(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await this.#send((token) => this.#post(token, name, args));
    if (!response.ok) throw new Error(`The notedude server answered ${response.status}.`);
    const body = (await response.json()) as {
      result?: { isError?: boolean; structuredContent?: Record<string, unknown>; content?: { text?: string }[] };
      error?: { message?: string };
    };
    if (body.error) throw new ToolError(body.error.message ?? "The notedude server refused that.");
    const result = body.result ?? {};
    if (result.isError) {
      const message = result.content?.map((c) => c.text ?? "").join(" ").trim() || "The notedude server refused that.";
      if (/changed since you read it/.test(message)) throw new ConflictError(message);
      if (/was not found/.test(message)) throw new NotFoundError(message);
      throw new ToolError(message);
    }
    return result.structuredContent ?? {};
  }

  /** Every note in the account, archived ones included, newest-updated first. */
  async listAllNotes(): Promise<Note[]> {
    const notes: Note[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.callTool("list_notes", {
        limit: PAGE,
        include_archived: true,
        ...(cursor ? { cursor } : {}),
      });
      notes.push(...((page.notes as ServerNote[] | undefined) ?? []).map(fromServer));
      cursor = typeof page.next_cursor === "string" ? page.next_cursor : undefined;
    } while (cursor);
    return notes;
  }

  async getNote(remoteId: string): Promise<Note> {
    return fromServer((await this.callTool("get_note", { note_id: remoteId })).note as ServerNote);
  }

  async createNote(content: string): Promise<Note> {
    return fromServer((await this.callTool("create_note", { content })).note as ServerNote);
  }

  /** Replaces the text, only if the account still has the version from `expectedUpdatedAt`. */
  async updateNote(remoteId: string, content: string, expectedUpdatedAt: number): Promise<Note> {
    const result = await this.callTool("update_note", {
      note_id: remoteId,
      content,
      expected_updated_at: new Date(expectedUpdatedAt).toISOString(),
    });
    return fromServer(result.note as ServerNote);
  }

  /**
   * Deletes the note for good, only if the account still has the version from `expectedUpdatedAt`.
   * A plain request: the server has no tool for it, so that no assistant can delete notes.
   */
  async deleteNote(remoteId: string, expectedUpdatedAt: number): Promise<void> {
    const response = await this.#send((token) =>
      this.#fetch(`${this.#server}/notes/${encodeURIComponent(remoteId)}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ expected_updated_at: new Date(expectedUpdatedAt).toISOString() }),
      }),
    );
    if (response.ok) return;
    const { error } = (await response.json().catch(() => ({}))) as { error?: unknown };
    if (error === "note_not_found") throw new NotFoundError("The note is already gone.");
    if (error === "note_changed") throw new ConflictError("The note changed since you read it.");
    // Any other refusal, such as a server from before it could delete, won't change by asking again.
    if (response.status >= 400 && response.status < 500 && response.status !== 429) {
      throw new ToolError(`The notedude server refused to delete (${response.status}).`);
    }
    throw new Error(`The notedude server answered ${response.status}.`);
  }
}
