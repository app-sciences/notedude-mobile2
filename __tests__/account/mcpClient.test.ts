import { ConflictError, McpClient, NotFoundError, SignedOutError, ToolError } from "@/account/mcpClient";

import { SERVER, fakeFetch, serverNote, toolError, toolResult, type Call } from "../../jest/fakeServer";

const rpc = (c: Call) => JSON.parse(c.body) as { id: number; method: string; params: { name: string; arguments: Record<string, unknown> } };

function tokens(initial = "at") {
  let current = initial;
  return {
    refreshes: 0,
    access: async () => current,
    async refresh() {
      this.refreshes += 1;
      current = `${initial}-${this.refreshes}`;
      return current;
    },
  };
}

describe("talking to the notedude server (spec §5.1)", () => {
  it("calls a tool with the sign-in token, as JSON-RPC over HTTP", async () => {
    const { fetchFn, calls } = fakeFetch((c) => ({ json: toolResult(rpc(c).id, { notes: [] }) }));
    const client = new McpClient({ server: SERVER, tokens: tokens(), fetchFn });
    await client.listAllNotes();
    expect(calls[0]!.url).toBe(`${SERVER}/mcp`);
    expect(calls[0]!.method).toBe("POST");
    expect(calls[0]!.headers).toMatchObject({
      authorization: "Bearer at",
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    });
    expect(rpc(calls[0]!)).toMatchObject({
      jsonrpc: "2.0",
      method: "tools/call",
      params: { name: "list_notes", arguments: { limit: 100, include_archived: true } },
    });
  });

  it("reads every note, 100 at a time, following the cursor", async () => {
    const pages: Record<string, { notes: unknown[]; next_cursor?: string }> = {
      start: { notes: [serverNote("b", "B", 2000)], next_cursor: "c1" },
      c1: { notes: [serverNote("a", "A\n#work", 1000, 500)] },
    };
    const { fetchFn, calls } = fakeFetch((c) => {
      const cursor = (rpc(c).params.arguments.cursor as string | undefined) ?? "start";
      return { json: toolResult(rpc(c).id, pages[cursor]) };
    });
    const notes = await new McpClient({ server: SERVER, tokens: tokens(), fetchFn }).listAllNotes();
    expect(calls).toHaveLength(2);
    expect(rpc(calls[1]!).params.arguments).toMatchObject({ cursor: "c1" });
    expect(notes).toEqual([
      { id: "b", content: "B", createdAt: 2000, updatedAt: 2000, pinned: false, remoteId: "b", remoteUpdatedAt: 2000 },
      { id: "a", content: "A\n#work", createdAt: 500, updatedAt: 1000, pinned: false, remoteId: "a", remoteUpdatedAt: 1000 },
    ]);
  });

  it("refreshes the sign-in once when the token has expired, then retries", async () => {
    const auth = tokens();
    const { fetchFn, calls } = fakeFetch((c) =>
      c.headers.authorization === "Bearer at" ? { status: 401, json: { error: "invalid_token" } } : { json: toolResult(rpc(c).id, { notes: [] }) },
    );
    await new McpClient({ server: SERVER, tokens: auth, fetchFn }).listAllNotes();
    expect(auth.refreshes).toBe(1);
    expect(calls.map((c) => c.headers.authorization)).toEqual(["Bearer at", "Bearer at-1"]);
  });

  it("reports being signed out when even a fresh token is refused", async () => {
    const { fetchFn } = fakeFetch(() => ({ status: 401, json: { error: "invalid_token" } }));
    await expect(new McpClient({ server: SERVER, tokens: tokens(), fetchFn }).listAllNotes()).rejects.toBeInstanceOf(SignedOutError);
  });

  it("passes on a renewal that failed for another reason, without ending the sign-in", async () => {
    const busy = { access: async () => "at", refresh: async () => Promise.reject(new TypeError("Network request failed")) };
    const { fetchFn } = fakeFetch(() => ({ status: 401, json: { error: "invalid_token" } }));
    const error = await new McpClient({ server: SERVER, tokens: busy, fetchFn }).listAllNotes().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TypeError);
  });

  it("creates a note and returns it as the server stored it", async () => {
    const { fetchFn, calls } = fakeFetch((c) => ({ json: toolResult(rpc(c).id, { note: serverNote("n1", "Hello\n#work", 3000) }) }));
    const note = await new McpClient({ server: SERVER, tokens: tokens(), fetchFn }).createNote("Hello\n#work");
    expect(rpc(calls[0]!).params).toEqual({ name: "create_note", arguments: { content: "Hello\n#work" } });
    expect(note).toEqual({
      id: "n1", content: "Hello\n#work", createdAt: 3000, updatedAt: 3000, pinned: false, remoteId: "n1", remoteUpdatedAt: 3000,
    });
  });

  it("updates a note only if nobody changed it since the phone read it", async () => {
    const { fetchFn, calls } = fakeFetch((c) => ({ json: toolResult(rpc(c).id, { note: serverNote("n1", "New", 5000, 1000) }) }));
    const note = await new McpClient({ server: SERVER, tokens: tokens(), fetchFn }).updateNote("n1", "New", 4000);
    expect(rpc(calls[0]!).params).toEqual({
      name: "update_note",
      arguments: { note_id: "n1", content: "New", expected_updated_at: new Date(4000).toISOString() },
    });
    expect(note.updatedAt).toBe(5000);
  });

  it("tells a conflict apart from other refusals", async () => {
    const conflict = fakeFetch((c) => ({
      json: toolError(rpc(c).id, "Note n1 changed since you read it (updated_at is now 2026-12-22T00:00:00.000Z). Read it again with get_note and re-apply your change."),
    }));
    await expect(new McpClient({ server: SERVER, tokens: tokens(), fetchFn: conflict.fetchFn }).updateNote("n1", "x", 1)).rejects.toBeInstanceOf(ConflictError);
    const other = fakeFetch((c) => ({ json: toolError(rpc(c).id, "A note may contain at most 100000 characters, including tags.") }));
    const error = await new McpClient({ server: SERVER, tokens: tokens(), fetchFn: other.fetchFn }).updateNote("n1", "x", 1).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ToolError);
    expect(error).not.toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("A note may contain at most 100000 characters, including tags.");
  });

  it("reads one note", async () => {
    const { fetchFn, calls } = fakeFetch((c) => ({ json: toolResult(rpc(c).id, { note: serverNote("n1", "Now", 9000, 1000) }) }));
    expect((await new McpClient({ server: SERVER, tokens: tokens(), fetchFn }).getNote("n1")).content).toBe("Now");
    expect(rpc(calls[0]!).params).toEqual({ name: "get_note", arguments: { note_id: "n1" } });
  });
});

