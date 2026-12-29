# notedude mobile

The notedude phone app: talk and never lose a word, then find, read and tag your notes.
React Native with Expo (SDK 58). Spec: [docs/spec.md](docs/spec.md).

It runs two ways:

- **As its own app** on Android: signs in with Google straight to Firebase, works offline, needs no
  computer. See [Install it on an Android phone](#install-it-on-an-android-phone).
- **In Expo Go**, for trying it on an iPhone: signs in through the notedude server.

Recordings are kept on the phone and play back, but aren't transcribed yet (see the spec's phases).

## Install it on an Android phone

No Google Play account, cable or Android Studio. Once, to let the app sign in:

1. Run the workflow [Android build](../../actions/workflows/android-build.yml). Its summary shows the
   signing key's **SHA-1**.
2. In the [Firebase console](https://console.firebase.google.com/project/notedude-mcp/settings/general),
   **Add app → Android**: package `app.notedude.mobile`, and that SHA-1.
3. Download `google-services.json` and commit it at the top of this repository.

Then, for each new version: run the workflow, open the **Install on the phone** link from its
summary on the phone, open the downloaded file, and allow installs from the browser when Android asks. A newer build installs over the old one.

To debug, run the workflow with the profile `development`, install that, and run `npx expo start`.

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
   npx expo start --go
   ```

3. Scan the QR code with the iPhone camera and open it in Expo Go. The phone and the computer must
   be on the same Wi-Fi. If they can't be, use `npx expo start --go --tunnel` instead.

Android works the same way with Expo Go from Google Play.

### Without a computer: the published app

The workflow **Publish for Expo Go** publishes every push to `main` and to the prototype branch as an
EAS Update (spec §6.1). Expo Go opens only projects owned by the account it's signed in to, so the
EAS project lives on your own Expo account:

1. Create an access token at <https://expo.dev/settings/access-tokens> (**Create token**) with the
   Expo account that is signed in to Expo Go.
2. Add it to this repository as the Actions secret `EXPO_TOKEN`
   (Settings → Secrets and variables → Actions → **New repository secret**).
3. Each run publishes to the channel `preview` and prints the Expo Go link in its summary.

The project is [@app_sciences/notedude-mobile2](https://expo.dev/accounts/app_sciences/projects/notedude-mobile2)
(app.json `owner` and `extra.eas.projectId`). In Expo Go signed in as app_sciences, tap it under
Projects, or paste this link into Safari:
`exp://u.expo.dev/3682e3bd-f042-4a33-8041-fc4a9bd3be99?runtime-version=exposdk%3A58.0.0&channel-name=preview`.

Sign-in from the published app works on iPhone (it uses a fixed return address, spec §3.5).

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
  This needs the notedude server release that accepts the app's return address (notedude_mcp #83,
  merged as PR #84).

## Develop

```sh
npm test            # Jest + React Native Testing Library
npm run typecheck   # tsc --noEmit
npx eslint .        # Expo's lint rules
```

Code map: `src/app/` screens (Expo Router), `src/components/` UI pieces, `src/domain/` pure rules
(tags, search, suggestions, editing), `src/firebase/` Firebase (builds),
`src/account/` sign-in and the server client (Expo Go), `src/store/` state
and storage, `__tests__/` tests, `jest/` test helpers (a fake notedude server and a fake Firebase).

The app talks to `https://mcp.notedude.app` (app.json `extra.notedudeServer`). To use the test server
instead, start Expo with `EXPO_PUBLIC_NOTEDUDE_SERVER=<test server address>`. Tests never reach a real
server.
