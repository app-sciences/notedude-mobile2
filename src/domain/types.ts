export interface SpokenWord {
  readonly text: string;
  readonly startMs: number;
  readonly endMs: number;
}

export interface Recording {
  /** File in the app's documents folder. */
  readonly uri: string;
  readonly durationMs: number;
  /** The transcript as spoken, when the recording was transcribed. */
  readonly words?: readonly SpokenWord[];
}

export interface Note {
  readonly id: string;
  /** Note text with inline #tags, as in the web app. */
  readonly content: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly pinned: boolean;
  readonly recording?: Recording;
  /** Signed in: the note's id in the account, once it has reached it. */
  readonly remoteId?: string;
  /** Signed in: the account's update time of the version this phone last had (for conflict checks). */
  readonly remoteUpdatedAt?: number;
}

/** The list filter: picked tag chips plus typed words. */
export interface Filter {
  readonly tags: readonly string[];
  readonly text: string;
}

export interface TagUsage {
  readonly tag: string;
  readonly lastUsed: number;
  readonly count: number;
}
