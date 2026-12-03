// yCleaner: the main process. One window (the app), the intro, the What's new film and the update card; the optional
// menu-bar icon; settings; and every scan and clean. Speed rules: every walk of the disk runs on a worker thread
// (lib/scanwork.js), every helper process starts on a worker thread (lib/procs.js), progress streams to the page, and
// every IPC handler is timed by the lag watch below. Safety rules: every path that moves goes through lib/safety.js.
const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage, shell, nativeTheme, dialog, Notification } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
const { Worker } = require('worker_threads');
const { sh } = require('./lib/procs.js');
const Settings = require('./lib/settings.js');
const Safety = require('./lib/safety.js');
const Scan = require('./lib/scan.js');
const { Trash, duSync } = require('./lib/trash.js');
const TidyLib = require('./lib/tidy.js');
const { LoginAgents } = require('./lib/login.js');
const WhatsNew = require('./lib/whatsnew.js');
const Updater = require('./lib/updater.js');
const LiveUI = require('./lib/liveui.js');
const UIAPI = require('./lib/uiapi.js');
const IS_MAC = process.platform === 'darwin';
const TEST = !!process.env.YCL_TEST, SELFTEST = process.env.YCL_SELFTEST || '';
const DEV = TEST || !app.isPackaged;
// 1.1, live UI updates (lib/liveui.js): every page loads through UI()/loadUI(), from the live interface bundle in
// userData/ui/<n> when there is a good one, else from the built-in ui/ folder.
let Live = null;
const UI = (f) => (Live ? Live.UI(f) : path.join(__dirname, 'ui', f));
const loadUI = (win, f, opts) => (Live ? Live.load(win, f, opts) : win.loadFile(UI(f), opts));
const PRELOAD = path.join(__dirname, 'preload.js');
// tests start main.js from their own script, so Electron would report its own name and version: set ours
if (DEV) { try { const pj = require('./package.json'); app.setName(pj.productName); app.setVersion(pj.version); } catch {} }
if (DEV && process.env.YCL_USERDATA) app.setPath('userData', process.env.YCL_USERDATA);
// the home folder yCleaner cleans: the real one, or (tests and screenshots only, never in a packaged build) a fake one
const HOME = (DEV && process.env.YCL_HOME) || os.homedir();
const FAKE_TRASH = DEV ? process.env.YCL_FAKE_TRASH || '' : '';

/* ------------------------------------------------------------------ log (~/Library/Logs/yCleaner/ycleaner.log) */
let logFile = null; try { const d = app.getPath('logs'); fs.mkdirSync(d, { recursive: true }); logFile = path.join(d, 'ycleaner.log'); } catch {}
function log(...a) { const line = `[${new Date().toISOString()}] ${a.map(x => x instanceof Error ? (x.stack || x.message) : typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' ')}\n`; try { if (logFile) fs.appendFileSync(logFile, line); } catch {} if (TEST) try { process.stderr.write(line); } catch {} }
// Electron 45: console-message hands one event with level ('debug', 'info', 'warning', 'error') and message
const onConsole = (wc, tag) => wc.on('console-message', (e) => { const lvl = ({ debug: 0, info: 1, warning: 2, error: 3 })[e.level] ?? 0; if (lvl >= 2) log(tag, e.message); });
process.on('uncaughtException', e => log('UNCAUGHT', e)); process.on('unhandledRejection', e => log('UNHANDLED', e));

/* ------------------------------------------------------------------ lag watch: every IPC handler is timed, and the main event
   loop is looked at once a second; anything that holds the main process for 100 ms or more is logged. */
const stats = { ipc: new Map(), stalls: [], current: '' };
const slowLogged = new Map();
function noteSlow(name, ms) { const n = Date.now(); if (ms < 100 || n - (slowLogged.get(name) || 0) < 10000) return; slowLogged.set(name, n); log(`lag: ${name} held the main process for ${Math.round(ms)} ms`); }
function timed(name, fn) { return function (...a) { const t0 = performance.now(), prev = stats.current; stats.current = name; try { return fn.apply(this, a); } finally { const ms = performance.now() - t0; stats.current = prev; const e = stats.ipc.get(name) || { n: 0, total: 0, max: 0 }; e.n++; e.total += ms; e.max = Math.max(e.max, ms); stats.ipc.set(name, e); noteSlow('ipc ' + name, ms); } }; }
// 1.1.2: work in flight (anything that scans, moves to the Trash, undoes or changes the Mac) holds a live interface reload
let workInFlight = 0; const WORK_CH = /^(junk:|trash:|lens:scan|items:trash|undo|dupes:scan|tidy:set|desktop:|login:set)/;
const tracked = (ch, fn) => !WORK_CH.test(ch) ? fn : async function (...a) { workInFlight++; try { return await fn.apply(this, a); } finally { workInFlight--; } };
{ const h = ipcMain.handle.bind(ipcMain), o = ipcMain.on.bind(ipcMain); ipcMain.handle = (ch, fn) => h(ch, timed(ch, tracked(ch, fn))); ipcMain.on = (ch, fn) => o(ch, timed(ch, fn)); }
{ let last = performance.now(); const t = setInterval(() => { const n = performance.now(), late = n - last - 1000; last = n; if (late > 16) { stats.stalls.push(Math.round(late)); if (stats.stalls.length > 200) stats.stalls.shift(); noteSlow('main event loop (last: ' + (stats.current || 'timer') + ')', late); } }, 1000); t.unref?.(); }

