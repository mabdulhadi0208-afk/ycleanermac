// Tidy Mac: calm, reversible changes to how macOS looks. Each item is a set of `defaults` writes (plus a restart of the
// Dock, Finder or SystemUIServer where macOS needs one). Before the first write, yCleaner reads and keeps what was there
// (the value and its type, or that the key did not exist), so Restore puts back exactly that, and Restore all undoes
// everything. The runner is injected: the real one calls /usr/bin/defaults and killall; tests use a fake store.
// The Desktop tidy (move loose files into dated folders, with Undo) lives here too.
const fs = require('fs'), path = require('path');

// every change, shown to the user word for word before it applies (`what`)
const ITEMS = [
  { id: 'desktopIcons', title: 'Hide desktop icons', desc: 'A clean desktop. Your files stay in the Desktop folder in Finder.', restart: 'Finder',
    writes: [['com.apple.finder', 'CreateDesktop', 'bool', false]] },
  { id: 'dockRecents', title: 'Hide recent apps in the Dock', desc: 'Only the apps you keep in the Dock, and the ones that are open.', restart: 'Dock',
    writes: [['com.apple.dock', 'show-recents', 'bool', false]] },
  { id: 'dockAutohide', title: 'Hide the Dock, and show it faster', desc: 'The Dock slides away and comes back the moment you reach for it.', restart: 'Dock',
    writes: [['com.apple.dock', 'autohide', 'bool', true], ['com.apple.dock', 'autohide-delay', 'float', 0], ['com.apple.dock', 'autohide-time-modifier', 'float', 0.35]] },
  { id: 'dockMinimal', title: 'A minimal Dock', desc: 'Smaller icons, windows minimise into their app, and a quick scale effect.', restart: 'Dock',
    writes: [['com.apple.dock', 'tilesize', 'int', 44], ['com.apple.dock', 'minimize-to-application', 'bool', true], ['com.apple.dock', 'mineffect', 'string', 'scale']] },
  { id: 'menuBar', title: 'Hide the menu bar', desc: 'The menu bar hides until you move to the top of the screen. Some apps notice after they reopen.', restart: null,
    writes: [['NSGlobalDomain', '_HIHideMenuBar', 'bool', true]] },
  { id: 'extensions', title: 'Show file extensions', desc: 'See .pdf, .zip and .dmg, so you always know what a file is.', restart: 'Finder',
    writes: [['NSGlobalDomain', 'AppleShowAllExtensions', 'bool', true]] },
  { id: 'screenshots', title: 'Screenshots go to Pictures', desc: 'New screenshots land in Pictures, Screenshots instead of the Desktop, without the window shadow.', restart: 'SystemUIServer', mkdir: 'Pictures/Screenshots',
    writes: [['com.apple.screencapture', 'location', 'string', '~/Pictures/Screenshots'], ['com.apple.screencapture', 'disable-shadow', 'bool', true]] },
  { id: 'finder', title: 'A cleaner Finder', desc: 'Path bar and status bar on, search the current folder first, and no .DS_Store files on network and USB drives.', restart: 'Finder',
    writes: [['com.apple.finder', 'ShowPathbar', 'bool', true], ['com.apple.finder', 'ShowStatusBar', 'bool', true], ['com.apple.finder', 'FXDefaultSearchScope', 'string', 'SCcf'],
      ['com.apple.desktopservices', 'DSDontWriteNetworkStores', 'bool', true], ['com.apple.desktopservices', 'DSDontWriteUSBStores', 'bool', true]] },
];
// not a defaults change: macOS keeps no setting for Tips that an app may write, so this item opens the right pane
const GUIDES = [
  { id: 'tips', title: 'Quiet Tips and Get Started', desc: 'macOS lets only you turn these off. yCleaner opens Notifications in System Settings; switch off Tips there.', url: 'x-apple.systempreferences:com.apple.Notifications-Settings.extension' },
];

const fmtVal = (type, v) => type === 'bool' ? (v ? 'true' : 'false') : String(v);
// the exact commands an item runs, for the "what it will do" sheet
function what(item, home) {
  const lines = []; if (item.mkdir) lines.push(`mkdir -p ~/${item.mkdir}`);
  for (const [d, k, t, v] of item.writes) lines.push(`defaults write ${d} ${k} -${t} ${fmtVal(t, v)}`);
  if (item.restart) lines.push(`killall ${item.restart}`);
  return lines;
}
const expand = (v, home) => (typeof v === 'string' && v.startsWith('~/') ? path.join(home, v.slice(2)) : v);

