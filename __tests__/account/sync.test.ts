import {
  readyToCreate, afterSend, forget, markCreated, markEdited, mergeServerNotes, phoneCopy, type Op } from "@/account/sync";
import type { Note } from "@/domain/types";

const note = (id: string, content: string, extra: Partial<Note> = {}): Note => ({
  id, content, createdAt: 1, updatedAt: 1, pinned: false, ...extra,
});

describe("outbox (spec §5.1)", () => {
  it("queues a new note once, and an edit to it stays part of creating it", () => {
    let ops: Op[] = [];
    ops = markCreated(ops, "local-1");
    ops = markEdited(ops, "local-1");
    ops = markCreated(ops, "local-1");
    expect(ops).toEqual([{ kind: "create", id: "local-1" }]);
  });

  it("queues edits to a note once, in order", () => {
    let ops: Op[] = [];
    ops = markEdited(ops, "a");
    ops = markEdited(ops, "b");
    ops = markEdited(ops, "a");
    expect(ops).toEqual([{ kind: "update", id: "a" }, { kind: "update", id: "b" }]);
  });

  it("forgets a note that never reached the account", () => {
    expect(forget([{ kind: "create", id: "x" }, { kind: "update", id: "y" }], "x")).toEqual([{ kind: "update", id: "y" }]);
  });

  it("after a send, keeps the note queued as an edit if it changed meanwhile", () => {
    const ops: Op[] = [{ kind: "create", id: "x" }, { kind: "update", id: "y" }];
    expect(afterSend(ops, "x", true)).toEqual([{ kind: "update", id: "x" }, { kind: "update", id: "y" }]);
    expect(afterSend(ops, "x", false)).toEqual([{ kind: "update", id: "y" }]);
  });
});

describe("merging the account's notes into the phone's copy", () => {
  const server = [
    note("s1", "Server one", { remoteId: "s1", remoteUpdatedAt: 10, updatedAt: 10 }),
    note("s2", "Server two v2", { remoteId: "s2", remoteUpdatedAt: 20, updatedAt: 20 }),
  ];

  it("takes the account's notes as they are when nothing is waiting to be sent", () => {
    const local = [note("s2", "Server two v1", { remoteId: "s2", remoteUpdatedAt: 5 }), note("gone", "Deleted elsewhere", { remoteId: "gone" })];
    expect(mergeServerNotes(local, server, new Set())).toEqual(server);
  });

  it("keeps the phone's text, and the version it started from, for notes with edits waiting", () => {
    const local = [note("s2", "Phone edit", { remoteId: "s2", remoteUpdatedAt: 5, updatedAt: 30 })];
    const merged = mergeServerNotes(local, server, new Set(["s2"]));
    expect(merged.find((n) => n.id === "s2")).toEqual(local[0]);
    expect(merged).toHaveLength(2);
  });

  it("keeps notes made on the phone that haven't reached the account yet", () => {
    const local = [note("local-1", "New on phone", { updatedAt: 40 })];
    const merged = mergeServerNotes(local, server, new Set(["local-1"]));
    expect(merged.map((n) => n.id)).toEqual(["local-1", "s1", "s2"]);
  });

  it("matches a note made on the phone to its account copy by remote id", () => {
    const local = [note("local-1", "Sent", { remoteId: "s9", remoteUpdatedAt: 50, recording: { uri: "file:///r.m4a", durationMs: 1 } })];
    const fromServer = [note("s9", "Sent", { remoteId: "s9", remoteUpdatedAt: 50 })];
    const merged = mergeServerNotes(local, fromServer, new Set());
    expect(merged).toEqual([{ ...fromServer[0], id: "local-1", recording: { uri: "file:///r.m4a", durationMs: 1 } }]);
  });
});

describe("keeping both versions on a conflict", () => {
  it("marks the phone's version in its first line", () => {
    expect(phoneCopy("Call Sam\nbring notes\n#work")).toBe("Call Sam (phone copy)\nbring notes\n#work");
    expect(phoneCopy("\n#work")).toBe("(phone copy)\n#work");
  });
});

describe("readyToCreate", () => {
  it("waits for words besides tags", () => {
    expect(readyToCreate("")).toBe(false);
    expect(readyToCreate("\n#work #task-today")).toBe(false);
    expect(readyToCreate("Call Sam\n#work")).toBe(true);
    expect(readyToCreate("#work call")).toBe(true);
  });
});