/* ------------------------------------------------------------------ settings */
let S = Settings.sanitize({});
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() { let raw = {}; try { raw = JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); } catch {} S = Settings.sanitize(raw); return raw; }
let saveT = null;
function saveNow() { clearTimeout(saveT); saveT = null; try { fs.mkdirSync(path.dirname(settingsPath()), { recursive: true }); const tmp = settingsPath() + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(S, null, 2)); fs.renameSync(tmp, settingsPath()); } catch (e) { log('save failed', e); } }
function save() { if (!saveT) saveT = setTimeout(saveNow, 250); }
function patch(p) { const before = S; const next = { ...S, ...p }; if (p.updater) next.updater = { ...S.updater, ...p.updater }; if (p.ticks) next.ticks = { ...S.ticks, ...p.ticks }; S = Settings.sanitize(next); save(); applySettings(before); return S; }
function broadcast(ch, payload) { for (const w of BrowserWindow.getAllWindows()) { if (!w.isDestroyed()) try { w.webContents.send(ch, payload); } catch {} } }
const sendMain = (ch, p) => { if (mainWin && !mainWin.isDestroyed()) try { mainWin.webContents.send(ch, p); } catch {} };
const jsonFile = (name) => ({ load: () => { try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), name), 'utf8')); } catch { return null; } },
  save: (o) => { try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(path.join(app.getPath('userData'), name), JSON.stringify(o, null, 1)); } catch (e) { log('save', name, e); } } });

/* ------------------------------------------------------------------ the scan worker */
let worker = null; const jobs = new Map(); let nextJob = 0;
function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(path.join(__dirname, 'lib', 'scanwork.js'));
  worker.on('message', (m) => { const j = jobs.get(m.id); if (!j) return; if (m.progress) j.onProgress(m.progress); else { jobs.delete(m.id); if (!jobs.size) worker.unref(); m.error ? j.reject(new Error(m.error)) : j.resolve(m.done); } });
  const gone = (why) => { log('scan worker', why); worker = null; for (const j of jobs.values()) j.reject(new Error('scan worker ' + why)); jobs.clear(); };
  worker.on('error', (e) => gone('error ' + e.message)); worker.on('exit', () => gone('exit'));
  return worker;
}
function runJob(type, args, onProgress) {
  const w = ensureWorker(); const id = ++nextJob; w.ref();
  const p = new Promise((resolve, reject) => jobs.set(id, { resolve, reject, onProgress: onProgress || (() => {}) }));
  w.postMessage({ id, type, args }); return { id, promise: p };
}
const cancelJob = (id) => { if (worker && jobs.has(id)) worker.postMessage({ cancel: id }); };
const running = {};   // section -> job id, so a second Scan cancels the first

/* ------------------------------------------------------------------ helpers: commands, Full Disk Access, disk */
const which = async (cmd) => { if (!IS_MAC) return false; const r = await sh('/bin/sh', ['-lc', `command -v ${cmd}`], { timeout: 4000 }); return !!(r && r.startsWith('/')); };
const brewPath = async () => { for (const p of ['/opt/homebrew/bin/brew', '/usr/local/bin/brew']) if (fs.existsSync(p)) return p; return (await which('brew')) ? 'brew' : null; };
// Full Disk Access: Safari's and Mail's folders can only be read with it. 'granted', 'missing', or 'unknown' (not a Mac)
function fdaStatus() {
  if (DEV && process.env.YCL_FAKE_FDA) return process.env.YCL_FAKE_FDA === '1' ? 'granted' : 'missing';
  if (!IS_MAC) return 'unknown';
  for (const rel of ['Library/Containers/com.apple.Safari', 'Library/Safari', 'Library/Mail']) {
    const p = path.join(HOME, rel); if (!fs.existsSync(p)) continue;
    try { fs.readdirSync(p); return 'granted'; } catch (e) { if (e.code === 'EPERM' || e.code === 'EACCES') return 'missing'; }
  }
  return 'unknown';
}
const FDA_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles';
function disk() {
  if (DEV && process.env.YCL_FAKE_DISK) { const [t, u] = process.env.YCL_FAKE_DISK.split(',').map(Number); return { total: t, used: u, free: t - u }; }
  try { const s = fs.statfsSync(HOME); const total = s.blocks * s.bsize, free = s.bavail * s.bsize; return { total, free, used: total - free }; } catch { return { total: 0, free: 0, used: 0 }; }
}

