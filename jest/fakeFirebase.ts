// A fake Firebase with one account's notes: writes show at once and are confirmed or refused by the
// test, as Firestore does (spec §5.2). Tests never reach a Firebase project.
import type { CloudNote, CloudNotes, CloudSnapshot, CloudUser, FirebaseServices } from "@/firebase/types";

interface Write {
  readonly kind: "create" | "update";
  readonly id: string;
  readonly content: string;
  confirm(): void;
  refuse(code: string): void;
}

export const cloudNote = (id: string, content: string, at: number): CloudNote => ({
  id, content, createdAt: at, updatedAt: at, pinned: false, waiting: false,
});

export function fakeCloud(initial: CloudNote[] = [], { offline = false } = {}) {
  let server = [...initial];
  /** Not confirmed yet, oldest first. */
  let queue: Write[] = [];
  let fromCache = offline;
  let listener: ((s: CloudSnapshot) => void) | null = null;

  const view = (): CloudNote[] => {
    const notes = new Map(server.map((n) => [n.id, n]));
    for (const w of queue) {
      const was = notes.get(w.id);
      if (w.kind === "create") notes.set(w.id, { ...cloudNote(w.id, w.content, 1), waiting: true });
      else if (was) notes.set(w.id, { ...was, content: w.content, waiting: true });
    }
    return [...notes.values()];
  };
  const emit = () => listener?.({ notes: view(), fromCache });
  const write = (kind: Write["kind"], id: string, content: string) =>
    new Promise<void>((resolve, reject) => {
      const done = (settle: () => void) => {
        queue = queue.filter((w) => w !== mine);
        settle();
        emit();
      };
      const mine: Write = {
        kind, id, content,
        confirm: () => {
          const saved = view().find((n) => n.id === id)!;
          server = [...server.filter((n) => n.id !== id), { ...saved, content, waiting: false }];
          done(resolve);
        },
        refuse: (code) => done(() => reject(Object.assign(new Error(code), { code: `firestore/${code}` }))),
      };
      queue.push(mine);
      emit();
    });

  const cloud: CloudNotes = {
    subscribe: (onNotes) => {
      listener = onNotes;
      emit();
      return () => {
        listener = null;
      };
    },
    create: jest.fn((n) => write("create", n.id, n.content)),
    update: jest.fn((id, content) => write("update", id, content)),
  };
  return {
    cloud,
    get queue() {
      return queue;
    },
    get server() {
      return server;
    },
    get listening() {
      return listener !== null;
    },
    /** Another device changes the account. */
    elsewhere(change: (notes: CloudNote[]) => CloudNote[]) {
      server = change(server);
      emit();
    },
    online() {
      fromCache = false;
      emit();
    },
  };
}

export function fakeFirebase(cloud: ReturnType<typeof fakeCloud>, user: CloudUser | null = null) {
  let current = user;
  let tell: ((u: CloudUser | null) => void) | null = null;
  const log: string[] = [];
  const set = (next: CloudUser | null) => {
    current = next;
    tell?.(next);
  };
  const services: FirebaseServices = {
    projectId: "test-project",
    onUser: (callback) => {
      tell = callback;
      callback(current);
      return () => {
        tell = null;
      };
    },
    signIn: jest.fn(async () => {
      set({ uid: "u1", email: "lee@example.com" });
      return true;
    }),
    signOut: async () => {
      log.push("signOut");
      set(null);
    },
    clearCopy: async () => {
      log.push(cloud.listening ? "clearCopy while listening" : "clearCopy");
    },
    notes: () => cloud.cloud,
  };
  return { services, log, endSignIn: () => set(null) };
}
