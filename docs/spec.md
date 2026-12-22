# notedude mobile: spec

Status: draft for the first prototype (phase 0), 2026-12-21.
Owner: Лёва. Design canvas: https://claude.ai/artifact/8Ph9GxGwkiV9eR7kabZUmZ

This is the source of truth for the mobile app. Behaviour changes start here, then tests, then code.

## 1. Why the app exists

Two jobs, in this order:

1. **Talk and never lose a word.** One tap starts recording. The recording is kept, transcribed and
   saved as a **new note**. Later a home screen widget, the Action Button and Control Center start it too.
2. **A calm notes app for the phone.** Read, search, and write short notes with the on-screen keyboard.
   Tags are notedude's folders, so picking tags must be fast without typing `#`.

What the phone app is **not**: a copy of the desktop app. There's no terminal look, no left pane, and no
keyboard-chord system (a hardware keyboard may get the desktop keys later).

## 2. Look

"Look A": calm, plain, not terminal and not flashy.

- The phone's own font (SF Pro / Roboto) for note text and controls.
- Fira Code only for small things: tags, times, counts and the mode line.
- Dark and light, following the phone's setting. Dark ground `#0e0e0d`, light ground `#f7f7f4`.
- One accent: notedude purple (`#8d8ad4` fill, `#a6a3e6` text on dark, `#5b58a8` on light).
  Recording uses a warm red (`#ff7a6b`).
- Native navigation: back swipe, native sheets, safe areas, Dynamic Type.
- Touch targets are at least 44 × 44 pt. Every icon button has an accessibility label.

## 3. Screens (phase 0)

### 3.1 Home: the notes list (single pane)

Top to bottom:

- **Header**: "notes" and a count. Settings comes later.
- **List**: newest first, pinned notes on top (same order as the web app's idle list). Each row shows
  the title (first line), a snippet (second line), and a meta line in Fira Code with the time, a
  recording length if the note has a recording, and the note's tags.
- **Tag chip row**, just above the bottom bar so the thumb reaches it (§4.1).
- **Bottom bar**: the search field (§4.2), a pencil button (new note) and a large mic button (record).
- **Mode line**: one small line at the very bottom for state: "on this phone · 12 notes",
  "all of #a #b · 3 notes", "typing #ta · tap a tag, or a space keeps it", or a message with undo.

The list **is** the search result. There's no separate search screen: typing or picking tags filters this
list in place, and clearing the field shows everything again.

Archived notes (content carries `#archived`) are hidden, unless `#archived` is one of the picked tags.

### 3.2 Note (editable in place, Keep-style)

- Opens ready to edit: tapping the text puts the cursor there. A new note opens with the keyboard up.
- Saves on every change (debounced 300 ms) and when leaving the screen. There's no Save button.
- The title is the first line; there's no separate title field.
- A **tag bar above the keyboard** (§4.3) while editing.
- Header: back ("Notes"), and a menu with **Archive** (adds `#archived`; an archived note offers
  **Unarchive** instead) and **Delete**. Both go back to the list and put "archived …" or "deleted …"
  with **undo** in the mode line for 6 s (undo beats a confirmation for routine actions). A deleted
  note's recording file is removed only after the undo time has passed.
- A new note made with the pencil starts with an empty first line and, below it, the picked tags
  (never `#archived`), like the web app's `c`. A note left with nothing but those tags is dropped
  when you leave it.

**Voice notes** also show a player card above the text: play/pause, a seek bar, elapsed and total time,
and a speed button (1×, 1.5×, 2×). The card says "only you can play it".

**Listen view (tap a word to hear it).** While a voice note with word timings plays, the text area shows
the transcript **as spoken**, with the current word highlighted. Tapping any word jumps the audio
there. Pausing returns to the editable note. Your edits never change the as-spoken transcript, and the
listen view never changes your note. A note without word timings shows the player only. Phase 0 has no transcription, so the sample
voice note (a computer voice, with known word timings) is there to try the listen view.

### 3.3 Record (talk)

- Opens as a full-screen sheet and **starts recording at once** (after the one-time microphone permission).
- Shows where the voice goes ("→ New note"), a red "Recording" dot, the elapsed time, and live level bars.
- **Pause / Resume**, **Done** (big), and **Discard** (asks first).
- Only Done or Discard ends it. Pauses are fine.
- The screen stays awake while recording, so the phone doesn't lock and cut it off (phase 0 has no
  background recording, see §6).