/* ------------------------------------------------------------------ Trash, Tidy, Login Items */
const T = Trash({ home: HOME, trashItem: (p) => shell.trashItem(p), fakeDir: FAKE_TRASH, log });
const undoStore = new Map(); let undoNext = 0;
const keepUndo = (records, kind, freed) => { const k = 'u' + (++undoNext); undoStore.set(k, { records, kind, freed: freed || 0, at: Date.now() }); if (undoStore.size > 20) undoStore.delete(undoStore.keys().next().value); return k; };
const tidyRunner = DEV && process.env.YCL_FAKE_DEFAULTS ? TidyLib.FakeRunner(process.env.YCL_FAKE_DEFAULTS) : IS_MAC ? TidyLib.MacRunner((c, a) => sh(c, a, { timeout: 8000 })) : TidyLib.FakeRunner(path.join(os.tmpdir(), 'ycl-defaults-' + process.pid + '.json'));
const tidyState = jsonFile('tidy.json');
const Tidy = TidyLib.Tidy({ runner: tidyRunner, home: HOME, load: tidyState.load, save: tidyState.save });
const desktopUndo = jsonFile('desktop-undo.json');
const Login = LoginAgents({ home: HOME, backupDir: path.join(app.getPath('userData'), 'LaunchAgents (switched off)'), log,
  readPlist: IS_MAC ? async (f) => { const j = await sh('plutil', ['-convert', 'json', '-o', '-', f], { timeout: 4000 }); try { return JSON.parse(j); } catch { return null; } } : null,
  launchctl: IS_MAC && !DEV ? async (verb, file) => sh('launchctl', [verb, `gui/${process.getuid()}`, file], { timeout: 6000 }) : null });

