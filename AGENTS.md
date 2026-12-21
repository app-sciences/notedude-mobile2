<!-- sdlc:begin (synced from app-sciences/sdlc, do not edit here) -->

# How we build software

Shared rules for every project and every coding agent. This text is maintained in
[app-sciences/sdlc](https://github.com/app-sciences/sdlc): change it there, not in a synced copy.
Where a project's own instructions differ, the project's instructions win.

## The order of work

1. **Issue.** Find the matching GitHub issue, or create one before starting.
2. **Branch.** Work on a feature or fix branch, never directly on `main`.
3. **Spec.** Change the spec first, so it describes the behaviour you are about to build.
4. **Tests.** Write tests for the new behaviour and see them fail for the expected reason.
5. **Code.** Implement until the tests pass.
6. **Pull request.** Link the issue. All checks must pass before merging.
7. **DEV.** Check the change on the DEV environment, or a preview, before it is released.
8. **Release.** Production changes only through a deliberate release.

Commit in the same order, with the issue number in every subject:
`Spec: … (#338)`, then `Tests: … (#338)`, then the implementation.

A change that alters no behaviour (docs, refactoring, dependency updates) skips steps 3 and 4.

## Spec

- The spec is the source of truth for behaviour. If the code and the spec disagree, say so and fix
  whichever is wrong in the same pull request. Never leave them apart.
- Use the spec file the project already has. In a new project, start with `docs/spec.md`.
- Describe observable behaviour precisely enough to test, including edge cases and errors.
- Record why a surprising rule exists, with its issue number, so that nobody "fixes" it later.
- Mark what is proposed but not built. Keep open questions in the spec until they are answered.

## Tests

- A bug fix starts with a test that reproduces the bug.
- Cover logic with unit tests, boundaries (database, network, access rules) with integration tests,
  and user-facing flows with end-to-end tests. Web projects use Playwright.
- Never skip, delete or loosen a test to get a green run. Fix a flaky test, or open an issue for it.
- Before calling work done, run the project's formatter, linter, type check and tests, and report
  what you ran and what failed.

## CI

- CI runs on every pull request and on every push to `main`: install from the lockfile, lint, type
  check, tests, build.
- Test the artifact that ships (the production build), not the development server.
- Pin runner images and deploy tools to a version, so an upstream release can't break every branch.
- A missing setting fails the job and names what is missing. A job never skips itself and shows green.
- Give workflows the least permissions they need, starting from `contents: read`.

## Environments and releases

- DEV and production are separate projects with separate data, sign-in and storage. Previews and
  tests never touch production data.
- A merge to `main` deploys to DEV only.
- A release deploys a commit that DEV already runs successfully, after a person approves it.
- Tag a release only after production is up. Keep the project's version scheme. In a new project, use
  `vYYYY.MM.DD` for an app and semantic versions for a package that others install.
- Roll back by redeploying an earlier release tag.
- Deploy without stored keys: exchange the CI job's short-lived identity token for cloud access.

## Working as an agent

- Don't merge a pull request, release to production, or delete data unless you were asked to.
- Never commit secrets. Never guess a credential, environment, project id or contact: say what is
  missing and which step it blocks.
- When you confirm a lasting convention, add it to the project's own section of its `AGENTS.md`. If it
  applies to every project, propose it in app-sciences/sdlc.

<!-- sdlc:end -->

# This project

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## notedude project rules

- Spec first: behaviour changes start in `docs/spec.md`, then tests, then code.
- Tests: `npm test` (Jest + React Native Testing Library 14, whose `render` and `fireEvent` are async:
  always `await` them). Domain tests live in `__tests__/domain/`, component tests in `__tests__/components/`.
- Before calling work done: `npm run typecheck`, `npx eslint .`, `npm test`.
- Phase 0 must keep running in Expo Go (store version, SDK 58): add no library with native code that
  Expo Go doesn't bundle without moving the feature to phase 1 in the spec.
- `src/domain/tags.ts` and `src/domain/query.ts` mirror `@notedude/core`. Keep the behaviour identical.
- In sandboxes where api.expo.dev is blocked, run `EXPO_OFFLINE=1 npx expo install …`.
