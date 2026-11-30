// yCleaner's scanners: sizes (du), Smart Clean's junk finder, Space Lens and Duplicates. Plain async Node, no Electron,
// so they run on a worker thread (lib/scanwork.js) in the app and straight from test/unit.js on a fake home.
// Every walk: lstat only (a symlink is counted as itself and never followed), stops at app bundles and other packages
// (counted as one item, never opened), checks `job.cancelled` between folders, and reports progress through job.tick().
const fs = require('fs'), fsp = fs.promises, path = require('path'), crypto = require('crypto');

const PACKAGE = /\.(app|framework|bundle|plugin|kext|photoslibrary|fcpbundle|logicx|band|musiclibrary|tvlibrary|imovielibrary|xcarchive|pkg|mpkg|rtfd|pages|numbers|key|sparsebundle)$/i;
const DAY = 86400000;
const noop = () => {};
function mkJob(job) { job = job || {}; if (!job.tick) job.tick = noop; return job; }

// the size of a file or folder in bytes (logical sizes, like Finder's "size"), and how many files it holds
async function du(p, job) {
  job = mkJob(job);
  let st; try { st = await fsp.lstat(p); } catch { return { size: 0, files: 0 }; }
  if (!st.isDirectory()) return { size: st.size, files: 1 };
  let size = 0, files = 0; const stack = [p];
  while (stack.length) {
    if (job.cancelled) break;
    const dir = stack.pop(); let dh;
    try { dh = await fsp.opendir(dir); } catch { continue; }
    try {
      for await (const e of dh) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) { stack.push(f); continue; }
        try { const s = await fsp.lstat(f); size += s.size; files++; } catch {}
      }
    } catch {}
    job.tick({ dir, size, files });
  }
  return { size, files };
}

async function list(dir) { try { return (await fsp.readdir(dir, { withFileTypes: true })).filter(e => e.name !== '.DS_Store' && e.name !== '.localized'); } catch (e) { return e && (e.code === 'EPERM' || e.code === 'EACCES') ? 'denied' : []; } }
async function stat(p) { try { return await fsp.lstat(p); } catch { return null; } }

/* ------------------------------------------------------------------ Smart Clean */
// Library/Caches folders that are left alone: things macOS and iCloud need, ones another category counts, and our own
const CACHE_SKIP = new Set(['com.apple.bird', 'com.apple.akd', 'CloudKit', 'com.apple.nsurlsessiond', 'com.apple.iCloudHelper', 'com.apple.cloudd', 'FamilyCircle',
  'com.apple.ap.adprivacyd', 'com.apple.findmy.fmipcore', 'com.apple.findmy.fmfcore', 'com.apple.homed', 'com.apple.HomeKit', 'com.apple.passd', 'com.apple.containermanagerd',
  'Homebrew', 'Yarn', 'pip', 'Google', 'BraveSoftware', 'Microsoft Edge', 'company.thebrowser.Browser', 'Firefox', 'com.apple.Safari', 'app.ycleaner', 'yCleaner', 'ycleanermac-updater']);
const CATS = [
  { id: 'caches', label: 'User caches', icon: 'box', on: true, desc: 'Files apps keep so they open faster. Apps make them again when they need them.' },
  { id: 'logs', label: 'App logs', icon: 'file', on: true, desc: 'Diagnostic logs apps write as they run. Nothing reads them once they are old.' },
  { id: 'xcode', label: 'Xcode leftovers', icon: 'hammer', on: true, desc: 'DerivedData, archives older than 90 days, and support files for iOS versions you no longer run.' },
  { id: 'sims', label: 'Unavailable simulators', icon: 'phone', on: false, kind: 'command', cmd: ['xcrun', 'simctl', 'delete', 'unavailable'], desc: 'Simulators for runtimes Xcode no longer has. Removed by Xcode itself, so this one does not go to the Trash.' },
  { id: 'backups', label: 'Old iOS backups', icon: 'phone', on: false, never: true, desc: 'Backups of your iPhone or iPad. Listed so you can see them; never ticked for you.' },
  { id: 'brew', label: 'Homebrew cache', icon: 'box', on: false, kind: 'command', cmd: ['brew', 'cleanup', '-s'], desc: 'Downloads Homebrew keeps after installing. Cleared by brew cleanup, so this one does not go to the Trash.' },
  { id: 'dev', label: 'npm, yarn and pip caches', icon: 'code', on: true, desc: 'Package downloads the next install fetches again if it needs them.' },
  { id: 'browsers', label: 'Browser caches', icon: 'globe', on: true, desc: 'Chrome, Brave, Edge, Arc, Firefox and Safari caches. Never your profiles, history, cookies or passwords.' },
  { id: 'installers', label: 'Installers in Downloads', icon: 'down', on: true, desc: 'Disk images and packages older than 7 days, and zips that sit next to their unpacked folder.' },
  { id: 'shots', label: 'Old screenshots on the Desktop', icon: 'image', on: false, desc: 'Screenshots and screen recordings on the Desktop older than 30 days.' },
  { id: 'mail', label: 'Mail downloads', icon: 'mail', on: true, desc: 'Copies of attachments Mail saved when you opened them. The originals stay in Mail.' },
  { id: 'trash', label: 'Trash', icon: 'trash', on: false, kind: 'empty', desc: 'What is already in the Trash. Emptying it is a separate step, and you confirm it first.' },
];