/* ------------------------------------------------------------------ IPC */
ipcMain.handle('settings:get', () => ({ ...S }));
ipcMain.handle('settings:set', (_e, p) => { if (!p || typeof p !== 'object') return { ...S }; const clean = { ...p }; for (const k of Settings.LOCAL) delete clean[k]; patch(clean); return { ...S }; });
ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, home: HOME, user: path.basename(HOME), fda: fdaStatus(), disk: disk(), fps: Math.round(screen.getPrimaryDisplay().displayFrequency || 60), safeMode, lastClean: S.lastClean, freedTotal: S.freedTotal }));
ipcMain.on('fda:open', () => { if (IS_MAC) shell.openExternal(FDA_URL); });
ipcMain.on('reveal', (_e, p) => { if (typeof p === 'string' && p.startsWith(HOME + '/')) shell.showItemInFolder(p); });
ipcMain.on('open:external', (_e, u) => { if (/^https:\/\/(github\.com|getlumen\.info)\//.test(String(u))) shell.openExternal(u); });
ipcMain.handle('job:cancel', (_e, section) => { const id = running[section]; if (id) cancelJob(id); return !!id; });

// Smart Clean
let lastJunk = null;
ipcMain.handle('junk:scan', async () => {
  if (running.junk) cancelJob(running.junk);
  const ctx = { now: Date.now(), brew: !!(await brewPath()), xcrun: IS_MAC && fs.existsSync('/usr/bin/xcrun') && fs.existsSync('/Applications/Xcode.app') };
  const j = runJob('junk', { home: HOME, ctx }, (p) => sendMain('junk:progress', p)); running.junk = j.id;
  try { const r = await j.promise; lastJunk = r; return { ...r, fda: fdaStatus() }; } finally { if (running.junk === j.id) delete running.junk; }
});
// clean: { cats: [ids], skip: [paths the user unticked inside a category] }. Everything goes to the Trash; command
// categories (brew, simulators) run their tool. Streams 'clean:progress' { cat, freed, done } per item and per category.
ipcMain.handle('junk:clean', async (_e, req) => {
  if (!lastJunk || !req || !Array.isArray(req.cats)) return { ok: false, why: 'scan first' };
  const skip = new Set(Array.isArray(req.skip) ? req.skip : []); let freed = 0, moved = 0; const failed = [], records = [];
  for (const id of req.cats) {
    const c = lastJunk.cats.find(x => x.id === id); if (!c || c.kind === 'empty') continue;
    let catFreed = 0;
    if (c.kind === 'command') {
      if (IS_MAC && !DEV) { const bin = id === 'brew' ? await brewPath() : '/usr/bin/xcrun'; const r = bin ? await sh(bin, c.cmd.slice(1), { timeout: 600000 }) : null; if (r == null) failed.push({ path: c.label, why: 'the command did not finish' }); else catFreed = c.size; }
      else catFreed = c.size;   // tests: a command category only reports
    } else {
      for (const it of c.items) {
        if (skip.has(it.path)) continue;
        const r = await T.trash(it.path); records.push(r);
        if (r.ok) { moved++; catFreed += it.size || 0; } else failed.push({ path: it.path, why: r.why });
        sendMain('clean:progress', { cat: id, freed: freed + catFreed, item: it.path, ok: r.ok });
      }
    }
    freed += catFreed;
    sendMain('clean:progress', { cat: id, freed, done: true });
  }
  S.lastClean = Date.now(); S.freedTotal = (S.freedTotal || 0) + freed; saveNow();
  log('clean:', moved, 'items,', freed, 'bytes,', failed.length, 'failed');
  return { ok: failed.length === 0, freed, moved, failed: failed.slice(0, 50), undo: records.length ? keepUndo(records, 'clean', freed) : null };
});
ipcMain.handle('trash:empty', async (_e, confirmed) => {
  if (confirmed !== true) return { ok: false, why: 'not confirmed' };
  const r = T.empty(duSync);
  if (!r.ok && r.why === 'fda' && IS_MAC && !DEV) { const o = await sh('osascript', ['-e', 'tell application "Finder" to empty trash'], { timeout: 60000 }); return { ok: o != null, freed: 0, via: 'Finder' }; }
  log('trash emptied', r); return r;
});
// Space Lens
ipcMain.handle('lens:scan', async (_e, root) => {
  root = typeof root === 'string' && (root === HOME || root.startsWith(HOME + '/')) ? root : HOME;
  if (running.lens) cancelJob(running.lens);
  const j = runJob('lens', { root }, (p) => sendMain('lens:progress', p)); running.lens = j.id;
  try { const r = await j.promise; for (const x of [...r.children, ...r.top, ...r.old]) x.canTrash = Safety.check(x.path, HOME).ok; return r; } finally { if (running.lens === j.id) delete running.lens; }
});
ipcMain.handle('items:trash', async (_e, paths) => {
  if (!Array.isArray(paths)) return { ok: false };
  const recs = await T.trashMany(paths.filter(p => typeof p === 'string').slice(0, 5000));
  const ok = recs.filter(r => r.ok); return { ok: ok.length === recs.length, moved: ok.length, freed: ok.reduce((n, r) => n + (r.size || 0), 0), failed: recs.filter(r => !r.ok).slice(0, 20), undo: ok.length ? keepUndo(recs, 'items') : null };
});
ipcMain.handle('undo', (_e, key) => { const u = undoStore.get(key); if (!u) return 0; undoStore.delete(key); const n = T.undo(u.records); if (u.freed) { S.freedTotal = Math.max(0, (S.freedTotal || 0) - u.freed); saveNow(); } log('undo', key, n); return n; });
// Duplicates
ipcMain.handle('dupes:scan', async () => {
  if (running.dupes) cancelJob(running.dupes);
  const roots = ['Downloads', 'Documents', 'Desktop', 'Pictures'].map(r => path.join(HOME, r)).filter(r => fs.existsSync(r));
  const j = runJob('dupes', { roots }, (p) => sendMain('dupes:progress', p)); running.dupes = j.id;
  try { return await j.promise; } finally { if (running.dupes === j.id) delete running.dupes; }
});
// Tidy Mac
ipcMain.handle('tidy:state', () => ({ items: Tidy.state(), guides: TidyLib.GUIDES.map(({ id, title, desc }) => ({ id, title, desc })), desktop: { plan: TidyLib.planDesktop(HOME).length, undo: (desktopUndo.load() || []).length } }));
ipcMain.handle('tidy:set', async (_e, id, on) => { try { if (on) await Tidy.apply(id); else await Tidy.restore(id); log('tidy', id, on ? 'on' : 'restored'); } catch (e) { log('tidy', id, e); return { ok: false, why: e.message }; } return { ok: true, items: Tidy.state() }; });
ipcMain.handle('tidy:restoreAll', async () => { const n = await Tidy.restoreAll(); log('tidy: restored all', n); return { n, items: Tidy.state() }; });
ipcMain.on('tidy:guide', (_e, id) => { const g = TidyLib.GUIDES.find(x => x.id === id); if (g && IS_MAC) shell.openExternal(g.url); });
ipcMain.handle('desktop:tidy', () => { const m = TidyLib.tidyDesktop(HOME); if (m.length) desktopUndo.save(m); log('desktop tidied', m.length); return m.length; });
ipcMain.handle('desktop:undo', () => { const n = TidyLib.undoDesktop(desktopUndo.load() || []); desktopUndo.save([]); log('desktop undo', n); return n; });
// Login Items
ipcMain.handle('login:list', () => Login.list());
ipcMain.handle('login:set', async (_e, file, on) => { try { if (on) await Login.enable(file); else await Login.disable(file); return { ok: true, list: await Login.list() }; } catch (e) { return { ok: false, why: e.message, list: await Login.list() }; } });
ipcMain.handle('login:apps', async () => { if (!IS_MAC || DEV) return { ok: true, apps: DEV && process.env.YCL_FAKE_LOGINAPPS ? process.env.YCL_FAKE_LOGINAPPS.split(',') : [] };
  const r = await sh('osascript', ['-e', 'tell application "System Events" to get the name of every login item'], { timeout: 15000 }); if (r == null) return { ok: false };
  return { ok: true, apps: r ? r.split(', ').filter(Boolean) : [] }; });
ipcMain.on('login:settings', () => { if (IS_MAC) shell.openExternal('x-apple.systempreferences:com.apple.LoginItems-Settings.extension'); });
// films, updates, lag
ipcMain.handle('intro:data', () => ({ version: app.getVersion(), fps: Math.round(screen.getPrimaryDisplay().displayFrequency || 60) }));
ipcMain.on('intro:done', () => { S.introSeen = true; saveNow(); if (introWin && !introWin.isDestroyed()) introWin.destroy(); });
ipcMain.handle('whatsnew:data', () => WhatsNew.data(app.getVersion()));
ipcMain.on('whatsnew:done', () => { if (wnWin && !wnWin.isDestroyed()) wnWin.destroy(); });
ipcMain.on('whatsnew:play', () => playWhatsNew('replay'));
ipcMain.on('intro:play', () => playIntro('replay'));
ipcMain.handle('updater:action', (_e, name, arg) => { const a = Updater.actions[name]; return a ? a(arg) : null; });
ipcMain.on('update:height', (_e, h) => { if (!updWin || updWin.isDestroyed()) return; const b = updWin.getBounds(), H = Math.max(160, Math.min(520, Math.ceil(+h || 300))); if (b.height !== H) updWin.setBounds({ ...b, height: H }, false); });
ipcMain.handle('liveui:state', () => (Live ? Live.info() : { n: 0, live: false, builtIn: false, network: false }));
ipcMain.handle('liveui:builtin', (_e, on) => { if (!Live) return null; const r = Live.useBuiltIn(!!on); if (r.changed && mainWin && !mainWin.isDestroyed()) { log('live ui: reloading the window (chosen in Settings)'); loadUI(mainWin, 'index.html', { query: { s: 'settings' } }); } return r; });
ipcMain.handle('lag:stats', () => ({ ipc: Object.fromEntries(stats.ipc), stalls: stats.stalls }));

/* ------------------------------------------------------------------ windows */
let mainWin = null, introWin = null, wnWin = null, updWin = null;
const bg = () => (nativeTheme.shouldUseDarkColors ? '#0d0c0a' : '#f6f3ed');
function openMain(section) {
  if (mainWin && !mainWin.isDestroyed()) { mainWin.show(); mainWin.focus(); if (section) mainWin.webContents.send('go', section); return mainWin; }
  const d = screen.getPrimaryDisplay().workArea, w = Math.min(1180, d.width - 60), h = Math.min(780, d.height - 60);
  mainWin = new BrowserWindow({ width: w, height: h, minWidth: 940, minHeight: 620, show: false, title: 'yCleaner', backgroundColor: bg(),
    ...(IS_MAC ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 20, y: 20 } } : {}),
    webPreferences: { preload: PRELOAD, contextIsolation: true, spellcheck: false } });
  loadUI(mainWin, 'index.html', { query: section ? { s: section } : {} });
  mainWin.once('ready-to-show', () => { if (!mainWin) return; if (TEST || SELFTEST) mainWin.showInactive(); else { mainWin.show(); mainWin.focus(); } });
  onConsole(mainWin.webContents, 'page');
  mainWin.on('closed', () => { mainWin = null; for (const k of Object.keys(running)) cancelJob(running[k]); });
  mainWin.on('hide', () => setTimeout(() => refreshLive('the window was hidden'), 300)); mainWin.on('minimize', () => setTimeout(() => refreshLive('the window was minimized'), 300));
  mainWin.webContents.once('did-finish-load', () => { if (!liveStarted) { liveStarted = true; Live && Live.start(liveEnv('YCL_LIVEUI_FIRST') || undefined); } });
  // 1.1.2: the last input in this window (any key, click, scroll or pointer move), for the idle reload; and a check when it comes forward
  lastInput = Date.now(); mainWin.webContents.on('input-event', () => { lastInput = Date.now(); });
  mainWin.on('focus', () => Live && Live.nudge('the window came forward'));
  mainWin.on('blur', () => { if (Live && Live.isStale(mainWin)) liveSoon(liveIdle() + 200); });
  return mainWin;
}
function filmWindow(file, query) {
  const d = screen.getPrimaryDisplay().workArea, w = Math.min(980, d.width - 40), h = Math.min(620, d.height - 40);
  const win = new BrowserWindow({ width: w, height: h, x: Math.round(d.x + d.width / 2 - w / 2), y: Math.round(d.y + d.height / 2 - h / 2), frame: false, transparent: !safeMode, hasShadow: false, resizable: false, movable: false,
    alwaysOnTop: true, skipTaskbar: true, fullscreenable: false, show: false, backgroundColor: safeMode ? '#0d0c0a' : '#00000000', webPreferences: { preload: PRELOAD, contextIsolation: true } });
  try { win.setAlwaysOnTop(true, 'floating'); } catch {}
  loadUI(win, file, { query });
  win.once('ready-to-show', () => { if (win.isDestroyed()) return; win.show(); if (!TEST) win.focus(); });
  onConsole(win.webContents, file);
  // a film can never be left on screen: if the page does not finish on its own, the window goes
  const guard = setTimeout(() => { if (!win.isDestroyed()) { log(file, 'guard closed the film'); win.destroy(); } }, 150000); guard.unref?.();
  win.on('closed', () => clearTimeout(guard));
  return win;
}
function playIntro(why) { if (introWin && !introWin.isDestroyed()) { introWin.show(); return; } introWin = filmWindow('intro.html', { why }); introWin.on('closed', () => { introWin = null; S.introSeen = true; saveNow(); }); log('intro: playing', why); }
function playWhatsNew(why) { if (wnWin && !wnWin.isDestroyed()) { wnWin.show(); return; } S.whatsNewSeen = app.getVersion(); saveNow(); wnWin = filmWindow('whatsnew.html', { why }); wnWin.on('closed', () => (wnWin = null)); log('whatsnew: playing', why); }
function showCard() {
  if (updWin && !updWin.isDestroyed()) { if (!updWin.isVisible()) updWin.showInactive(); return; }
  const d = screen.getPrimaryDisplay().workArea, w = 640, h = 320;
  updWin = new BrowserWindow({ width: w, height: h, x: Math.round(d.x + d.width / 2 - w / 2), y: d.y + 14, frame: false, transparent: true, hasShadow: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, fullscreenable: false, show: false, backgroundColor: '#00000000',
    webPreferences: { preload: PRELOAD, contextIsolation: true } });
  try { updWin.setAlwaysOnTop(true, 'floating'); } catch {}
  loadUI(updWin, 'update.html'); updWin.once('ready-to-show', () => updWin && !updWin.isDestroyed() && updWin.showInactive()); updWin.on('closed', () => (updWin = null));
}
function hideCard() { if (updWin && !updWin.isDestroyed()) updWin.hide(); }

/* ------------------------------------------------------------------ the app menu and the optional menu-bar icon */
function appMenu() {
  const go = (s) => () => openMain(s);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(IS_MAC ? [{ label: 'yCleaner', submenu: [{ label: 'About yCleaner', click: go('settings') }, { label: 'Check for Updates...', click: () => Updater.actions.check() }, { type: 'separator' }, { label: 'Settings...', accelerator: 'Command+,', click: go('settings') }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] }] : []),
    { role: 'editMenu' },
    { label: 'Go', submenu: [['Clean', 'home', '1'], ['Smart Clean', 'smart', '2'], ['Space Lens', 'lens', '3'], ['Duplicates', 'dupes', '4'], ['Tidy Mac', 'tidy', '5'], ['Login Items', 'login', '6']].map(([label, s, k]) => ({ label, accelerator: 'CommandOrControl+' + k, click: go(s) })) },
    { role: 'windowMenu' },
    { label: 'Help', submenu: [{ label: 'What\'s New', click: () => playWhatsNew('menu') }, { label: 'Replay the Intro', click: () => playIntro('menu') }] },
  ]));
}
let tray = null;
function syncTray() {
  if (S.menuBar && !tray && !safeMode) {
    const img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'trayTemplate.png')); if (IS_MAC) img.setTemplateImage(true);
    tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img); tray.setToolTip('yCleaner');
    const menu = () => Menu.buildFromTemplate([{ label: 'Open yCleaner', click: () => openMain() }, { label: 'Smart Clean', click: () => openMain('smart') }, { label: 'Tidy Mac', click: () => openMain('tidy') }, { type: 'separator' }, { label: 'Check for Updates...', click: () => Updater.actions.check() }, { label: 'Quit yCleaner', click: () => app.quit() }]);
    tray.on('click', () => tray.popUpContextMenu(menu())); tray.on('right-click', () => tray.popUpContextMenu(menu()));
  } else if (!S.menuBar && tray) { tray.destroy(); tray = null; }
}
function applySettings(before) {
  before = before || {};
  nativeTheme.themeSource = S.theme === 'paper' ? 'light' : S.theme === 'ink' ? 'dark' : 'system';
  if (before.menuBar !== S.menuBar) syncTray();
  broadcast('settings:update', { ...S });
}
// the weekly reminder: a quiet local notification when the last clean (or the last reminder) is a week old
function reminderCheck() {
  if (!S.weeklyReminder || TEST || SELFTEST) return;
  const week = 7 * 86400000, n = Date.now(), since = Math.max(S.lastClean || 0, S.lastReminder || 0);
  if (!since) { S.lastReminder = n; saveNow(); return; }
  if (n - since < week) return;
  S.lastReminder = n; saveNow();
  try { if (Notification.isSupported()) { const no = new Notification({ title: 'Time for a calm clean', body: 'It has been a week. Smart Clean takes a minute, and everything goes to the Trash first.', silent: true }); no.on('click', () => openMain('smart')); no.show(); } } catch {}
}

