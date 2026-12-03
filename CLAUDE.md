# yCleaner: standing rules

yCleaner is an Electron app for macOS that makes everything on a Mac cleaner: safe junk cleaning, Space Lens,
duplicates, a tidier look, and login items, in Lumen's Maison look and springs. Repo `mabdulhadi0208-afk/ycleanermac`,
branch `main`. Spell the name exactly yCleaner. Built from YourperDock 1.2.1's machinery (updater, films, update card,
launch guard, workflow).

- Mac download: https://github.com/mabdulhadi0208-afk/ycleanermac/releases/latest/download/yCleaner-mac-arm64.dmg

## Rules (never break these)

1. No emojis anywhere in the app, the README or the release notes. Plain words only (`test/unit.js` checks).
2. Talk to the owner in Gen Z slang with emojis (chat only, never in the app).
3. Every update rewrites `WHATS_NEW` in `lib/whatsnew.js` with ONLY that version's changes (set its `version` to the new
   version), and makes the intro (`ui/intro.js`) and the update card (`ui/update.html`, `ui/update.js`) better than the
   last version.
4. Safety: everything goes to the Trash (`shell.trashItem`) by default; emptying the Trash is separate and confirmed.
   Every path that moves passes `lib/safety.js` (a hard allowlist of roots inside the home; never /System, /Library
   outside the home, app bundles, or symlink escapes). Never widen it without a unit test for the new root.
5. Run long commands in the background.
6. Never commit signing keys, `.p12` files, tokens or other secrets.
7. Release = bump `version` in `package.json` (and `package-lock.json`), rewrite `RELEASE_NOTES.md` for users (the
   bullets of the release commit too), push to `main`.
8. Motion: transform and opacity only, driven by `requestAnimationFrame` at the display's own rate; springs
   (`ui/spring.js`) integrate real elapsed time and their loop stops when everything settles. Nothing loops at rest.
   `test/frames.js` checks it.
9. `npm test` must pass before every release, and look at fresh screenshots (`npm run shots`, 2x), light and dark.
10. Every scan and clean runs in the main process or the scan worker (`lib/scanwork.js`), never on the page.

## Code map

- `main.js`: the main process: settings, the window, the scan worker jobs (with cancel and streamed progress), every
  IPC, the films, the update card, the menu-bar icon, the weekly reminder, the launch guard, and the release gate's self
  test (`YCL_SELFTEST=1`, which cleans only a scratch home). Test switches (dev builds only): `YCL_TEST`, `YCL_HOME`
  (a fake home), `YCL_FAKE_TRASH`, `YCL_FAKE_DEFAULTS`, `YCL_USERDATA`, `YCL_FAKE_DISK`, `YCL_FAKE_FDA`, `YCL_NO_FILMS`.
- `preload.js`: the only bridge (`window.ycl`).
- `lib/`: `safety.js` (the allowlist), `scan.js` (du, the junk finder, Space Lens, duplicates; pure Node),
  `scanwork.js` (the worker), `trash.js` (trash, undo, empty), `tidy.js` (Tidy Mac items, the defaults runners, the
  Desktop tidy), `login.js` (launch agents), `settings.js`, `whatsnew.js`, `updater.js` (from YourperDock),
  `procs.js`/`procwork.js` (helper processes on a worker thread), `liveui.js` and `uiapi.js` (1.1, live UI updates).
- `ui/`: `index.html`, `app.css`, `app.js` (the window), `intro.*`, `whatsnew.*`, `update.*`, `film.css`, `maison.css`,
  `flow.js` (flow hover and icons), `spring.js`, `uisounds.js`, `format.js`.
- `test/`: `run.js` runs everything; `fakehome.js` builds a fake home; `boot.js` boots the app on one. `unit.js`,
  `smoke.js` (plus the self test), `flow.js`, `frames.js`, `shots2x.js`.
- `scripts/icon.js` renders the icon (Playwright), `scripts/icns.py` makes the icns.

## Unverified on a real Mac (check when you can)

- `_HIHideMenuBar` written with `defaults` may need a log out, or apps to reopen, before the menu bar hides.
- Full Disk Access detection reads Safari's and Mail's folders; the Trash may need it to be emptied directly (Finder is
  the fallback).
- Undo after `shell.trashItem` finds the item in ~/.Trash by name; if macOS renames it differently, Put Back in Finder
  still works.

## Live UI updates (1.1)

Screens can ship like a website deploy, without a release.

- **How a UI-only change ships:** change files under `ui/`, `fonts/` or `build/icon.png` and push to `main`. No version
  bump. `.github/workflows/live-ui.yml` runs `test/liveui.js`, packs the interface with `scripts/liveui-pack.js`
  (`ui-<n>.zip` plus `manifest.json`: `n` = the workflow run number, `sha256`, `size`, `minShell`, `appVersion`, `files`)
  and uploads both to the rolling prerelease `ui-live` (never Latest: the updater reads releases/latest). Apps pick it up
  within minutes (1.1.2) and use it the next time a window loads.