// finds the items of every category. ctx: { now, brew: bool, xcrun: bool }. Returns { cats: [{ ...cat, items: [{ path, name, note }] }], denied: [paths] }
async function findJunk(home, ctx = {}) {
  const now = ctx.now || Date.now(), H = (...a) => path.join(home, ...a), denied = [];
  const kids = async (rel, filter) => { const d = H(rel); const l = await list(d); if (l === 'denied') { denied.push(d); return []; } return l.filter(e => !filter || filter(e)).map(e => ({ path: path.join(d, e.name), name: e.name })); };
  const exists = async (rel) => !!(await stat(H(rel)));
  const out = {};
  out.caches = await kids('Library/Caches', e => !CACHE_SKIP.has(e.name) && !e.isSymbolicLink());
  out.logs = await kids('Library/Logs', e => e.name !== 'yCleaner');
  // Xcode
  const x = [];
  x.push(...(await kids('Library/Developer/Xcode/DerivedData', e => e.isDirectory())).map(i => ({ ...i, note: 'DerivedData' })));
  for (const day of await kids('Library/Developer/Xcode/Archives', e => e.isDirectory())) {
    for (const a of (await kids(path.relative(home, day.path), e => /\.xcarchive$/.test(e.name)))) { const s = await stat(a.path); if (s && now - s.mtimeMs > 90 * DAY) x.push({ ...a, note: 'Archive from ' + day.name }); }
  }
  for (const plat of ['iOS DeviceSupport', 'watchOS DeviceSupport', 'tvOS DeviceSupport']) {
    const vs = await kids('Library/Developer/Xcode/' + plat, e => e.isDirectory());
    if (vs.length > 1) { vs.sort((a, b) => verCmp(b.name, a.name)); for (const v of vs.slice(1)) x.push({ ...v, note: 'Old ' + plat.split(' ')[0] + ' device support' }); }
  }
  out.xcode = x;
  out.sims = ctx.xcrun && (await exists('Library/Developer/CoreSimulator/Devices')) ? [{ path: H('Library/Developer/CoreSimulator/Devices'), name: 'Simulators Xcode can no longer run', cmd: true }] : null;
  out.backups = (await kids('Library/Application Support/MobileSync/Backup', e => e.isDirectory())).map(i => ({ ...i, note: 'Device backup' }));
  out.brew = ctx.brew && (await exists('Library/Caches/Homebrew')) ? [{ path: H('Library/Caches/Homebrew'), name: 'Homebrew downloads', cmd: true }] : null;
  const dev = [];
  for (const rel of ['.npm/_cacache', '.yarn/berry/cache', '.cache/yarn', '.cache/pip']) dev.push(...await kids(rel));
  for (const rel of ['Library/Caches/Yarn', 'Library/Caches/pip']) if (await exists(rel)) dev.push({ path: H(rel), name: rel.split('/').pop() });
  out.dev = dev;
  const br = [];
  const BR = [['Google/Chrome', 'Chrome'], ['BraveSoftware/Brave-Browser', 'Brave'], ['Microsoft Edge', 'Edge'], ['company.thebrowser.Browser', 'Arc'], ['Firefox', 'Firefox'], ['com.apple.Safari', 'Safari']];
  for (const [rel, name] of BR) if (await exists('Library/Caches/' + rel)) br.push({ path: H('Library/Caches', rel), name: name + ' cache' });
  if (await exists('Library/Containers/com.apple.Safari/Data/Library/Caches')) br.push(...(await kids('Library/Containers/com.apple.Safari/Data/Library/Caches')).map(i => ({ ...i, note: 'Safari' })));
  for (const [rel, name] of [['Google/Chrome', 'Chrome'], ['BraveSoftware/Brave-Browser', 'Brave'], ['Microsoft Edge', 'Edge'], ['Arc/User Data', 'Arc']]) {
    for (const prof of await kids('Library/Application Support/' + rel, e => e.isDirectory() && /^(Default|Profile \d+|Guest Profile)$/.test(e.name))) {
      for (const c of ['Code Cache', 'GPUCache']) { const p = path.join(prof.path, c); if (await stat(p)) br.push({ path: p, name: `${name} ${c}`, note: prof.name }); }
    }
  }
  out.browsers = br;
  out.installers = [];
  { const dl = await kids('Downloads'); const names = new Set(dl.map(i => i.name));
    for (const i of dl) { const s = await stat(i.path); if (!s || !s.isFile()) continue;
      if (/\.(dmg|pkg)$/i.test(i.name) && now - s.mtimeMs > 7 * DAY) out.installers.push({ ...i, note: 'Installer' });
      else if (/\.zip$/i.test(i.name) && names.has(i.name.replace(/\.zip$/i, ''))) { const d = await stat(i.path.replace(/\.zip$/i, '')); if (d && d.isDirectory()) out.installers.push({ ...i, note: 'Already unpacked' }); } } }
  out.shots = [];
  for (const i of await kids('Desktop')) { if (!/^(Screenshot|Screen Shot|Screen Recording|CleanShot) .*\.(png|jpe?g|heic|mov|mp4)$/i.test(i.name)) continue; const s = await stat(i.path); if (s && s.isFile() && now - s.mtimeMs > 30 * DAY) out.shots.push({ ...i, note: 'Screenshot' }); }
  out.mail = [...await kids('Library/Containers/com.apple.mail/Data/Library/Mail Downloads'), ...await kids('Library/Mail Downloads')];
  out.trash = (await kids('.Trash')).map(i => ({ ...i, inTrash: true }));
  const cats = CATS.filter(c => out[c.id] !== null).map(c => ({ ...c, items: out[c.id] || [] }));
  return { cats, denied };
}
function verCmp(a, b) { const A = String(a).match(/\d+/g) || [], B = String(b).match(/\d+/g) || []; for (let i = 0; i < Math.max(A.length, B.length); i++) { const d = (+A[i] || 0) - (+B[i] || 0); if (d) return d; } return 0; }