/* ------------------------------------------------------------------ 1.1: live UI updates (lib/liveui.js)
   A new interface bundle is used by every window that loads after it arrives (the window after you close and reopen it,
   the films, the update card). The open window reloads onto it quietly only while it is hidden or minimized and nothing
   is scanning or cleaning; otherwise it waits for its next natural load. A bundle marked bad (the launch guard in
   lib/liveui.js) reloads its windows from the built-in interface at once. */
let liveStarted = false, lastInput = 0, liveT = null, liveBusyRun = false;
// 1.1.2: test overrides for the live UI clocks (dev builds only)
const liveEnv = (k) => (DEV && process.env[k] ? Number(process.env[k]) : 0);
const liveIdle = () => liveEnv('YCL_LIVEUI_IDLE') || 60000;   // a visible window with no input this long is at rest
function liveSoon(ms) { clearTimeout(liveT); liveT = setTimeout(() => { liveT = null; refreshLive('retry'); }, Math.max(50, ms)); liveT.unref?.(); }
function reloadPage(w, extra) { if (!w || w.isDestroyed()) return; const u = new URL(w.webContents.getURL()); loadUI(w, path.basename(u.pathname), { query: { ...Object.fromEntries(u.searchParams), ...(extra || {}) } }); }
// the screen the window is on, and how far it is scrolled, so a reload comes back exactly there
async function pageState(w) {
  return w.webContents.executeJavaScript(`(() => { const y = window.__ycl; if (!y) return { busy: true }; return { busy: 'busy' in y ? !!y.busy : false, route: y.route || '', y: Math.round(y.scrollY || 0) }; })()`, true).catch(() => ({ busy: true }));
}
async function refreshLive(why, now) {
  if (!Live || !mainWin || mainWin.isDestroyed() || !Live.isStale(mainWin) || liveBusyRun) return;
  const work = Object.keys(running).length || workInFlight > 0;
  const atRest = (!mainWin.isVisible() || mainWin.isMinimized()) && !work;
  liveBusyRun = true;
  try {
    const st = await pageState(mainWin);
    const keep = st.route ? { s: st.route, y: String(st.y || 0), live: '1' } : null;
    if (now || atRest) { log('live ui: reloading the window', '(' + why + ')'); reloadPage(mainWin, keep); return; }
    // 1.1.2: a window on screen reloads too, once it has had no input for 60 s and nothing scans, cleans or asks, on the
    // same screen and scroll, without its entrances (live=1)
    if (!work && Date.now() - lastInput >= liveIdle() && !st.busy && Live.isStale(mainWin)) { log('live ui: reloading the window (no input for a while, nothing running)'); reloadPage(mainWin, keep); return; }
    liveSoon(Math.max(liveEnv('YCL_LIVEUI_RETRY') || 5000, Math.min(liveIdle(), lastInput + liveIdle() - Date.now() + 100)));
  } finally { liveBusyRun = false; }
}
function onLiveBad() { for (const w of [mainWin, updWin, wnWin, introWin]) if (w && !w.isDestroyed() && Live.isStale(w)) reloadPage(w); }

