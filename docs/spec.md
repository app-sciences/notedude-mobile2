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
- **Bottom bar**, left to right: the `#` button (§4.3), the Tasks button (§4.5), the search field (§4.2),
  a pencil button (new note) and a large mic button (record). While the field has focus, the pencil and
  mic give way to Cancel.
- **Mode line**: one small line at the very bottom for state: "on this phone · 12 notes",
  "all of #a #b · 3 notes", "typing #ta · tap a tag, or a space keeps it",
  "today · 3 tasks · ☑ again for todo", or a message with undo.

The list **is** the search result. There's no separate search screen: typing or picking tags filters this
list in place, and clearing the field shows everything again.

Archived notes (content carries `#archived`) are hidden, unless `#archived` is one of the picked tags.

### 3.2 Note (editable in place, Keep-style)

- Opens ready to edit: tapping the text puts the cursor there. A new note opens with the keyboard up.
- Saves on every change (debounced 300 ms) and when leaving the screen. There's no Save button.
- Saves only what was typed here. An open note that nobody is typing in follows changes made
  elsewhere (a refresh of your account) and is never written back over them. Text typed here and not
  yet saved stays on screen and is saved as usual.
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

### 3.4 Tag sheet (removed)

Removed 12-22 (issue #7): the tall sheet was hard to filter and covered the search field. The `#` button
and the filtering chip row (§4.3) replace it.

### 3.5 Account (sign in and out)

Asked for 12-22: "I don't see a logout button ... it just puts me into demo mode. I'd like to log in to
access my notes."

- Signed out, the app shows **sample notes** that live only on this phone. The header says so: a
  "sample notes" label next to the wordmark and a **Sign in** button on the right. The mode line reads
  "sample notes on this phone · 12 notes".
- **Sign in** opens the notedude sign-in page (Google) in the system's sign-in sheet and comes back to
  the app. Then the list shows **your notes** from your notedude account, the same notes as
  app.notedude.app, and the header shows a round account button. The mode line reads
  "your notes · 509 notes", plus "· 2 to send" while changes wait.
- **In a build of the app** (§6.2) sign-in is Google's own (the phone's account picker), straight to
  Firebase, and the notes come straight from Firestore (§5.2). The Account sheet shows your email.
  Everything about the notedude server below is for **Expo Go** only.
