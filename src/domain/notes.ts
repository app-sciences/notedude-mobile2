const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function lines(content: string): string[] {
  return content.split("\n").map((l) => l.trim()).filter(Boolean);
}

export function noteTitle(content: string, hasRecording = false): string {
  return lines(content)[0] ?? (hasRecording ? "Voice note" : "New note");
}

export function noteSnippet(content: string): string {
  return lines(content)[1] ?? "";
}

/** "now", "5m", "4h", "Thu", "2 Dec", "2 Dec 2025". */
export function formatWhen(ms: number, now = Date.now()): string {
  const diff = Math.max(0, now - ms);
  if (diff < 60_000) return "now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
  const d = new Date(ms);
  if (diff < 7 * 86_400_000) return DAYS[d.getDay()];
  const date = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === new Date(now).getFullYear() ? date : `${date} ${d.getFullYear()}`;
}

/** "0:42", "12:05", "1:02:03". */
export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Starting text for a new note made while tags are picked: an empty first line for the title, then
 * the picked tags (never #archived), as the web app's `c` does.
 */
export function inheritedContent(tags: readonly string[]): string {
  const keep = tags.filter((t) => t !== "#archived");
  return keep.length ? `\n${keep.join(" ")}` : "";
}

/** True when a note holds nothing but tags (or nothing at all) and no recording. */
export function isBlankNote(content: string, hasRecording: boolean): boolean {
  return !hasRecording && content.replace(/#[\w-]+/g, "").trim() === "";
}