/* ------------------------------------------------------------------ launch guard (from YourperDock 1.2.1)
   A marker is written before the window is made and removed once it has been up for a few seconds. If it is still there
   at the next launch, that launch died while starting (a hard crash cannot be caught), so this launch starts in safe mode:
   no menu-bar icon, plain (not transparent) film windows. After two clean launches in safe mode the full app is tried once
   more; if that crashes too, safe mode stays. */
let safeMode = false;
const guardPath = () => path.join(app.getPath('userData'), 'launch-guard.json');
function launchGuardStart() {
  if (TEST || SELFTEST) return;
  try {
    let g = {}; try { g = JSON.parse(fs.readFileSync(guardPath(), 'utf8')) || {}; } catch {}
    if (g.starting) g.crashes = (g.crashes || 0) + 1;
    safeMode = (g.crashes || 0) >= 2 || ((g.crashes || 0) === 1 && (g.safeOk || 0) < 2);
    g.starting = true; g.at = Date.now();
    fs.mkdirSync(path.dirname(guardPath()), { recursive: true });
    fs.writeFileSync(guardPath(), JSON.stringify(g));
    log('launch guard', safeMode ? 'safe mode (the last launch crashed)' : 'normal', JSON.stringify(g));
  } catch (e) { log('launch guard', e); }
}
function launchGuardDone() {
  if (TEST || SELFTEST) return;
  try {
    let g = {}; try { g = JSON.parse(fs.readFileSync(guardPath(), 'utf8')) || {}; } catch {}
    if (safeMode) { g.safeOk = (g.safeOk || 0) + 1; g.starting = false; fs.writeFileSync(guardPath(), JSON.stringify(g)); }
    else fs.rmSync(guardPath(), { force: true });
  } catch (e) { log('launch guard', e); }
}