// runner: { read(domain, key) -> Promise<{ exists, type, value }>, write(domain, key, type, value), del(domain, key), restart(name) }
function Tidy({ runner, home, load, save }) {
  const st = () => load() || {};   // { [id]: { on: true, prev: [[domain, key, {exists,type,value}]] } }
  async function apply(id) {
    const item = ITEMS.find(i => i.id === id); if (!item) throw new Error('unknown item ' + id);
    const s = st(); if (s[id] && s[id].on) return s[id];
    const prev = [];
    for (const [d, k] of item.writes) prev.push([d, k, await runner.read(d, k)]);
    if (item.mkdir) fs.mkdirSync(path.join(home, item.mkdir), { recursive: true });
    for (const [d, k, t, v] of item.writes) await runner.write(d, k, t, expand(v, home));
    s[id] = { on: true, prev, at: Date.now() }; save(s);
    if (item.restart) await runner.restart(item.restart);
    return s[id];
  }
  async function restore(id) {
    const item = ITEMS.find(i => i.id === id); const s = st(); const rec = s[id]; if (!item || !rec) return false;
    for (const [d, k, p] of rec.prev) { if (p && p.exists) await runner.write(d, k, p.type, p.value); else await runner.del(d, k); }
    delete s[id]; save(s);
    if (item.restart) await runner.restart(item.restart);
    return true;
  }
  async function restoreAll() { let n = 0; for (const id of Object.keys(st())) if (await restore(id)) n++; return n; }
  const state = () => { const s = st(); return ITEMS.map(i => ({ id: i.id, title: i.title, desc: i.desc, on: !!(s[i.id] && s[i.id].on), what: what(i, home), restart: i.restart })); };
  return { apply, restore, restoreAll, state };
}

// the real runner: /usr/bin/defaults through the worker-thread exec (lib/procs.js)
function MacRunner(sh) {
  const typeOf = (s) => { const m = /Type is (\w+)/.exec(s || ''); return m ? ({ boolean: 'bool', integer: 'int', float: 'float', string: 'string' })[m[1]] || null : null; };
  return {
    async read(d, k) {
      const t = typeOf(await sh('defaults', ['read-type', d, k]));
      if (!t) return { exists: false };
      const raw = await sh('defaults', ['read', d, k]);
      const value = t === 'bool' ? raw === '1' : t === 'int' ? parseInt(raw, 10) : t === 'float' ? parseFloat(raw) : raw;
      return { exists: true, type: t, value };
    },
    write: (d, k, t, v) => sh('defaults', ['write', d, k, '-' + t, fmtVal(t, v)]),
    del: (d, k) => sh('defaults', ['delete', d, k]),
    restart: (name) => sh('killall', [name]),
  };
}
// the fake runner (tests and screenshots): a JSON file standing in for the defaults database
function FakeRunner(file) {
  const db = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };
  const put = (o) => fs.writeFileSync(file, JSON.stringify(o, null, 1));
  const restarts = [];
  return {
    async read(d, k) { const o = db(); const v = o[d] && o[d][k]; return v ? { exists: true, type: v.type, value: v.value } : { exists: false }; },
    async write(d, k, t, v) { const o = db(); (o[d] = o[d] || {})[k] = { type: t, value: v }; put(o); },
    async del(d, k) { const o = db(); if (o[d]) delete o[d][k]; put(o); },
    async restart(n) { restarts.push(n); },
    restarts, db,
  };
}

/* ------------------------------------------------------------------ the Desktop tidy */
// moves loose files (not folders, not hidden files, not aliases to apps) on the Desktop into Desktop/Tidied/<YYYY-MM>, by
// each file's modified month. Returns a manifest [[from, to]] that undoDesktop() walks back.
function planDesktop(home) {
  const desk = path.join(home, 'Desktop'), out = [];
  let list = []; try { list = fs.readdirSync(desk, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    if (e.name.startsWith('.') || !e.isFile() || /\.app$/i.test(e.name)) continue;
    const from = path.join(desk, e.name); let st; try { st = fs.lstatSync(from); } catch { continue; }
    const d = new Date(st.mtimeMs), m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    out.push({ from, name: e.name, folder: m });
  }
  return out;
}
function tidyDesktop(home) {
  const desk = path.join(home, 'Desktop'), moved = [];
  for (const p of planDesktop(home)) {
    const dir = path.join(desk, 'Tidied', p.folder); fs.mkdirSync(dir, { recursive: true });
    let to = path.join(dir, p.name), n = 2; const ext = path.extname(p.name), base = p.name.slice(0, p.name.length - ext.length);
    while (fs.existsSync(to)) to = path.join(dir, `${base} ${n++}${ext}`);
    try { fs.renameSync(p.from, to); moved.push([p.from, to]); } catch {}
  }
  return moved;
}
function undoDesktop(manifest) {
  let n = 0; const dirs = new Set();
  for (const [from, to] of (manifest || []).slice().reverse()) {
    if (!fs.existsSync(to) || fs.existsSync(from)) continue;
    try { fs.renameSync(to, from); n++; dirs.add(path.dirname(to)); } catch {}
  }
  // leave no empty Tidied folders behind
  for (const d of dirs) { try { if (!fs.readdirSync(d).length) fs.rmdirSync(d); const up = path.dirname(d); if (!fs.readdirSync(up).length) fs.rmdirSync(up); } catch {} }
  return n;
}

module.exports = { ITEMS, GUIDES, Tidy, MacRunner, FakeRunner, what, planDesktop, tidyDesktop, undoDesktop };
