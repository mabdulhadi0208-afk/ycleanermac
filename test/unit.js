// Unit tests (plain Node, no Electron): the safety gate (refuses /System, /Library, symlink escapes and app bundles),
// size formatting, the junk finder, Space Lens, duplicate detection, Tidy Mac with restore, the Desktop tidy with undo,
// Login Items backup and restore, trash and undo, springs, settings, What's new, the workflow shape, and no emoji
// anywhere. Everything runs on a fake home in a temp folder. Writes /tmp/ycl-unit.log.
const fs = require('fs'), path = require('path');
const LOGF = '/tmp/ycl-unit.log'; try { fs.unlinkSync(LOGF); } catch {}
let fails = 0; const log = m => { console.log(m); fs.appendFileSync(LOGF, m + '\n'); };
const ok = (c, m) => { log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ROOT = path.join(__dirname, '..');
const Safety = require('../lib/safety.js'), Scan = require('../lib/scan.js'), F = require('../ui/format.js'), TidyLib = require('../lib/tidy.js'), { LoginAgents, parseXmlPlist, nameFor } = require('../lib/login.js');
const { Trash } = require('../lib/trash.js'), SP = require('../ui/spring.js'), Settings = require('../lib/settings.js'), WN = require('../lib/whatsnew.js'), Fake = require('./fakehome.js');
(async () => {
  const f = Fake.make(), H = f.home, J = (...a) => path.join(H, ...a);

  /* the safety gate */
  const refuse = [['/System/Library/CoreServices/Finder.app', '/System'], ['/Library/Caches/com.apple.x', '/Library outside the home'], ['/Applications/Safari.app', '/Applications'], ['/usr/bin/true', '/usr'],
    [J('Applications/Thing.app'), 'an app bundle in the home'], [J('Applications/Thing.app/Contents'), 'inside an app bundle'], [J('Downloads/Tool.app'), 'an app in Downloads'],
    [J('Library/Caches/evil-link/precious.txt'), 'a file through a symlink out of the home'], [J('Library/Caches/evil-link'), 'a symlink pointing out of the home'],
    [J('Library/Caches'), 'a root itself'], [J('Library/Preferences/com.apple.dock.plist'), 'Preferences (not a root)'], [J('Library/Caches/../Preferences/x'), 'a path with ..'],
    [J('Library/Application Support/Google/Chrome/Default/History'), 'a browser profile (only its caches are allowed)'], [H, 'the home itself'], ['relative/path', 'a relative path'], [path.join(f.root, 'outside', 'precious.txt'), 'outside the home']];
  for (const [p, what] of refuse) { const r = Safety.check(p, H); ok(!r.ok, `safety refuses ${what} (${r.why || 'allowed!'})`); }
  const allow = [J('Library/Caches/com.spotify.client'), J('Library/Logs/com.docker.backend'), J('Downloads/Docker.dmg'), J('Library/Application Support/Google/Chrome/Default/Code Cache'), J('Library/Developer/Xcode/DerivedData/MyApp-abc'), J('.npm/_cacache/content-v2')];
  for (const p of allow) ok(Safety.check(p, H).ok, 'safety allows ' + path.relative(H, p));
  // a symlinked root that leads out of the home is refused too
  fs.mkdirSync(path.join(f.root, 'elsewhere', 'x'), { recursive: true }); fs.symlinkSync(path.join(f.root, 'elsewhere'), J('Music/Linked')); 
  ok(!Safety.check(J('Music/Linked/x'), H).ok, 'safety refuses a path through a symlinked folder that leaves the home');
  ok(Safety.ROOTS.every(r => typeof r !== 'string' || (!r.startsWith('/') && !r.includes('..'))), 'every allowed root is relative to the home');

  /* sizes */
  const sz = [[0, 'Zero KB'], [1, '1 byte'], [999, '999 bytes'], [1000, '1 KB'], [1.5e6, '1.5 MB'], [999.6e6, '1 GB'], [8.4e9, '8.4 GB'], [12.345e9, '12.3 GB'], [1.5e12, '1.5 TB'], [-5, 'Zero KB'], [NaN, 'Zero KB']];
  for (const [b, want] of sz) ok(F.size(b) === want, `size ${b} reads ${want} (${F.size(b)})`);
  ok(F.parts(6.4e9).n === 6.4 && F.parts(6.4e9).unit === 'GB' && F.count(1, 'item') === '1 item' && F.count(1200, 'item') === '1,200 items', 'size parts and counts');

  /* the junk finder */
  const r = await Scan.scanJunk(H, { now: Date.now() }); const cat = id => r.cats.find(c => c.id === id); const names = id => (cat(id) ? cat(id).items.map(i => i.name) : []);
  ok(names('caches').includes('com.spotify.client') && !names('caches').includes('com.apple.bird') && !names('caches').includes('Homebrew') && !names('caches').includes('evil-link') && !names('caches').includes('Google'), 'caches: app caches in, iCloud, Homebrew, browsers and symlinks out');
  ok(names('logs').includes('com.docker.backend') && !names('logs').includes('yCleaner'), 'logs: app logs in, yCleaner\'s own out');
  ok(names('xcode').includes('MyApp-abc') && names('xcode').includes('MyApp 1.0.xcarchive') && !names('xcode').includes('MyApp 2.0.xcarchive') && names('xcode').includes('16.4 (20E247)') && !names('xcode').includes('18.1 (22B83)'), 'Xcode: DerivedData, archives over 90 days, all but the newest device support');
  ok(cat('backups') && cat('backups').never && cat('backups').on === false && cat('backups').items.length === 1, 'iOS backups are listed and never ticked');
  ok(!cat('sims') && !cat('brew'), 'simulators and Homebrew only appear when their tools are present');
  const r2 = await Scan.findJunk(H, { now: Date.now(), brew: true, xcrun: true }); ok(!r2.cats.find(c => c.id === 'sims') && r2.cats.find(c => c.id === 'brew').kind === 'command', 'with brew, Homebrew is a command category; simulators need the Devices folder');
  ok(names('dev').length === 3 && names('browsers').includes('Chrome Code Cache') && names('browsers').includes('Safari cache') && !cat('browsers').items.some(i => /History/.test(i.path)), 'dev and browser caches, never a profile file');
  ok(names('installers').includes('Docker.dmg') && names('installers').includes('Zoom.pkg') && names('installers').includes('Assets.zip') && !names('installers').includes('Fresh.dmg'), 'installers: older than 7 days, and zips next to their folder');
  ok(names('shots').includes('Screenshot 2026-08-01 at 10.12.44.png') && !names('shots').includes('Screenshot 2026-11-28 at 09.00.01.png'), 'screenshots over 30 days only');
  ok(names('mail').length === 1 && cat('trash').kind === 'empty' && cat('trash').items.length === 2, 'Mail downloads and the Trash');
  ok(Math.abs(cat('caches').size - 2.42e9) < 1e6 && r.total > 20e9, `sizes add up (${F.size(r.total)})`);
  ok(r.cats.every(c => c.items.every(i => c.kind === 'command' || Safety.check(i.path, H).ok)), 'every item the finder lists passes the safety gate');
  // cancel stops a scan
  const job = { cancelled: false, tick() { this.n = (this.n || 0) + 1; if (this.n > 2) this.cancelled = true; } }; const rc = await Scan.scanJunk(H, {}, job); ok(rc.cancelled === true, 'a scan stops when cancelled');

  /* Space Lens */
  const L = await Scan.lens(H); ok(L.children[0].name === 'Library' && L.children.find(c => c.name === 'Documents').size >= 22e9, 'Space Lens sizes every top folder');
  ok(L.top[0].name === 'Windows.vmdk' && L.old.some(x => x.name === 'Wedding raw.mov') && !L.old.some(x => x.size < 500e6), 'largest files, and large and old ones (over 500 MB, 6 months)');
  ok(!L.children.some(c => c.name === 'outside'), 'Space Lens never follows a symlink out');

  /* duplicates */
  const D = await Scan.dupes(['Downloads', 'Documents', 'Desktop', 'Pictures'].map(x => J(x)));
  const br = D.groups.find(g => g.files.some(x => x.name === 'Brochure.pdf'));
  ok(D.groups.length === 2 && br && br.files.length === 3, `duplicates: two groups, three brochures (${D.groups.map(g => g.files.length).join(', ')})`);
  ok(br.keep === J('Desktop/Brochure copy.pdf'), 'the newest copy is kept by default');
  ok(!D.groups.some(g => g.files.some(x => x.name === 'Brochure v2.pdf')), 'same size and same start, different content: not a duplicate');
  fs.linkSync(J('Pictures/IMG_2041.heic'), J('Documents/hardlink.heic')); const D2 = await Scan.dupes([J('Documents'), J('Pictures')]); ok(!D2.groups.length, 'a hard link to the same file is not a duplicate');

  /* trash and undo */
  const T = Trash({ home: H, fakeDir: f.trash });
  const t1 = await T.trash(J('Downloads/Docker.dmg')); ok(t1.ok && fs.existsSync(path.join(f.trash, 'Docker.dmg')) && !fs.existsSync(J('Downloads/Docker.dmg')), 'trash moves an item to the trash');
  const t2 = await T.trash('/System/Library'); const t3 = await T.trash(J('Library/Caches/evil-link/precious.txt')); ok(!t2.ok && !t3.ok && fs.existsSync(path.join(f.outside, 'precious.txt')), 'trash refuses /System and a symlink escape, and the outside file is untouched');
  ok(T.undo([t1]) === 1 && fs.existsSync(J('Downloads/Docker.dmg')), 'undo puts it back');
  fs.writeFileSync(path.join(f.trash, 'junk.txt'), 'x'); const e = T.empty((p) => fs.statSync(p).size); ok(e.ok && fs.readdirSync(f.trash).length === 0, 'emptying the (fake) Trash empties only the Trash');

  /* Tidy Mac */
  const store = {}; const runner = TidyLib.FakeRunner(f.defaults);
  const Tidy = TidyLib.Tidy({ runner, home: H, load: () => store.s, save: (s) => (store.s = JSON.parse(JSON.stringify(s))) });
  await Tidy.apply('dockAutohide'); let db = runner.db();
  ok(db['com.apple.dock'].autohide.value === true && db['com.apple.dock']['autohide-delay'].value === 0 && runner.restarts.includes('Dock'), 'Tidy applies the Dock autohide and restarts the Dock');
  await Tidy.apply('desktopIcons'); await Tidy.apply('screenshots'); db = runner.db();
  ok(db['com.apple.finder'].CreateDesktop.value === false && db['com.apple.screencapture'].location.value === J('Pictures/Screenshots') && fs.existsSync(J('Pictures/Screenshots')), 'desktop icons hidden, screenshots go to Pictures, Screenshots');
  await Tidy.restore('dockAutohide'); db = runner.db();
  ok(db['com.apple.dock'].autohide.value === false && !('autohide-delay' in db['com.apple.dock']) && db['com.apple.dock'].tilesize.value === 64, 'restore puts back the old value and deletes keys that did not exist');
  const n = await Tidy.restoreAll(); db = runner.db();
  ok(n === 2 && !('CreateDesktop' in (db['com.apple.finder'] || {})) && !('location' in (db['com.apple.screencapture'] || {})) && Tidy.state().every(s => !s.on), 'Restore all undoes every change');
  ok(TidyLib.ITEMS.every(i => TidyLib.what(i, H).every(l => /^(defaults write|killall|mkdir -p)/.test(l))), 'every Tidy item can say exactly what it runs');
  ok(TidyLib.ITEMS.some(i => i.writes.some(w => w[0] === 'NSGlobalDomain' && w[1] === '_HIHideMenuBar')) && TidyLib.ITEMS.find(i => i.id === 'finder').writes.length === 5, 'the menu bar and Finder items carry their keys');
  // the Desktop tidy
  const plan = TidyLib.planDesktop(H); const m = TidyLib.tidyDesktop(H);
  ok(plan.length === m.length && m.length >= 4 && fs.existsSync(J('Desktop/Projects')) && !fs.existsSync(J('Desktop/notes.txt')) && fs.readdirSync(J('Desktop/Tidied')).length >= 1, `the Desktop tidy moves loose files into dated folders (${m.length}) and leaves folders`);
  ok(TidyLib.undoDesktop(m) === m.length && fs.existsSync(J('Desktop/notes.txt')) && !fs.existsSync(J('Desktop/Tidied')), 'Undo puts every file back and removes the empty folders');

  /* Login Items */
  const backup = path.join(f.userData, 'LaunchAgents (switched off)'); const LA = LoginAgents({ home: H, backupDir: backup });
  let list = await LA.list(); ok(list.filter(a => a.mine).length === 3 && list.every(a => a.on || a.system), 'three launch agents, all on');
  ok(list.find(a => a.file === 'com.spotify.webhelper.plist').name === 'Spotify' && nameFor({ Label: 'homebrew.mxcl.postgresql@16' }, 'x') .length > 0, 'friendly names from the app or the label');
  await LA.disable('com.spotify.webhelper.plist'); list = await LA.list();
  ok(!fs.existsSync(J('Library/LaunchAgents/com.spotify.webhelper.plist')) && fs.existsSync(path.join(backup, 'com.spotify.webhelper.plist')) && list.find(a => a.file === 'com.spotify.webhelper.plist').on === false, 'switching off moves the plist into the backup folder');
  await LA.enable('com.spotify.webhelper.plist'); ok(fs.existsSync(J('Library/LaunchAgents/com.spotify.webhelper.plist')) && !fs.existsSync(path.join(backup, 'com.spotify.webhelper.plist')), 'switching on restores it');
  let threw = 0; for (const bad of ['../../etc/passwd.plist', '/etc/x.plist', 'nope.txt']) { try { await LA.disable(bad); } catch { threw++; } } ok(threw === 3, 'Login Items refuses paths that are not a launch agent file');
  ok(parseXmlPlist('<key>Label</key><string>a&amp;b</string><key>RunAtLoad</key><true/>').Label === 'a&b', 'the plist reader unescapes');

  /* springs, settings, What's new */
  const s60 = SP.simulate(SP.SPRINGS.ring, 0, 1, 60, 3000), s240 = SP.simulate(SP.SPRINGS.ring, 0, 1, 240, 3000);
  ok(Math.abs(s60.settleMs - s240.settleMs) < 40 && Math.abs(s60.end - 1) < 1e-3, `springs settle the same at 60 and 240 Hz (${Math.round(s60.settleMs)} / ${Math.round(s240.settleMs)} ms)`);
  ok(Math.max(...SP.simulate(SP.SPRINGS.pop, 0, 1, 120, 2000).path.map(p => p[1])) < 1.12, 'springs overshoot only a little (toned down)');
  const st = Settings.sanitize({ theme: 'neon', motion: 'x', updater: { pollSeconds: 5 }, ticks: { caches: false, 'bad key': true } });
  ok(st.theme === 'auto' && st.motion === true && st.updater.pollSeconds === 1800 && st.ticks.caches === false && !('bad key' in st.ticks), 'settings sanitize');
  ok(WN.WHATS_NEW.version === require('../package.json').version && WN.wantsWhatsNew(WN.WHATS_NEW.version, '') && !WN.wantsWhatsNew(WN.WHATS_NEW.version, WN.WHATS_NEW.version) && WN.WHATS_NEW.items.length >= 3, 'What\'s new is for this version and plays once');

  /* 1.1.1: Developer ID signing. The seal reads the copy's own signature; ad-hoc and unsigned copies get none */
  const { _parseSigner: PS } = require('../lib/updater.js');
  const devid = 'Executable=/Applications/yCleaner.app/Contents/MacOS/yCleaner\nAuthority=Developer ID Application: Nauman Munir (F44TV4P765)\nAuthority=Developer ID Certification Authority\nAuthority=Apple Root CA\nTimestamp=1 Dec 2026\nTeamIdentifier=F44TV4P765\n';
  const sg = PS(devid, '/Applications/yCleaner.app: accepted\nsource=Notarized Developer ID\n');
  ok(sg && sg.name === 'Nauman Munir' && sg.team === 'F44TV4P765' && sg.ours && sg.notarized, 'a Developer ID copy reads as signed by Nauman Munir, notarized');
  ok(PS(devid, 'rejected') && !PS(devid, 'rejected').notarized, 'signed but not notarized says so');
  ok(PS('Signature=adhoc\nTeamIdentifier=not set\n', '') === null && PS('', '') === null, 'ad-hoc and unsigned copies get no seal');
  const mac = require('../package.json').build.mac;
  ok(mac.hardenedRuntime === true && mac.identity === undefined && /entitlements\.mac\.plist$/.test(mac.entitlements) && /inherit/.test(mac.entitlementsInherit), 'the mac build signs with the hardened runtime and the entitlements (CI picks the identity)');
  const ent = fs.readFileSync(path.join(ROOT, 'build/entitlements.mac.plist'), 'utf8'), inh = fs.readFileSync(path.join(ROOT, 'build/entitlements.mac.inherit.plist'), 'utf8');
  const keys = x => [...x.matchAll(/<key>([^<]+)<\/key>/g)].map(m => m[1]).sort().join(' ');
  ok(keys(ent) === 'com.apple.security.automation.apple-events com.apple.security.cs.allow-jit com.apple.security.cs.allow-unsigned-executable-memory', 'the app asks only for JIT, unsigned executable memory and Apple Events');
  ok(keys(inh) === 'com.apple.security.cs.allow-jit com.apple.security.cs.allow-unsigned-executable-memory', 'the helpers ask only for what V8 needs');
  const wf0 = fs.readFileSync(path.join(ROOT, '.github/workflows/build.yml'), 'utf8');
  ok(/secrets\.CSC_LINK/.test(wf0) && /devid\.sh check-app/.test(wf0) && /devid\.sh notarize dist\/yCleaner-mac-arm64\.dmg/.test(wf0) && /devid\.sh staple/.test(wf0) && /-c\.mac\.identity=null/.test(wf0) && wf0.indexOf('check-app') < wf0.indexOf('ditto -c -k'), 'the workflow signs with Developer ID, notarizes and staples before zipping, and keeps the ad-hoc fallback');
  /* the release workflow: block style, no flow maps holding ${{ }} */
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/build.yml'), 'utf8');
  const bare = wf.replace(/\$\{\{[^}]*\}\}/g, 'EXPR');
  ok(!/\{\s*[\w-]+\s*:/.test(bare) && !/\{[^}\n]*EXPR/.test(bare.replace(/\$\{?EXPR/g, '')), 'the workflow uses block style only (no flow maps, none holding an expression)');
  ok(/yCleaner-mac-arm64\.dmg/.test(wf) && /YCL_SELFTEST=1/.test(wf) && /ubuntu-latest/.test(wf) && /macos-latest/.test(wf), 'the workflow builds, self tests and publishes the DMG and zip');

  /* no emoji anywhere */
  const files = []; const walk = (dd) => { for (const e of fs.readdirSync(dd, { withFileTypes: true })) { if (['node_modules', '.git', 'dist', 'fonts', 'build', 'assets'].includes(e.name)) continue; const p = path.join(dd, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|html|css|md|json|sh|yml|py)$/.test(e.name) && e.name !== 'package-lock.json') files.push(p); } };
  walk(ROOT);
  const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}]/u;
  const bad = files.filter(p => EMOJI.test(fs.readFileSync(p, 'utf8')));
  ok(bad.length === 0, `no emoji in the app, tests or notes (${files.length} files${bad.length ? ': ' + bad.map(p => path.relative(ROOT, p)).join(', ') : ''})`);
  fs.rmSync(f.root, { recursive: true, force: true });
  log(fails ? `FAILED ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { ok(false, 'crashed: ' + e.stack); process.exit(1); });