/* ------------------------------------------------------------------ boot */
let quitting = false;
if (!TEST && !app.requestSingleInstanceLock()) { app.quit(); }
else {
  app.on('second-instance', () => openMain());
  app.on('activate', () => openMain());
  app.on('before-quit', () => { quitting = true; saveNow(); if (worker) worker.terminate().catch(() => {}); });
  // a Mac app stays open with no window (the Dock icon brings it back); elsewhere the last window quits
  app.on('window-all-closed', () => { if (!IS_MAC && !TEST && !SELFTEST) app.quit(); });
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => { saveNow(); app.exit(0); });
  app.whenReady().then(async () => {
    const raw = loadSettings();
    log('boot', app.getVersion(), process.platform, process.arch, 'electron', process.versions.electron, TEST ? '(test)' : '', HOME !== os.homedir() ? 'home ' + HOME : '');
    nativeTheme.themeSource = S.theme === 'paper' ? 'light' : S.theme === 'ink' ? 'dark' : 'system';
    launchGuardStart();
    const liveBase = DEV ? process.env.YCL_LIVEUI_BASE : '';
    Live = LiveUI.create({ app, repo: UIAPI.REPO, bundled: __dirname, uiApi: UIAPI.UI_API, livePaths: UIAPI.LIVE_PATHS, required: UIAPI.REQUIRED, log,
      network: liveBase ? true : !(TEST || SELFTEST), base: liveBase || undefined, every: liveEnv('YCL_LIVEUI_EVERY') || undefined, nudgeMs: DEV && process.env.YCL_LIVEUI_NUDGE ? Number(process.env.YCL_LIVEUI_NUDGE) : undefined,
      onReady: () => refreshLive('a new interface arrived'), onBad: () => onLiveBad() }).init();
    app.on('activate', () => Live && Live.nudge('the app was activated'));
    appMenu(); syncTray(); openMain();
    setTimeout(launchGuardDone, 6000);
    Updater.start({ app, log, broadcast, showCard, hideCard, mod: () => ({ ...S.updater }), applyPatch: (p) => { if (p.modules?.updater) patch({ updater: p.modules.updater }); },
      setTray() {}, fireGlow() {}, notify(title, body) { try { if (Notification.isSupported() && !TEST) new Notification({ title, body, silent: true }).show(); } catch {} },
      uiSound() {}, markCleanExit: () => saveNow(), whatsNewPending: () => WhatsNew.wantsWhatsNew(app.getVersion(), raw.whatsNewSeen) });
    // first launch: the intro; after an update: the What's new film (once)
    if (!SELFTEST && !process.env.YCL_NO_FILMS) {
      if (!S.introSeen) setTimeout(() => playIntro('first'), 900);
      else if (WhatsNew.wantsWhatsNew(app.getVersion(), S.whatsNewSeen)) setTimeout(() => playWhatsNew('update'), 1800);
    }
    setTimeout(reminderCheck, 20000); { const t = setInterval(reminderCheck, 6 * 3600000); t.unref?.(); }
    if (SELFTEST === '1') selfTest();
  });
}

