// The phone's copy of the account: which notes still have to be sent, and how the account's notes
// merge into the copy (spec §5.1). Pure functions; the store runs them.
import type { Note } from "@/domain/types";

/** A note that still has to reach the account: made on the phone, or edited since the last send. */
export interface Op {
  readonly kind: "create" | "update";
  readonly id: string;
}

export function markCreated(ops: readonly Op[], id: string): Op[] {
  return ops.some((o) => o.id === id) ? [...ops] : [...ops, { kind: "create", id }];
}

/** An edit: a note already waiting (to be made or updated) needs nothing more. */
export function markEdited(ops: readonly Op[], id: string): Op[] {
  return ops.some((o) => o.id === id) ? [...ops] : [...ops, { kind: "update", id }];
}

export function forget(ops: readonly Op[], id: string): Op[] {
  return ops.filter((o) => o.id !== id);
}

/** After sending a note: done, or still waiting as an edit if its text changed while it was sent. */
export function afterSend(ops: readonly Op[], id: string, changedMeanwhile: boolean): Op[] {
  if (!changedMeanwhile) return forget(ops, id);
  return ops.map((o) => (o.id === id ? { kind: "update", id } : o));
}

/**
 * The account's notes (`server`, each with `remoteId`) merged into the phone's copy. Notes with
 * something waiting to be sent (`waiting`) keep the phone's text and the version they started from;
 * notes made on the phone and not yet sent stay. Everything else is as the account has it, so notes
 * deleted elsewhere go. A note keeps the phone's id and its recording on the phone.
 */
export function mergeServerNotes(local: readonly Note[], server: readonly Note[], waiting: ReadonlySet<string>): Note[] {
  const byRemote = new Map(local.filter((n) => n.remoteId).map((n) => [n.remoteId!, n]));
  const merged: Note[] = [];
  const seen = new Set<string>();
  for (const s of server) {
    const mine = byRemote.get(s.remoteId ?? s.id);
    if (mine) {
      seen.add(mine.id);
      merged.push(waiting.has(mine.id) ? mine : { ...s, id: mine.id, ...(mine.recording ? { recording: mine.recording } : {}) });
    } else {
      merged.push(s);
    }
  }
  const unsent = local.filter((n) => !seen.has(n.id) && waiting.has(n.id) && !server.some((s) => s.id === n.id));
  return [...unsent, ...merged];
}

/** The phone's version of a note that changed elsewhere meanwhile, kept as a new note. */
export function phoneCopy(content: string): string {
  const newline = content.indexOf("\n");
  const first = newline === -1 ? content : content.slice(0, newline);
  const rest = newline === -1 ? "" : content.slice(newline);
  return first.trim() === "" ? `(phone copy)${rest}` : `${first} (phone copy)${rest}`;
}

/**
 * Whether a new note is ready to go to the account: it has words besides tags. A voice note starts
 * with only the search's tags (and its recording stays on the phone), so it waits until it has text.
 */
export function readyToCreate(content: string): boolean {
  return content.replace(/#[\w-]+/g, " ").trim() !== "";
}
