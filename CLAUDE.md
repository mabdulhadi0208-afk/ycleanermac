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
  `procs.js`/`procwork.js` (helper processes on a worker thread).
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
