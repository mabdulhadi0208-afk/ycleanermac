// A fake home folder with realistic junk, for the tests and the screenshots. Big files are sparse (ftruncate), so a
// "1.4 GB" cache costs nothing on disk. Returns { root, home, trash, userData, defaults, outside }.
const fs = require('fs'), path = require('path'), os = require('os');
const DAY = 86400000;
function make(opts = {}) {
  const root = opts.root || fs.mkdtempSync(path.join(os.tmpdir(), 'ycl-home-')); const home = path.join(root, 'home');
  const age = (p, d) => { if (d) { const t = new Date(Date.now() - d * DAY); fs.utimesSync(p, t, t); } };
  const big = (rel, bytes, d) => { const p = path.join(home, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); const fd = fs.openSync(p, 'w'); fs.ftruncateSync(fd, Math.round(bytes)); fs.closeSync(fd); age(p, d); return p; };
  const txt = (rel, s, d) => { const p = path.join(home, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); age(p, d); return p; };
  const dir = (rel) => fs.mkdirSync(path.join(home, rel), { recursive: true });
  // caches (com.apple.bird is iCloud and must be skipped; Homebrew and the browsers are their own categories)
  big('Library/Caches/com.spotify.client/Data/cache.bin', 1.42e9); big('Library/Caches/com.tinyspeck.slackmacgap/Cache.db', 612e6);
  big('Library/Caches/com.figma.Desktop/blob', 388e6); big('Library/Caches/com.apple.bird/keep.db', 50e6); big('Library/Caches/Homebrew/downloads/node.tar.gz', 210e6);
  big('Library/Caches/Google/Chrome/Default/Cache/data_1', 940e6); big('Library/Caches/com.apple.Safari/cache.db', 120e6); big('Library/Caches/Firefox/Profiles/x.default/cache2/a', 310e6);
  big('Library/Application Support/Google/Chrome/Default/Code Cache/js/index', 180e6); big('Library/Application Support/Google/Chrome/Default/History', 40e6);
  big('Library/Caches/pip/http/x', 95e6); big('.npm/_cacache/content-v2/sha512/aa', 720e6); big('Library/Caches/Yarn/v6/x', 260e6);
  // logs (yCleaner's own log folder is skipped)
  big('Library/Logs/DiagnosticReports/Old.crash', 4e6); big('Library/Logs/com.docker.backend/backend.log', 133e6); txt('Library/Logs/yCleaner/ycleaner.log', 'mine');
  // Xcode: DerivedData, one old and one new archive, two device-support versions (the newest stays)
  big('Library/Developer/Xcode/DerivedData/MyApp-abc/Build/x.o', 2.1e9); big('Library/Developer/Xcode/DerivedData/Widget-def/Build/y.o', 640e6);
  const a1 = big('Library/Developer/Xcode/Archives/2025-01-10/MyApp 1.0.xcarchive/Info.plist', 380e6, 300); age(path.dirname(a1), 300);
  const a2 = big('Library/Developer/Xcode/Archives/2026-11-20/MyApp 2.0.xcarchive/Info.plist', 390e6, 5); age(path.dirname(a2), 5);
  big('Library/Developer/Xcode/iOS DeviceSupport/16.4 (20E247)/Symbols/x', 3.2e9); big('Library/Developer/Xcode/iOS DeviceSupport/18.1 (22B83)/Symbols/x', 3.4e9);
  // an iOS backup (listed, never ticked)
  big('Library/Application Support/MobileSync/Backup/00008110-001A/Manifest.db', 8.4e9, 400);
  // Mail downloads
  big('Library/Containers/com.apple.mail/Data/Library/Mail Downloads/A1B2/Contract.pdf', 3.1e6);
  // Downloads: installers (one too new), an unpacked zip, and duplicates
  big('Downloads/Figma-125.dmg', 240e6, 40); big('Downloads/Docker.dmg', 690e6, 12); big('Downloads/Fresh.dmg', 90e6, 1); big('Downloads/Zoom.pkg', 110e6, 60);
  big('Downloads/Assets.zip', 52e6, 3); dir('Downloads/Assets'); txt('Downloads/Assets/readme.txt', 'x');
  const dup = Buffer.alloc(300000, 7);
  for (const [rel, d] of [['Downloads/Brochure.pdf', 20], ['Documents/Brochure.pdf', 10], ['Desktop/Brochure copy.pdf', 2]]) { const p = path.join(home, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, dup); age(p, d); }
  const ph = Buffer.alloc(2400000, 3);
  for (const [rel, d] of [['Pictures/IMG_2041.heic', 90], ['Downloads/IMG_2041.heic', 30]]) { const p = path.join(home, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, ph); age(p, d); }
  const near = Buffer.alloc(300000, 7); near[200000] = 1; fs.writeFileSync(path.join(home, 'Documents/Brochure v2.pdf'), near);   // same size and start, different content
  // Desktop: old and new screenshots, loose files, a folder
  big('Desktop/Screenshot 2026-08-01 at 10.12.44.png', 2.4e6, 120); big('Desktop/Screenshot 2026-11-28 at 09.00.01.png', 2.1e6, 2); big('Desktop/Screen Recording 2026-06-02.mov', 88e6, 180);
  txt('Desktop/notes.txt', 'hello', 10); txt('Desktop/todo.md', '- tidy', 40); dir('Desktop/Projects');
  // big and old files for Space Lens
  big('Movies/Wedding raw.mov', 14.2e9, 400); big('Movies/Trip 2023.mp4', 3.1e9, 500); big('Documents/VM/Windows.vmdk', 22e9, 300); big('Music/Library.musiclibrary/x', 1.2e9);
  // the Trash
  big('.Trash/Old Keynote.key', 160e6); big('.Trash/Untitled.mov', 340e6);
  // launch agents
  dir('Library/LaunchAgents');
  const plist = (label, prog, run) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>Label</key><string>${label}</string><key>ProgramArguments</key><array><string>${prog}</string><string>--background</string></array><key>RunAtLoad</key><${run ? 'true' : 'false'}/></dict></plist>\n`;
  txt('Library/LaunchAgents/com.google.keystone.agent.plist', plist('com.google.keystone.agent', '/Applications/Google Chrome.app/Contents/Frameworks/Updater.app/Contents/MacOS/GoogleSoftwareUpdateAgent', true));
  txt('Library/LaunchAgents/com.spotify.webhelper.plist', plist('com.spotify.webhelper', '/Applications/Spotify.app/Contents/MacOS/SpotifyWebHelper', true));
  txt('Library/LaunchAgents/homebrew.mxcl.postgresql@16.plist', plist('homebrew.mxcl.postgresql@16', '/opt/homebrew/opt/postgresql@16/bin/postgres', false));
  // traps for the safety tests: a folder outside the home, and a symlink to it inside Caches; an app bundle in the home
  const outside = path.join(root, 'outside'); fs.mkdirSync(outside, { recursive: true }); fs.writeFileSync(path.join(outside, 'precious.txt'), 'do not touch');
  try { fs.symlinkSync(outside, path.join(home, 'Library/Caches/evil-link')); } catch {}
  dir('Applications/Thing.app/Contents'); txt('Downloads/Tool.app/Contents/Info.plist', 'x');
  const trash = path.join(root, 'trash'), userData = path.join(root, 'userData'), defaults = path.join(root, 'defaults.json');
  fs.mkdirSync(trash, { recursive: true }); fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(defaults, JSON.stringify({ 'com.apple.dock': { autohide: { type: 'bool', value: false }, tilesize: { type: 'int', value: 64 } } }));
  return { root, home, trash, userData, defaults, outside };
}
// the environment that points a copy of yCleaner at a fake home
const env = (f, extra = {}) => ({ YCL_TEST: '1', YCL_HOME: f.home, YCL_FAKE_TRASH: f.trash, YCL_USERDATA: f.userData, YCL_FAKE_DEFAULTS: f.defaults, ...extra });
module.exports = { make, env };
