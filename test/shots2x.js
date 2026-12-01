// Screenshots of every screen at 2x (Retina), light and dark, on the fake home: the Clean home (and with what a scan
// found), Smart Clean (scanned, a category open, done), Space Lens (list and map), Duplicates, Tidy Mac (and the sheet
// that says what a change runs), Login Items, Settings, the intro (four beats), What's new, and the update card
// (available, downloading, ready, restarting).  `npm run shots` runs this.
// Run: SHOTS=<dir> xvfb-run -a npx electron test/shots2x.js --no-sandbox   (default /tmp/ycl-shots)
const fs = require('fs'), path = require('path');
const OUT = process.env.SHOTS || '/tmp/ycl-shots'; fs.mkdirSync(OUT, { recursive: true });
process.env.YCL_NO_FILMS = '1'; process.env.YCL_FAKE_FDA = '0';
const { app, main } = require('./boot.js');
app.commandLine.appendSwitch('force-device-scale-factor', '2');
const { nativeTheme, BrowserWindow } = require('electron');
const wait = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.log('TIMEOUT'); app.exit(1); }, 400000);
let n = 0;
const save = async (w, name, theme) => { fs.writeFileSync(path.join(OUT, `${name}-${theme}.png`), (await w.webContents.capturePage()).toPNG()); n++; console.log('PASS shot ' + name + '-' + theme); };
app.whenReady().then(async () => {
  try {
    let w; for (let i = 0; i < 100; i++) { if (main.mainWin && !main.mainWin.webContents.isLoading()) { w = main.mainWin; break; } await wait(100); }
    w.setSize(1280, 820); await wait(600);
    const js = c => w.webContents.executeJavaScript(c);
    for (const theme of ['light', 'dark']) {
      nativeTheme.themeSource = theme; await js('__ycl.go("settings"); __ycl.go("home"); 0'); await wait(2200);
      await save(w, '01-home', theme);
      await js('__ycl.scanJunk(); 0'); for (let i = 0; i < 150 && !(await js('!!__ycl.J')); i++) await wait(100); await js('__ycl.go("home"); 0'); await wait(1500); await save(w, '02-home-found', theme);
      await js('__ycl.go("smart"); 0'); await wait(1400); await save(w, '03-smart', theme);
      await js('document.querySelector(\'.cat[data-c="xcode"] .exp\').click(); document.querySelector(".cat[data-c=xcode]").scrollIntoView({block:"center"}); 0'); await wait(900); await save(w, '04-smart-open', theme);
      await js('__ycl.clean(); 0'); for (let i = 0; i < 150 && (await js('document.querySelector("#jDone").hidden')); i++) await wait(100); await wait(2600); await js('document.querySelector("#main").scrollTop = 0'); await wait(300); await save(w, '05-smart-done', theme);
      await js('document.querySelector("#jUndo") && document.querySelector("#jUndo").click(); 0'); await wait(1500);
      await js('__ycl.go("lens"); __ycl.scanLens(); 0'); for (let i = 0; i < 150 && !(await js('!!__ycl.L')); i++) await wait(100); await wait(1400); await save(w, '06-lens-list', theme);
      await js('__ycl.setView("map")'); await wait(1300); await save(w, '07-lens-map', theme); await js('__ycl.setView("list")');
      await js('__ycl.go("dupes"); __ycl.scanDupes(); 0'); for (let i = 0; i < 150 && !(await js('!!__ycl.D')); i++) await wait(100); await wait(1300); await save(w, '08-dupes', theme);
      await js('__ycl.go("tidy"); 0'); await wait(1500); await save(w, '09-tidy', theme);
      js('document.querySelector(\'[data-tg="finder"]\').click()'); await wait(900); await save(w, '10-tidy-sheet', theme); await js('__ycl.closeSheet(false)'); await wait(300);
      await js('__ycl.go("login"); 0'); await wait(1300); await save(w, '11-login', theme);
      await js('__ycl.go("settings"); 0'); await wait(1300); await save(w, '12-settings', theme);
      await js('__ycl.go("home"); 0');
    }
    // the films and the update card are ink by design; take them once per theme anyway for the card
    for (const theme of ['light', 'dark']) {
      nativeTheme.themeSource = theme;
      main.playIntro('shots'); let iw; for (let i = 0; i < 60 && !(iw = main.introWin); i++) await wait(100);
      let t0 = 0; for (const [ms, tag] of [[2700, 'a-title'], [5400, 'b-clutter'], [6300, 'c-sweep'], [8700, 'd-freed'], [10900, 'e-live'], [13400, 'e-signed'], [16000, 'f-cards'], [19700, 'g-tour']]) { await wait(ms - t0); t0 = ms; await save(iw, '13-intro-' + tag, theme); }
      await iw.webContents.executeJavaScript('__intro.end()'); await wait(1600);
      main.playWhatsNew('shots'); let ww; for (let i = 0; i < 60 && !(ww = main.wnWin); i++) await wait(100); await wait(3200); await save(ww, '14-whatsnew', theme); await ww.webContents.executeJavaScript('__wn.end()'); await wait(1600);
      for (const st of ['available', 'downloading', 'ready', 'installing']) {
        main.Updater._test(st, st === 'downloading' ? { progress: 62 } : {}); await wait(1400);
        const uw = BrowserWindow.getAllWindows().find(b => !b.isDestroyed() && /update\.html/.test(b.webContents.getURL())); if (uw) await save(uw, '15-update-' + st, theme);
      }
      main.Updater._test('idle'); await wait(400);
    }
  } catch (e) { console.log('FAIL shots crashed: ' + e.stack); }
  console.log(`shots ${n} written to ${OUT}`); app.exit(0);
});