- **Done** keeps the audio file on the phone (moved from the cache into `Documents/recordings/`; if
  the move fails the cache file is kept rather than lost), creates a **new note** that carries the
  recording, and opens it. With no transcription (phase 0 in Expo Go) the note starts empty with the hint
  "Type what it's about, or just keep the recording."
- New notes from a recording inherit the active tag filter, like the pencil button does.

### 3.4 Tag sheet

- A native bottom sheet opened by the `#` chip.
- A filter box at the top ("Filter tags"), then **all** tags, most recently used first, each with its
  note count and a checkmark when picked.
- Tapping a row toggles it (multi-select). The bottom button reads "Show N notes" with the live count
  for the picked set, and applies it. "Clear" unpicks all.
- Swiping the sheet down cancels: the filter stays as it was.

## 4. Tags without typing

Tags are words in the note text (`#task-today`), exactly as in the web app. A note can have many.

### 4.1 Tag chip row (Home)

- A horizontally scrolling row of tag chips: the most recently used tags first (same order as the web
  app's tag dropdown: by the newest note carrying each tag).
- Tapping a chip **adds** it to the filter, and tapping a picked chip removes it. You can stack as
  many tags as you like.
- The row's order doesn't change while you look at it, and picking a chip doesn't move it.
  Picked chips are filled with the accent.
- The last chip is `#`, which opens the tag sheet (§3.4) with every tag.
- When the search field holds a partial tag (`#ta`), the row shows only matching tags (§4.3).

### 4.2 Search field

- Lives at the bottom, under the thumb. The placeholder is "Search or #tag".
- Picked tags sit **inside the field** as chips with an ×. The rest of the field takes words.
- Backspace in an empty field removes the last tag chip.
- Typing a space after a `#word` turns it into a tag chip, even for a tag no note has yet.
- While the field has focus it scrolls to the cursor; otherwise it shows the tag chips from the start.
- Clear (×) empties words and tags. Cancel puts the keyboard away and keeps the filter.

**Matching (same as the web app and `@notedude/core`)**: the filter is a list of terms. A note matches
when **every** term matches. A word matches anywhere in the text, ignoring case. A `#tag` term matches
only a whole tag (`#work` doesn't match `#workshop`). So two picked tags mean "notes that have both".
"Any of these tags" is not in phase 0.

### 4.3 Tag suggestions while typing

- In the search field: typing `#` and letters filters the chip row to matching tags (tags that start
  with the letters first, then tags that contain them). Tapping one turns the partial word into a tag chip.
- In a note: a bar sits above the keyboard. When the cursor is right after `#` + letters, the bar shows
  matching tags; tapping one completes the word and adds a space. Otherwise the bar shows a `#` key
  (on both iPhone and Android `#` is hidden on the second symbols page) and the most recent tags,
  which insert at the cursor.
- Suggestions never include a tag already picked (search) or already in the note (note bar).
- No long press anywhere: in a text field it opens the phone's own cursor and paste menu.

### 4.4 Task lists

The same lists as the web app (notedude2 spec.md, "Task lists", notedude2#307). Backlog is the default:
a new task goes there unless the user says otherwise.

| List | Tag | Older tags that still mean it |
|---|---|---|
| backlog | `#task` | `#tasks-inbox`, `#tasks-shortterm`, `#tasks-longterm` (also spelled `-short-term`, `-long-term`), `#tasks-backlog`, `#task-backlog` |
| todo | `#task-todo` | `#tasks-nearterm` (also spelled `-near-term`), `#tasks-todo` |
| today | `#task-today` | `#tasks-today` |
| done | `#task-done` | `#tasks-done` |

Filtering by a list's tag also finds notes under its older tags. The app never rewrites an older tag.
Phase 0 has no task screens; the lists are ordinary tags in the chip row.

## 5. Data (phase 0: on the phone only)

```ts
interface Note {
  id: string;            // random
  content: string;       // markdown-ish text with #tags, as in the web app
  createdAt: number;     // ms
  updatedAt: number;     // ms
  pinned: boolean;
  recording?: Recording;
}
interface Recording {
  uri: string;           // file in the app's documents folder (recordings/<id>.m4a)
  durationMs: number;
  words?: { text: string; startMs: number; endMs: number }[]; // as spoken, when transcribed
}
```

- Stored with AsyncStorage under one key, written after each change. Recordings are files in
  `Documents/recordings/`.
- On first launch the app adds a few sample notes so the screens aren't empty. They're ordinary notes
  that can be deleted.
- The domain rules (tags, matching, ordering) mirror `@notedude/core` (`src/tags.ts`, `src/query.ts`
  at `aa8ed71`). The app copies them into `src/domain/` for now, because core isn't published to npm
  and a git dependency needs a build step that npm 12 blocks. Once core is published, the app depends
  on it and deletes the copies. The tests in `__tests__/domain/` pin the same behaviour.

**Sync (phase 2)** maps the same note to the web app's Firestore note. The recording becomes an
attachment at `users/{uid}/attachments/{id}` and a `[Recording.m4a](attach:<id>)` line in the content,
as the MCP server writes it (notedude_mcp #68). The app hides that line in the editor and shows the
player instead.

## 6. Phases

| Phase | Runs in | What |
|---|---|---|
| 0 (this) | Expo Go | Home with search, chips and tag sheet; note editor with tag bar; record and keep audio; player; listen view for notes that have word timings; data on the phone. |
| 1 | Development build | On-device transcription with word timings (`expo-speech-recognition`, which records and transcribes in one go), recording with the screen locked, the home screen widget, Control Center / Action Button / Lock Screen start, Live Activity, share sheet. |
| 2 | Development build | Sign in (Google), sync with the web app's Firestore, recordings to Storage, offline outbox. |
| 3 | | Task triage, Topics (read-only), iPad two panes, settings ("start talking when the app opens"), hardware keyboard keys. |

What phase 0 can't do, so testers know: there's no transcription (the note keeps the recording and you
can type), recording stops if you leave the app, and notes don't sync.

## 7. Privacy

- No analytics, ads or tracking in the app. Phase 0 sends nothing anywhere.
- The microphone is used only on the Record screen, which always shows that it's listening.
- Recordings stay on the phone in phase 0. In phase 2 they go to the user's own storage, readable only
  by them.

## 8. Testing

- Unit tests (Jest, `jest-expo`) for every domain rule: tag extraction and order, matching, the filter
  model (add, remove, backspace, partial tag), suggestions, caret tag completion, listen-view word lookup.
- Component tests (React Native Testing Library) for the chip row, the search field with tag chips,
  the tag sheet's multi-select and count, and the note tag bar.
- Type check (`tsc --noEmit`) and lint in CI on every push and pull request.
- On a real phone, by hand, each release: record 2 minutes with pauses, Done, play back, seek; deny the
  microphone and see the explanation; dark and light; large text.

## 9. Open questions

- What "something ringing" meant in the 12-21 call (reminders or alarms?). Not in phase 0.
- What the "something special for to-dos" is. The canvas has a one-at-a-time backlog triage idea.
- "Any of these tags" as a second mode, as Apple Notes offers.
- License for the public repo.