/* ------------------------------------------------------------------ the release gate's self test (YCL_SELFTEST=1)
   Runs from the packaged app in CI. It never cleans the real home: the clean check runs on a scratch home it makes. */
async function selfTest() {
  const out = []; const ok = (c, m) => out.push((c ? 'PASS ' : 'FAIL ') + m);
  const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
  try {
    ok(await until(() => mainWin && !mainWin.webContents.isLoading(), 10000), 'the window loads');
    ok(await until(async () => !!(await mainWin.webContents.executeJavaScript('!!document.querySelector("#ring") && document.querySelectorAll("nav button").length >= 6').catch(() => false)), 8000), 'the Clean home draws its ring and sections');
    for (const s of ['smart', 'lens', 'dupes', 'tidy', 'login', 'settings']) { await mainWin.webContents.executeJavaScript(`__ycl.go(${JSON.stringify(s)})`).catch(() => {}); ok(await until(async () => (await mainWin.webContents.executeJavaScript(`(document.querySelector('.page.on')||{}).id`).catch(() => '')) === 'p-' + s, 3000), `the ${s} page opens`); }
    ok(!Safety.check('/System/Library/CoreServices', HOME).ok && !Safety.check('/Library/Caches/x', HOME).ok && !Safety.check(path.join(HOME, 'Applications/X.app'), HOME).ok, 'the safety gate refuses /System, /Library and app bundles');
    // the scan worker answers on the real home (sizes only, nothing moves)
    const d = await runJob('du', { path: path.join(HOME, 'Library', 'Logs') }).promise; ok(d && typeof d.size === 'number', 'the scan worker measures a folder (' + d.size + ' bytes in Logs)');
    // a scratch home: scan finds the junk, the trash moves it, undo brings it back
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ycl-self-')); const hh = path.join(tmp, 'home'); fs.mkdirSync(path.join(hh, 'Library/Caches/com.example.cache'), { recursive: true }); fs.writeFileSync(path.join(hh, 'Library/Caches/com.example.cache/blob'), Buffer.alloc(4096));
    const r = await runJob('junk', { home: hh, ctx: { now: Date.now() } }).promise; const caches = r.cats.find(c => c.id === 'caches');
    ok(caches && caches.size === 4096, 'Smart Clean finds a cache in a scratch home');
    const tt = Trash({ home: hh, fakeDir: path.join(tmp, 'trash'), log }); const rec = await tt.trash(path.join(hh, 'Library/Caches/com.example.cache'));
    ok(rec.ok && fs.existsSync(path.join(tmp, 'trash', 'com.example.cache')), 'cleaning moves it to the trash');
    ok(tt.undo([rec]) === 1 && fs.existsSync(path.join(hh, 'Library/Caches/com.example.cache/blob')), 'undo puts it back');
    fs.rmSync(tmp, { recursive: true, force: true });
    ok(typeof Updater.actions.state === 'function' && !!Updater.actions.state().current, 'updater answers');
    ok(WhatsNew.WHATS_NEW.items.length > 0, 'What\'s new has items');
    { const li = Live && Live.info(); ok(!!li && li.network === false && Live.root() === __dirname && /ui[\/\\]index\.html$/.test(UI('index.html')), `1.1: live UI updates are wired, offline in the self test, on the built-in interface (API ${UIAPI.UI_API})`); }
    ok(['granted', 'missing', 'unknown'].includes(fdaStatus()), 'Full Disk Access status reads (' + fdaStatus() + ')');
  } catch (e) { ok(false, 'self test crashed: ' + e.message); }
  const fails = out.filter(l => l.startsWith('FAIL')).length;
  for (const l of out) log('selftest', l);
  log(fails ? `selftest FAILED ${fails}` : 'selftest pass');
  try { process.stdout.write(out.join('\n') + '\n' + (fails ? 'SELFTEST FAILED\n' : 'SELFTEST PASS\n')); } catch {}
  saveNow(); app.exit(fails ? 1 : 0);
}
module.exports = { _test: { get Live() { return Live; }, refreshLive, holdWork: (d) => { workInFlight += d; }, get lastInput() { return lastInput; }, get S() { return S; }, get mainWin() { return mainWin; }, HOME, openMain, playIntro, playWhatsNew, showCard, Updater, patch, runJob, T, Tidy, Login, stats, get introWin() { return introWin; }, get wnWin() { return wnWin; } } };