// findJunk, then the size of every item, category by category, reporting as it goes
async function scanJunk(home, ctx, job) {
  job = mkJob(job);
  const r = await findJunk(home, ctx); let total = 0, files = 0;
  for (const c of r.cats) {
    if (job.cancelled) break;
    c.size = 0; c.count = 0;
    for (const it of c.items) {
      if (job.cancelled) break;
      const d = await du(it.path, { get cancelled() { return job.cancelled; }, tick: (p) => job.tick({ phase: 'size', cat: c.id, dir: p.dir, size: total + c.size + p.size, files: files + p.files }) });
      it.size = d.size; it.files = d.files; c.size += d.size; c.count += it.cmd ? 0 : 1; files += d.files;
    }
    c.items.sort((a, b) => b.size - a.size);
    total += c.size;
    job.tick({ phase: 'cat', cat: c.id, catSize: c.size, size: total, files }, true);
  }
  return { ...r, total, files, cancelled: !!job.cancelled };
}

/* ------------------------------------------------------------------ Space Lens */
// one level of a folder with every child's full size, plus the biggest files anywhere below and the large, old ones
async function lens(root, job, opts = {}) {
  job = mkJob(job);
  const now = opts.now || Date.now(), BIG = opts.bigBytes || 500e6, OLD = opts.oldMs || 182 * DAY, TOPN = opts.top || 60;
  const top = [], old = []; let scanned = 0, total = 0;
  const keepTop = (f) => { if (top.length < TOPN) { top.push(f); top.sort((a, b) => b.size - a.size); } else if (f.size > top[top.length - 1].size) { top[top.length - 1] = f; top.sort((a, b) => b.size - a.size); } };
  const kids = await list(root); if (kids === 'denied') return { root, denied: true, total: 0, children: [], files: [], old: [] };
  const children = [];
  for (const e of kids) {
    if (job.cancelled) break;
    const p = path.join(root, e.name); const st = await stat(p); if (!st) continue;
    const ch = { path: p, name: e.name, size: 0, files: 0, dir: st.isDirectory() && !st.isSymbolicLink(), pkg: PACKAGE.test(e.name) };
    if (!ch.dir) { ch.size = st.size; ch.files = 1; total += st.size; scanned++; const f = { path: p, name: e.name, size: st.size, atime: st.atimeMs, mtime: st.mtimeMs }; keepTop(f); if (st.size >= BIG && now - Math.max(st.atimeMs, st.mtimeMs) > OLD) old.push(f); }
    else {
      const stack = [p];
      while (stack.length) {
        if (job.cancelled) break;
        const dir = stack.pop(); let dh; try { dh = await fsp.opendir(dir); } catch { continue; }
        try { for await (const k of dh) {
          const f = path.join(dir, k.name);
          if (k.isDirectory()) { if (!PACKAGE.test(k.name) || ch.pkg) stack.push(f); else { const d = await du(f, job); ch.size += d.size; ch.files += d.files; total += d.size; scanned += d.files; keepTop({ path: f, name: k.name, size: d.size, pkg: true, atime: 0, mtime: 0 }); } continue; }
          let s; try { s = await fsp.lstat(f); } catch { continue; }
          ch.size += s.size; ch.files++; total += s.size; scanned++;
          if (!ch.pkg && s.size > 5e6) { const it = { path: f, name: k.name, size: s.size, atime: s.atimeMs, mtime: s.mtimeMs }; keepTop(it); if (s.size >= BIG && now - Math.max(s.atimeMs, s.mtimeMs) > OLD) old.push(it); }
        } } catch {}
        job.tick({ dir, files: scanned, size: total, child: e.name });
      }
    }
    children.push(ch);
    job.tick({ files: scanned, size: total, child: e.name, children: children.slice().sort((a, b) => b.size - a.size).slice(0, 40) }, true);
  }
  children.sort((a, b) => b.size - a.size); old.sort((a, b) => b.size - a.size);
  return { root, total, files: scanned, children, top, old, cancelled: !!job.cancelled };
}

