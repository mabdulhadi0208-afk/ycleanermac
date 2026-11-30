// Smoke test: boots the real app on a fake home and drives it through the page like a person would: the intro on first
// launch, the Clean home and its ring, Smart Clean (scan, untick one item, clean, everything lands in the fake trash,
// Undo puts it back), the Trash emptied only after confirming, Space Lens (drill in, move a file to the Trash, Undo),
// Duplicates (keep the newest, the rest to the Trash), Tidy Mac (apply with its sheet, restore all), Login Items
// (switch off into the backup, back on), and refusals of /System and a symlink escape over IPC. Then it runs the
// release gate's self test (YCL_SELFTEST=1) in a separate process, exactly as CI does on the Mac.
// Run: xvfb-run -a npx electron test/smoke.js --no-sandbox   (writes /tmp/ycl-smoke.log)
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const LOGF = '/tmp/ycl-smoke.log'; try { fs.unlinkSync(LOGF); } catch {}
let fails = 0; const log = m => { console.log(m); fs.appendFileSync(LOGF, m + '\n'); };
const ok = (c, m) => { log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const { app, main, fake } = require('./boot.js');
const { BrowserWindow, ipcMain } = require('electron');
const H = fake.home, J = (...a) => path.join(H, ...a);
const until = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { const v = await fn(); if (v) return v; } catch {} await wait(100); } return null; };
setTimeout(() => { log('TIMEOUT'); app.exit(1); }, 150000);
app.whenReady().then(async () => {
  try {
    const w = await until(() => main.mainWin && !main.mainWin.webContents.isLoading() && main.mainWin); ok(!!w, 'the window opens');
    const js = c => w.webContents.executeJavaScript(c);
    const intro = await until(() => main.introWin, 6000); ok(!!intro, 'the intro plays on first launch');
    if (intro) { await until(() => intro.webContents.executeJavaScript('!!window.__intro')); await intro.webContents.executeJavaScript('__intro.end()'); }
    ok(!!(await until(() => !main.introWin && main.S.introSeen, 5000)), 'skipping the intro closes it and it is not shown again');
    ok(!!(await until(() => js('document.querySelector("#usedN").textContent.includes("361")'), 4000)), 'the Clean home shows the disk in its ring (361 GB used)');
    // Smart Clean
    await js('__ycl.go("smart"); __ycl.scanJunk()');
    const cats = await until(() => js('__ycl.J && __ycl.J.cats.length && document.querySelectorAll("#cats .cat").length'), 20000); ok(cats >= 9, `Smart Clean lists its categories (${cats})`);
    const ticked = await js('[...document.querySelectorAll(".ck.on[data-cat]")].map(b=>b.dataset.cat)');
    ok(ticked.includes('caches') && ticked.includes('installers') && !ticked.includes('backups') && !ticked.includes('shots'), `safe categories are ticked, iOS backups and screenshots are not (${ticked.join(', ')})`);
    // untick one item inside caches, then clean
    await js('document.querySelector(\'.cat[data-c="caches"] .exp\').click()'); await wait(200);
    await js(`document.querySelector('.ck[data-p="${J('Library/Caches/com.figma.Desktop')}"]').click()`);
    await js('__ycl.clean()');
    ok(!!(await until(() => js('!document.querySelector("#jDone").hidden && document.querySelectorAll(".cdone").length'), 20000)), 'cleaning ticks off each category and shows the freed headline');
    const trashed = fs.readdirSync(fake.trash);
    ok(trashed.includes('com.spotify.client') && trashed.includes('Docker.dmg') && trashed.includes('MyApp-abc') && trashed.includes('Chrome cache') === false, `everything cleaned is in the (fake) trash (${trashed.length} items)`);
    ok(!fs.existsSync(J('Library/Caches/com.spotify.client')) && fs.existsSync(J('Library/Caches/com.figma.Desktop')) && fs.existsSync(J('Library/Caches/com.apple.bird')), 'the unticked item and iCloud\'s cache stay');
    ok(fs.existsSync(J('Library/Application Support/MobileSync/Backup/00008110-001A')) && fs.existsSync(J('Desktop/Screenshot 2026-08-01 at 10.12.44.png')) && fs.existsSync(J('Library/Application Support/Google/Chrome/Default/History')), 'backups, unticked screenshots and browser profiles are untouched');
    ok(fs.existsSync(path.join(fake.outside, 'precious.txt')), 'nothing outside the home was touched');
    const freed = await js('document.querySelector(".freed").textContent'); await wait(1600); const freed2 = await js('document.querySelector(".freed").textContent'); ok(/GB/.test(freed2), `the freed headline counts up to the total (${freed.trim()} -> ${freed2.trim()})`);
    await js('document.querySelector("#jUndo").click()'); await wait(800);
    ok(fs.existsSync(J('Library/Caches/com.spotify.client/Data/cache.bin')) && fs.existsSync(J('Downloads/Docker.dmg')), 'Undo puts every cleaned item back');
    // Empty Trash: refused without the confirmation, done after it
    fs.writeFileSync(path.join(fake.trash, 'kept.txt'), 'x');
    const r0 = await js('ycl.emptyTrash(false)'); ok(r0 && r0.ok === false && fs.existsSync(path.join(fake.trash, 'kept.txt')), 'emptying the Trash is refused without a confirmation');
    const ep = js('document.querySelector("#jEmptyTrash").click()'); await until(() => js('document.querySelector("#sheet").classList.contains("on")'), 3000);
    ok(/cannot be undone/.test(await js('document.querySelector("#sbox").textContent')), 'Empty Trash asks first, and says it cannot be undone');
    await js('__ycl.closeSheet(true)'); await ep; await wait(500); ok(!fs.existsSync(path.join(fake.trash, 'kept.txt')), 'confirmed, it empties the (fake) Trash');
    // Space Lens
    await js('__ycl.go("lens"); __ycl.scanLens()'); const lrows = await until(() => js('__ycl.L && document.querySelectorAll("#lRows .lrow").length'), 20000); ok(lrows >= 6, `Space Lens lists the home (${lrows} rows)`);
    ok(await js('__ycl.L.old.some(f=>f.name==="Wedding raw.mov") && __ycl.L.top[0].name==="Windows.vmdk"'), 'Space Lens shows the largest and the large-and-old files');
    await js('__ycl.setView("map")'); ok(!!(await until(() => js('document.querySelectorAll("#tmap .tm").length > 4'), 3000)), 'the map view draws a treemap');
    await js('__ycl.setView("list")'); await js(`__ycl.scanLens(${JSON.stringify(J('Movies'))})`); ok(!!(await until(() => js(`__ycl.L.root === ${JSON.stringify(J('Movies'))}`), 8000)), 'opening a folder drills in');
    const tr = await js(`ycl.trashItems([${JSON.stringify(J('Movies/Trip 2023.mp4'))}])`); ok(tr.moved === 1 && fs.existsSync(path.join(fake.trash, 'Trip 2023.mp4')), 'moving a file to the Trash from Space Lens');
    ok((await js(`ycl.undo(${JSON.stringify(tr.undo)})`)) === 1 && fs.existsSync(J('Movies/Trip 2023.mp4')), 'and Undo brings it back');
    const bad = await js(`ycl.trashItems(["/System/Library", ${JSON.stringify(J('Library/Caches/evil-link/precious.txt'))}, ${JSON.stringify(J('Applications/Thing.app'))}, "/Library/Caches"])`); ok(bad.moved === 0 && bad.failed.length === 4 && fs.existsSync(path.join(fake.outside, 'precious.txt')), 'the main process refuses /System, /Library, a symlink escape and an app bundle');
    // Duplicates
    await js('__ycl.go("dupes"); __ycl.scanDupes()'); const g = await until(() => js('__ycl.D && __ycl.D.groups.length'), 15000); ok(g === 2, `Duplicates finds two groups (${g})`);
    await js('__ycl.D && null'); const before = fs.readdirSync(fake.trash).length;
    const p = js('document.querySelector("#dTrash").click()'); await until(() => js('document.querySelector("#sheet").classList.contains("on")'), 3000); await js('__ycl.closeSheet(true)'); await p; await wait(800);
    ok(fs.existsSync(J('Desktop/Brochure copy.pdf')) && !fs.existsSync(J('Downloads/Brochure.pdf')) && !fs.existsSync(J('Documents/Brochure.pdf')) && fs.readdirSync(fake.trash).length === before + 3, 'the newest copy stays and the extras go to the Trash');
    ok(!!(await until(() => js('document.querySelector("#toast").classList.contains("on") && !document.querySelector("#toastB").hidden'), 3000)), 'with an Undo in the toast');
    await js('document.querySelector("#toastB").click()'); await wait(600); ok(fs.existsSync(J('Downloads/Brochure.pdf')) && fs.existsSync(J('Documents/Brochure.pdf')), 'Undo restores the duplicates');
    // Tidy Mac
    await js('__ycl.go("tidy")'); await until(() => js('document.querySelectorAll("#tgrid .tg").length'), 4000);
    const tp = js('document.querySelector(\'[data-tg="desktopIcons"]\').click()'); await until(() => js('document.querySelector("#sheet").classList.contains("on")'), 3000);
    const sheetText = await js('document.querySelector("#sbox pre").textContent'); ok(/defaults write com\.apple\.finder CreateDesktop -bool false/.test(sheetText) && /killall Finder/.test(sheetText), 'Tidy shows exactly what it runs before applying');
    await js('__ycl.closeSheet(true)'); await tp; await wait(400);
    let db = JSON.parse(fs.readFileSync(fake.defaults, 'utf8')); ok(db['com.apple.finder'] && db['com.apple.finder'].CreateDesktop.value === false, 'applying writes the setting');
    const rp = js('document.querySelector("#tRestore").click()'); await until(() => js('document.querySelector("#sheet").classList.contains("on")'), 3000); await js('__ycl.closeSheet(true)'); await rp; await wait(400);
    db = JSON.parse(fs.readFileSync(fake.defaults, 'utf8')); ok(!('CreateDesktop' in (db['com.apple.finder'] || {})), 'Restore all puts it back');
    // Login Items
    await js('__ycl.go("login")'); await until(() => js('document.querySelectorAll("#agents .tg").length === 3'), 4000);
    await js('document.querySelector(\'#agents .tg[data-file="com.spotify.webhelper.plist"]\').click()'); await wait(500);
    ok(!fs.existsSync(J('Library/LaunchAgents/com.spotify.webhelper.plist')) && fs.existsSync(path.join(fake.userData, 'LaunchAgents (switched off)', 'com.spotify.webhelper.plist')), 'a launch agent switched off moves into the backup folder');
    await js('document.querySelector(\'#agents .tg[data-file="com.spotify.webhelper.plist"]\').click()'); await wait(500);
    ok(fs.existsSync(J('Library/LaunchAgents/com.spotify.webhelper.plist')), 'and switched on again it comes back');
    // Settings and films
    await js('__ycl.go("settings")'); await js('document.querySelector(\'.seg[data-k="theme"] button[data-v="ink"]\').click()'); await wait(300);
    ok(main.S.theme === 'ink' && require('electron').nativeTheme.themeSource === 'dark', 'choosing Ink switches to dark'); await js('document.querySelector(\'.seg[data-k="theme"] button[data-v="auto"]\').click()');
    main.playWhatsNew('test'); ok(!!(await until(() => main.wnWin, 4000)), 'What\'s new opens'); await until(() => main.wnWin.webContents.executeJavaScript('!!window.__wn')); await main.wnWin.webContents.executeJavaScript('__wn.end()'); ok(!!(await until(() => !main.wnWin, 4000)), 'and closes');
    main.Updater._test('available'); ok(!!(await until(() => BrowserWindow.getAllWindows().find(b => /update\.html/.test(b.webContents.getURL())), 4000)), 'the update card opens');
    const log2 = fs.readFileSync(path.join(require('electron').app.getPath('logs'), 'ycleaner.log'), 'utf8'); ok(!/UNCAUGHT|UNHANDLED/.test(log2), 'no uncaught errors in the log');
    // the release gate's self test, as CI runs it
    const env = { ...process.env, YCL_SELFTEST: '1' }; delete env.YCL_TEST;
    const out = await new Promise(res => { let s = ''; const c = spawn(process.execPath, [path.join(__dirname, '..'), '--no-sandbox'], { env }); c.stdout.on('data', d => (s += d)); c.stderr.on('data', () => {}); c.on('exit', () => res(s)); setTimeout(() => { try { c.kill(); } catch {} }, 60000); });
    for (const l of out.split('\n').filter(l => /^(PASS|FAIL) /.test(l))) log(l.replace(/^(PASS|FAIL) /, '$1 self test: '));
    ok(/SELFTEST PASS/.test(out), 'the self test passes');
  } catch (e) { ok(false, 'crashed: ' + e.stack); }
  fs.rmSync(fake.root, { recursive: true, force: true });
  log(fails ? `FAILED ${fails}` : 'ALL PASS'); app.exit(fails ? 1 : 0);
});