- **CI speed (1.1.2):** depth-1 checkout plus only the `v<version>` tag (`--base-check` diffs two trees), the runner's own
  Node (no setup-node, no npm install), `test/liveui.js` and `node --check` on every `ui/` script, then the uploads (zip
  first; the release is made only when the upload finds none). About 15 s from push to published; the "Check what apps
  will read" step runs after publishing.
- It only publishes when everything changed since the tag of the current `package.json` version (`v<version>`) is
  interface, docs, tests or workflows (`--base-check`). If `main.js`, `preload.js` or `lib/` changed too, or the version
  is not released yet, it skips and the change ships with the next full release.
- **Never live:** `main.js`, `preload.js`, `lib/` (scans, cleaning, `safety.js`). A bundle can only hold `LIVE_PATHS`
  files of interface types (`lib/liveui.js` `safeEntry`). Rule 10 still holds: a live page can only ask the main process
  through the same preload, so it can never scan or clean on its own.
- **The preload API:** `UI_API` in `lib/uiapi.js` (the manifest's `minShell`). Bump it whenever the preload's channels or
  methods change (or what main answers on them in a way pages rely on), and update `PRELOAD_SHA256` (`sha256sum preload.js`);
  `test/liveui.js` fails until you do. A bundle with a higher `minShell` only goes to apps that have the new preload.
- **App side:** `lib/liveui.js`. Every page loads through `loadUI(win, file)` / `UI(file)` in `main.js`, from
  `userData/ui/<n>/ui/` when a good bundle is there (the bundle keeps the repo layout, so `../fonts` and `../build` work),
  else from the built-in `ui/`. A bundle built for an older app version than the one running is ignored (the built-in
  interface is newer). The films and the update card take it the next time they open.
- **Cadence (1.1.2):** `start()` 5 s after the window paints, then every 10 minutes (unref'd), plus `nudge()` on app
  `activate` and the window's `focus`, at most every 2 minutes and never while a check runs. The manifest is a
  conditional GET (`If-None-Match` / `If-Modified-Since`, forwarded across the redirect; GitHub's release CDN answers
  304, checked 2026-12-03); the validators are saved in `live.json` only once a manifest got its answer, so a failed zip
  is fetched in full next time. (1.1.2)
- **Applying (1.1.2, `refreshLive` in `main.js`):** the open window reloads onto a new bundle while it is hidden or
  minimized and nothing runs (as before), and now also while it is on screen once it has had no input (`input-event`)
  for `liveIdle()` (60 s), no job runs (`running`), no work IPC is in flight (`workInFlight`, channels in `WORK_CH`) and
  `window.__ycl.busy` in `ui/app.js` is false (cleaning, a sheet, an Undo toast, typed text, or the screen in front
  shows a scan's results a reload would drop). It comes back on the same screen and scroll (`s`, `y`) with `live=1`, so
  the page skips its entrances for its first second. While it waits it looks again when the idle time would be up (at
  least every 5 s), and on blur. Test overrides (dev builds only): `YCL_LIVEUI_FIRST`, `YCL_LIVEUI_EVERY`,
  `YCL_LIVEUI_NUDGE`, `YCL_LIVEUI_IDLE`, `YCL_LIVEUI_RETRY`; `test/liveui.js` and `test/liveui-e2e.js` cover it.
- **Safety:** a window on a live bundle that fails to load, crashes, or throws an uncaught error in its first 10 s is a
  strike; two strikes mark the bundle bad (`userData/ui/live.json`) and every window reloads on the built-in interface.
  Settings, About shows "Interface n (live)" and offers Use the built-in interface. No network in tests or the self test
  unless `YCL_LIVEUI_BASE` points at a fake server (`test/liveui.js`, `test/liveui-e2e.js`).
- Rule 3 (What's new, the intro, the update card) still applies to full releases only. A live UI push does not rewrite
  `WHATS_NEW` or bump the version.

## Signing and notarization (1.1.1)

- With the secret `CSC_LINK` (base64 .p12, "Developer ID Application: Nauman Munir (F44TV4P765)") and `CSC_KEY_PASSWORD`,
  `build.yml` lets electron-builder sign every binary inside out with the hardened runtime, a secure timestamp and
  `build/entitlements.mac.plist` (app: JIT, unsigned executable memory, Apple Events for System Events and Finder) or
  `build/entitlements.mac.inherit.plist` (helpers: JIT, unsigned executable memory). It notarizes with `APPLE_ID`,
  `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` and staples before the zip is made; the DMG is signed, notarized and
  stapled by `.github/ci/devid.sh`. A failed notarization fails the run. No `CSC_LINK`: the old ad-hoc path.
- Add an entitlement only with a unit test (`test/unit.js` pins the exact lists).
- The updater accepts any newer copy by version, size and sha256, never by signature, so ad-hoc copies update to
  signed ones. The update card's seal reads the running copy's own signature (`readSigner` in `lib/updater.js`).