- How in Expo Go: Expo Go can't run Google's own sign-in (Expo's docs: "can't be used in Expo Go because they
  require custom native code"), so the app signs in through the notedude server's own sign-in page
  (OAuth 2.1 with PKCE, the same page Claude uses to connect). The page sends the person back to
  Expo Go's link (`exp://<host>/--/oauth`) while testing, or to `app.notedude.mobile:/oauth` in a
  build. If the sheet doesn't close by itself, the page shows a **Return to the app** link.
  - Run from a computer (`npx expo start`), the return address is the development server's own link,
    such as `exp://192.168.1.20:8081/--/oauth`.
  - Opened as a published update in Expo Go (§6.1), Expo's own link for the app changes with every
    update and has a form the server refuses (Expo's docs: "neither stable nor predictable"). The app
    then uses the fixed address `exp://u.expo.dev/--/oauth`. The iPhone sign-in sheet hands any
    `exp:` address straight back to the app that opened it, so this address never has to open anything.
    Android's sheet works differently, so sign-in from a published update is for iPhone only.
- The round button opens the **Account** sheet: "Signed in to notedude", where the notes come from
  (the server's host, "the same notes as app.notedude.app"), whether changes are waiting, and
  **Sign out**. The server doesn't tell the app your email, so the sheet shows it only in a build.
- **Sign out** ends the sign-in on the server, forgets it on the phone, deletes the phone's copy of your
  account's notes and recordings made while signed in, and goes back to the sample notes as you left
  them. If changes haven't reached your account yet, it asks first: "2 changes haven't reached your
  account yet. Sign out anyway?" Otherwise it signs out at once.
- **Sign-in ended** (the server no longer accepts it): the phone's copy stays and changes keep waiting.
  The account button is highlighted; the sheet offers **Sign in again** and Sign out.
- Expo Go: pull down the list to read your account again; it also reads again when you come back to
  the app. In a build the list is always current, so there is nothing to pull down for.
- **What goes to the account**: a new note goes once it has words besides tags (a voice note starts
  with only the search's tags). Edits go a moment after you stop typing, with the version they started
  from. If the note changed elsewhere meanwhile, the account's version stays and yours becomes a new
  note marked "(phone copy)". A note deleted elsewhere comes back as a new note rather than losing
  your edit. Notes in the account can't be **deleted** from the phone (archive them instead) and
  can't be emptied. **Recordings stay on the phone** in this phase; the note's text goes to the account.

## 4. Tags without typing

Tags are words in the note text (`#task-today`), exactly as in the web app. A note can have many.

### 4.1 Tag chip row (Home)

- A horizontally scrolling row of tag chips: the **five most recently used** tags first (by the newest
  note carrying each tag, as in the web app's tag dropdown), then **every other tag A to Z**. A thin
  divider separates the two groups.
- Tapping a chip **adds** it to the filter, and tapping a picked chip removes it. You can stack as
  many tags as you like.
- The row's order doesn't change while you look at it, and picking a chip doesn't move it.
  Picked chips are filled with the accent.
- When the search field holds a partial tag (`#ta`), the row shows only matching tags (§4.3).
- When a task list is picked, the row shows the task list chips instead (§4.5).

### 4.2 Search field

- Lives at the bottom, under the thumb. The placeholder is "Search or #tag".
- Picked tags sit **inside the field** as chips; tapping one removes it. Chips show an × while the
  field has focus (the pencil and mic make way then, so there is room). The rest of the field takes
  words. The field has no magnifier icon: the `#` button beside it and the placeholder say what it is.
- Backspace in an empty field removes the last tag chip.
- Typing a space after a `#word` turns it into a tag chip, even for a tag no note has yet.
- While the field has focus it scrolls to the cursor; otherwise it shows the tag chips from the start.
- Clear (×) empties words and tags. Cancel puts the keyboard away and keeps the filter.

**Matching (same as the web app and `@notedude/core`)**: the filter is a list of terms. A note matches
when **every** term matches. A word matches anywhere in the text, ignoring case. A `#tag` term matches
only a whole tag (`#work` doesn't match `#workshop`). So two picked tags mean "notes that have both".
"Any of these tags" is not in phase 0.

### 4.3 Tag suggestions while typing

- The **`#` button**, left of the search field, is always there. Tapping it puts the cursor in the
  search field and types `#` (after a space if the field has words), so the chip row shows every tag.
  Letters typed after it filter the row. The row sits just above the field and never covers it.
- Typing `#` and letters filters the chip row to the tags that contain the letters. Order: the five most
  recently used of them first, then the rest A to Z, where tags that start with the letters come before
  tags that only contain them. `#archived` is offered too (last) when there are archived notes.
  Tapping a chip turns the partial word into a tag chip. Tap `#` again for another tag.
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
The lists are ordinary tags; the Tasks button (§4.5) gets to them in one tap.

### 4.5 Tasks button

Task tags start with `t` and sit deep in an A-to-Z list, so they get their own button.

- A round button with a checkbox icon, between `#` and the search field. It is lit while a list shows.
- **First tap** shows today's list: the filter gets `#task-today`, which sits in the search field like
  any tag chip, and the chip row turns into three chips, **today, todo, backlog**, each with its count,
  with today lit.
- **Tap a chip** to jump to that list. **Tap the Tasks button again** to move on:
  today → todo → backlog → off. Off removes the list's tag, and the row shows tags again.
- The search field's × clears everything, as always. Removing the list's tag chip (its × or backspace)
  also leaves the lists.
- Other picked tags and words stay when switching lists (`#work` and today's list = today's work tasks).
  The counts follow them.
- Picking a list's tag any other way (the chip row, typing `#task-today`, or an older tag such as
  `#tasks-today`) also shows the three chips. Switching puts the new list's tag where the old one sat.
- done (`#task-done`) is not in the cycle; it stays an ordinary tag.
- A new note from the pencil or the mic while a list shows lands in that list (it inherits the picked tags).
- The mode line explains the cycle: "today · 3 tasks · ☑ again for todo", "todo · 5 tasks · ☑ again for
  backlog", "backlog · 12 tasks · ☑ again to close", where ☑ is drawn as the Tasks button's own icon
  (screen readers hear "Tasks"). No first-launch bubble unless testing shows a need.
- Fit: on the smallest current iPhone (375 points wide: iPhone SE, 13 mini) the search field shows a tag
  chip such as `#task-today` in full beside `#`, Tasks, the pencil and the mic. Below 400 points wide,
  `#` and Tasks draw at 40 points (with a 46-point touch area), the mic at 56, and the gaps shrink.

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

### 5.1 Sample notes and your account never mix

Your account holds real notes, so nothing made for trying the app, and no test data, may reach it.

- The phone keeps two separate stores: **sample** (the sample notes and anything made while signed
  out, AsyncStorage key `notedude:notes:v1`, as in phase 0) and **account** (a copy of your account's
  notes, `notedude:account:notes:v1`, and an outbox of changes not yet sent,
  `notedude:account:outbox:v1`). Recordings follow the same split: `Documents/recordings/` for sample
  notes, `Documents/account/recordings/` for yours. The sign-in itself is in the Keychain.
- **Nothing is sent before the account has been read** in this session and matches the phone's copy.
  If the account signed in isn't the one the copy came from (none of the copy's notes are in it), the
  app sends nothing and says "a different account · nothing is sent · sign out to clear".
- There is **no way to move or copy** notes from the sample store into the account: no import, no
  "keep these notes" prompt, no merge on sign-in. A note made while signed out stays a sample note.
- Sample notes are created only in the sample store, only on its first launch. The account store never
  seeds anything.
- Only an action you take while signed in (write, edit, record, archive, pin) sends anything to your
  account, and only for that note.
- Tests never talk to the production server: unit and component tests use a fake server, and any
  end-to-end check runs against the test server (DEV) with a test account. No test, script or seed file
  holds a production address.
- Signing out deletes the account store and the saved sign-in; the sample store is untouched.

### 5.2 Firestore (a build of the app)

Decided 12-27: a build talks to Firebase directly, not through the notedude server. That gives offline
use, a copy kept by Firestore, and changes from other devices as they happen. The Firebase project is
`notedude-mcp`, the one app.notedude.app uses; `google-services.json` picks it.

- Notes are the web app's documents, `users/{uid}/notes/{id}`, with exactly the fields its security
  rules allow: `content`, `pinned`, `tagPinned`, `createdAt` (ms), `updatedAt` (server time). A new
  note is written whole; an edit writes only `content` and `updatedAt`.
- Firestore keeps the phone's copy and its queue of waiting changes, also across restarts. Notes open
  and save offline; "2 to send" counts what the server hasn't confirmed.
- **Two devices, one note**: the last write to arrive wins, as in the web app. So an edit made offline
  replaces a change made elsewhere meanwhile. (The Expo Go route keeps a "(phone copy)" instead.) An open
  note that nobody is typing in follows changes made elsewhere and is never written back.
- **Kept on the phone** by the app itself (AsyncStorage, `notedude:cloud:<uid>:local:v1`): recordings'
  file addresses, new notes without words yet, and new notes until the server confirms them. A new
  note the account refuses stays there, and is sent again after the next edit. A refused edit is kept as
  a "(phone copy)". An edit to a note deleted elsewhere brings the note back.
- A note over 100,000 characters isn't sent (the rules' limit); the app says so.
- §5.1 holds here too: nothing from the sample store is ever sent. Sign-out stops listening, deletes
  the app's own part, the recordings and Firestore's copy, then signs out of Firebase and Google.
- Tests use a fake Firebase; none reaches a project.

**Recordings (later)**: the recording becomes an
attachment at `users/{uid}/attachments/{id}` and a `[Recording.m4a](attach:<id>)` line in the content,
as the MCP server writes it (notedude_mcp #68). The app hides that line in the editor and shows the
player instead.

## 6. Phases

| Phase | Runs in | What |
|---|---|---|
| 0 (this) | Expo Go | Home with search, the `#` button, a filtering chip row and the Tasks button; note editor with tag bar; record and keep audio; player; listen view for notes that have word timings; data on the phone. |
| 1 | Development build | On-device transcription with word timings (`expo-speech-recognition`, which records and transcribes in one go), recording with the screen locked, the home screen widget, Control Center / Action Button / Lock Screen start, Live Activity, share sheet. |
| 2 | A build | Sign in (Google) and the web app's Firestore with offline use: done 12-27 (§3.5, §5.2). Recordings to Storage: still to do. |
| 3 | | Task triage, Topics (read-only), iPad two panes, settings ("start talking when the app opens"), hardware keyboard keys. |

What phase 0 can't do, so testers know: there's no transcription (the note keeps the recording and you
can type), recording stops if you leave the app, and notes don't sync.

### 6.1 Published for Expo Go (no computer needed)

Phase 0 can also be published to Expo (EAS Update) and opened in Expo Go on the phone, with no
development server running. What Expo requires, checked 12-27:

- The update's runtime version is the SDK's, `exposdk:58.0.0` (app.json `runtimeVersion` policy
  `sdkVersion`), so the App Store's Expo Go (SDK 58) can load it.
- Since May 12, 2026, Expo Go loads only EAS projects owned by the account signed in to Expo Go (or
  its organization). So the EAS project is created under the tester's own Expo account, and Expo Go
  must be signed in to that account.
- Publishing needs that account's access token, kept as the GitHub secret `EXPO_TOKEN`. The workflow
  "Publish for Expo Go" runs on every push to `main` and to the prototype branch, runs the type check
  and tests, links the EAS project (`eas init`), publishes to the channel `preview`, and prints the
  Expo Go link `exp://u.expo.dev/<project id>?runtime-version=exposdk%3A58.0.0&channel-name=preview`.
  Without the secret it publishes nothing and says why. It never runs for pull requests from forks.
- The published app talks to the same server as a local run: `https://mcp.notedude.app`. The bundle
  holds no secret (the repository is public).
- Sign-in from a published update uses the fixed return address in §3.5 and works on iPhone only.
- Builds don't take these updates: their profiles in `eas.json` name no channel. Updating a build over the
  air needs the runtime version policy `fingerprint` first, because `sdkVersion` only fits Expo Go.

### 6.2 A build for an Android phone (no computer, no Google Play)

- The workflow **Android build** has Expo's cloud build (EAS) make an APK that installs from a link and
  runs by itself. It uses the same `EXPO_TOKEN` secret. EAS makes the signing key on the first run and
  keeps it, so newer builds install over older ones and keep the phone's notes.
- Profile `preview` is the app as people use it. Profile `development` loads its code from
  `npx expo start` on a computer, for debugging.
- Google sign-in works only when the Firebase project knows the package `app.notedude.mobile` and the
  signing key's SHA-1 fingerprint, which the workflow prints. `google-services.json`, from the Firebase
  console, is in the repository: it holds public identifiers, not secrets. Without it the workflow
  builds with a stand-in, and that build can't sign in.
- `app.json` sets Kotlin 2.3.21: Firebase's Android libraries are built with Kotlin 2.4, which SDK 58's own 2.2
  can't read. Drop the setting once Expo's default is 2.3 or newer.
- iPhone: installing a build needs a paid Apple Developer account, so the iPhone stays on Expo Go for
  now. The Firebase code is the same, but the iOS setup (`GoogleService-Info.plist`, dynamic frameworks)
  isn't done.

## 7. Privacy

- No analytics, ads or tracking in the app. Phase 0 sends nothing anywhere.
- The microphone is used only on the Record screen, which always shows that it's listening.
- In a build, the notes go to and from Google's Firebase, and Google handles the sign-in.
- Recordings stay on the phone for now. Later they go to the user's own storage, readable only
  by them.
- The saved sign-in lives in the phone's secure storage (Keychain on iPhone), never in AsyncStorage.
  Signing out deletes it.

## 8. Testing

- Unit tests (Jest, `jest-expo`) for every domain rule: tag extraction and order, matching, the filter
  model (add, remove, backspace, partial tag, the `#` button), chip and suggestion order, the task list
  cycle, caret tag completion, listen-view word lookup.
- Component tests (React Native Testing Library) for the chip row, the search field with tag chips,
  the `#` and Tasks buttons on Home, and the note tag bar.
- A screenshot check of Home at 375 × 667 points (the smallest current iPhone) for the bottom bar's fit.
- Type check (`tsc --noEmit`) and lint in CI on every push and pull request.
- On a real phone, by hand, each release: record 2 minutes with pauses, Done, play back, seek; deny the
  microphone and see the explanation; dark and light; large text.

## 9. Open questions

- What "something ringing" meant in the 12-21 call (reminders or alarms?). Not in phase 0.
- What the "something special for to-dos" is. The canvas has a one-at-a-time backlog triage idea.
- "Any of these tags" as a second mode, as Apple Notes offers.
- License for the public repo.