describe("deleting a note", () => {
  const client = (answer: { status?: number; json: unknown } | undefined) => {
    const server = fakeFetch(() => answer);
    const tokens = { access: async () => "at", refresh: async () => "at-2" };
    return { calls: server.calls, client: new McpClient({ server: SERVER, tokens, fetchFn: server.fetchFn }) };
  };

  it("asks the server to delete the version that was read", async () => {
    const { calls, client: c } = client({ json: { deleted: true } });
    await c.deleteNote("n 1", 5000);
    expect(calls[0]).toMatchObject({ method: "DELETE", url: `${SERVER}/notes/n%201` });
    expect(JSON.parse(calls[0]!.body)).toEqual({ expected_updated_at: new Date(5000).toISOString() });
  });

  it.each([
    [404, "note_not_found", NotFoundError],
    [409, "note_changed", ConflictError],
    [404, "not_found", ToolError],
    [401, "unauthorized", SignedOutError],
  ])("tells %i %s apart", async (status, error, type) => {
    const failure = await client({ status, json: { error } }).client.deleteNote("n1", 5000).catch((e: unknown) => e);
    expect((failure as Error).constructor).toBe(type);
  });

  it.each([429, 500])("leaves a %i to be tried again", async (status) => {
    const failure = await client({ status, json: {} }).client.deleteNote("n1", 5000).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(ToolError);
  });
});
