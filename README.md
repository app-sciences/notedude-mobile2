# notedude mobile

The notedude phone app: talk and never lose a word, then find, read and tag your notes.
React Native with Expo (SDK 58). Spec: [docs/spec.md](docs/spec.md).

This is **phase 0**, a prototype that runs in Expo Go. Notes stay on the phone, recordings are kept
and play back, but nothing is transcribed or synced yet (see the spec's phases).

## Try it on your iPhone

You need a Mac (or any computer) with Node 22.13 or newer, and the free Expo Go app.

1. Install **Expo Go** from the App Store. Open it and sign in to a free Expo account
   (create one there if you have none). Expo Go on iPhone needs you signed in.
2. On the computer:

   ```sh
   git clone https://github.com/app-sciences/notedude-mobile2
   cd notedude-mobile2
   npm install
   npx expo login      # the same Expo account as in Expo Go
   npx expo start
   ```

3. Scan the QR code with the iPhone camera and open it in Expo Go. The phone and the computer must
   be on the same Wi-Fi. If they can't be, use `npx expo start --tunnel` instead.

Android works the same way with Expo Go from Google Play.

## What to try

- **Tags without typing**: tap tag chips above the search field to stack them (notes with all of
  them). The row starts with your five most recent tags, then the rest A to Z. The `#` button left of
  the search field types `#` for you; letters after it filter the row.
- **Tasks**: the checkbox button shows today's list, with today / todo / backlog chips to jump.
  Tap it again for todo, then backlog, then back to all notes.
- **Write**: the pencil makes a new note with the picked tags. In a note, the bar above the keyboard
  has a `#` key and your tags; typing `#ta` turns it into completions.
- **Talk**: the mic starts recording at once. Pause as often as you like; Done saves a new note
  with the recording. Keep the app open while recording (phase 0).
- **Listen**: open "Ideas for the Topics demo", press play, and tap any word to jump there.
- **Your notes**: **Sign in** (top right) opens the notedude sign-in page and then shows your
  account's notes, the same as app.notedude.app. The round button there opens Account with
  **Sign out**, which goes back to the sample notes. Sample notes never go to your account.
  This needs the notedude server release that accepts the app's return address (notedude_mcp #83).

## Develop

```sh
npm test            # Jest + React Native Testing Library
npm run typecheck   # tsc --noEmit
npx eslint .        # Expo's lint rules
```

Code map: `src/app/` screens (Expo Router), `src/components/` UI pieces, `src/domain/` pure rules
(tags, search, suggestions, editing), `src/account/` sign-in and the server client, `src/store/` state
and storage, `__tests__/` tests, `jest/` test helpers (a fake notedude server).

The app talks to `https://mcp.notedude.app` (app.json `extra.notedudeServer`). To use the test server
instead, start Expo with `EXPO_PUBLIC_NOTEDUDE_SERVER=<test server address>`. Tests never reach a real
server.