/* ------------------------------------------------------------------ Duplicates */
async function hashFile(p, limit) {
  return new Promise((res) => { const h = crypto.createHash('sha1'); const s = fs.createReadStream(p, limit ? { start: 0, end: limit - 1 } : {}); s.on('error', () => res(null)); s.on('data', b => h.update(b)); s.on('end', () => res(h.digest('hex'))); });
}
// match by size, then by the first 16 KB, then by the whole file. Keeps the newest of each group by default.
async function dupes(roots, job, opts = {}) {
  job = mkJob(job);
  const MIN = opts.minBytes || 1024, bySize = new Map(); let seen = 0;
  for (const r of roots) {
    const stack = [r];
    while (stack.length) {
      if (job.cancelled) break;
      const dir = stack.pop(); let dh; try { dh = await fsp.opendir(dir); } catch { continue; }
      try { for await (const e of dh) {
        if (e.name.startsWith('.')) continue;
        const f = path.join(dir, e.name);
        if (e.isDirectory()) { if (!PACKAGE.test(e.name)) stack.push(f); continue; }
        if (!e.isFile()) continue;
        let s; try { s = await fsp.lstat(f); } catch { continue; }
        seen++; if (s.size < MIN) continue;
        const g = bySize.get(s.size); const it = { path: f, name: e.name, size: s.size, mtime: s.mtimeMs, ino: s.ino, dev: s.dev };
        if (g) g.push(it); else bySize.set(s.size, [it]);
      } } catch {}
      job.tick({ phase: 'walk', dir, files: seen });
    }
  }
  const groups = []; let hashed = 0; const cands = [...bySize.values()].filter(g => g.length > 1);
  const todo = cands.reduce((n, g) => n + g.length, 0);
  for (const g0 of cands) {
    if (job.cancelled) break;
    // hard links to the same file are one file, not duplicates
    const g = []; const ids = new Set(); for (const f of g0) { const k = f.dev + ':' + f.ino; if (!ids.has(k)) { ids.add(k); g.push(f); } }
    if (g.length < 2) continue;
    const byHead = new Map(); for (const f of g) { const h = await hashFile(f.path, 16384); hashed++; if (!h) continue; (byHead.get(h) || byHead.set(h, []).get(h)).push(f); }
    for (const hg of byHead.values()) {
      if (hg.length < 2) continue;
      const byFull = new Map(); for (const f of hg) { const h = g[0].size <= 16384 ? 'head' : await hashFile(f.path); if (!h) continue; (byFull.get(h) || byFull.set(h, []).get(h)).push(f); }
      for (const [h, fg] of byFull) if (fg.length > 1) { fg.sort((a, b) => b.mtime - a.mtime); groups.push({ size: fg[0].size, hash: h, files: fg.map(({ ino, dev, ...f }) => f), keep: fg[0].path, wasted: fg[0].size * (fg.length - 1) }); }
    }
    job.tick({ phase: 'hash', files: seen, hashed, todo });
  }
  groups.sort((a, b) => b.wasted - a.wasted);
  return { groups, files: seen, wasted: groups.reduce((n, g) => n + g.wasted, 0), cancelled: !!job.cancelled };
}

module.exports = { du, findJunk, scanJunk, lens, dupes, CATS, CACHE_SKIP, verCmp, PACKAGE };
