# yCleaner

A calmer, cleaner Mac. yCleaner finds what is safe to clean, hides what you do not need to see, and keeps every change
undoable. Part of the Lumen family, in the same Maison look: warm paper, deep ink, one emerald.

Download for Mac (Apple silicon): https://github.com/mabdulhadi0208-afk/ycleanermac/releases/latest/download/yCleaner-mac-arm64.dmg

Since 1.1.1 yCleaner is signed with a Developer ID and notarized by Apple: it opens with a double-click, and macOS keeps
its permissions (Full Disk Access) across updates.

## What it does

- **Clean**: a big storage ring for your disk, and one button to scan.
- **Smart Clean**: user caches, app logs, Xcode leftovers (DerivedData, archives older than 90 days, old device support,
  unavailable simulators), old iOS backups (listed, never ticked for you), the Homebrew cache, npm, yarn and pip caches,
  browser caches (Chrome, Brave, Edge, Arc, Firefox, Safari; never profiles, history or passwords), old installers in
  Downloads, old screenshots on the Desktop, Mail downloads and the Trash. Tick what goes.
- **Space Lens**: the biggest folders and files in your home as a list or a map, plus large files you have not opened
  in six months. Reveal in Finder or move to the Trash.
- **Duplicates**: identical files in Downloads, Documents, Desktop and Pictures, matched by size and then by content.
  The newest copy stays.
- **Tidy Mac**: hide desktop icons, hide recent apps in the Dock, a faster auto-hiding Dock, a minimal Dock, hide the
  menu bar, show file extensions, screenshots to Pictures, a cleaner Finder, and a Desktop tidy with Undo. Each one shows
  exactly what it runs first, and Restore all puts everything back.
- **Login Items and Background**: launch agents with an on and off switch (off moves the file into a backup folder),
  and the apps that open at login.
- **Settings**: theme (auto, paper, ink), interface sounds, motion, a menu-bar icon, a weekly reminder, and updates.

## Safety

- Everything goes to the Trash first, so it can come back. Emptying the Trash is a separate step you confirm.
- yCleaner only touches a fixed list of folders inside your home (`lib/safety.js`). It never touches /System, /Library
  outside your home, app bundles, or anything a symlink points to outside those folders.
- Without Full Disk Access some folders (Safari, Mail, iOS backups) cannot be read; yCleaner says so and opens the
  right pane in System Settings.

## Develop

- `npm start` runs it, `npm test` runs every test (unit, smoke and self test on a fake home, flow contrast, frame time),
  `npm run shots` takes 2x screenshots of every screen, light and dark (`SHOTS=<dir>`).
- `node scripts/icon.js` renders the icon with Playwright.
- Release: bump `version` in `package.json` and push to `main`. `.github/workflows/build.yml` tests, builds, signs,
  runs the self test and publishes `yCleaner-mac-arm64.dmg` and `.zip`. With the `CSC_LINK` secret it signs with the
  Developer ID (hardened runtime, `build/entitlements.mac*.plist`) and notarizes and staples the app and the DMG
  (`.github/ci/devid.sh`, Apple ID secrets `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`); without it, ad-hoc.
