// Moving things to the Trash, Undo, and emptying the Trash. Every path is checked by lib/safety.js first.
// In the app, trash() is Electron's shell.trashItem (Finder's own Trash, so Put Back works). Undo finds the item in
// ~/.Trash again (macOS may rename it when the name is taken) and moves it back where it was.
// Tests and screenshots pass a fake trash folder (YCL_FAKE_TRASH) and nothing touches the real Trash.
const fs = require('fs'), path = require('path');
const Safety = require('./safety.js');

function Trash({ home, trashItem, fakeDir, log }) {
  const lg = log || (() => {});
  const dir = () => fakeDir || path.join(home, '.Trash');
  // the newest entry in the Trash that is this item under its own name or a renamed copy of it
  function locate(original, size) {
    const name = path.basename(original), ext = path.extname(name), base = name.slice(0, name.length - ext.length);
    let best = null;
    let list = []; try { list = fs.readdirSync(dir()); } catch { return null; }
    for (const n of list) {
      if (n !== name && !(n.startsWith(base) && n.endsWith(ext))) continue;
      const p = path.join(dir(), n); let st; try { st = fs.lstatSync(p); } catch { continue; }
      if (size != null && st.isFile() && st.size !== size) continue;
      if (!best || st.ctimeMs > best.t) best = { p, t: st.ctimeMs };
    }
    return best ? best.p : null;
  }
  async function trash(p, opts = {}) {
    const c = Safety.check(p, home, opts); if (!c.ok) return { ok: false, path: p, why: c.why };
    let size = null; try { const st = fs.lstatSync(p); if (st.isFile()) size = st.size; } catch {}
    try {
      if (fakeDir) {
        fs.mkdirSync(fakeDir, { recursive: true });
        const name = path.basename(p), ext = path.extname(name), base = name.slice(0, name.length - ext.length);
        let to = path.join(fakeDir, name), n = 2; while (fs.existsSync(to)) to = path.join(fakeDir, `${base} ${n++}${ext}`);
        fs.renameSync(p, to); return { ok: true, path: p, at: to, size };
      }
      await trashItem(p);
      return { ok: true, path: p, at: locate(p, size), size };
    } catch (e) { lg('trash failed', p, e.message); return { ok: false, path: p, why: e.code === 'EPERM' || e.code === 'EACCES' ? 'macOS did not allow it (Full Disk Access)' : e.message }; }
  }
  async function trashMany(paths, opts, onEach) {
    const out = [];
    for (const p of paths) { const r = await trash(p, opts); out.push(r); if (onEach) onEach(r); }
    return out;
  }
  // put back what trashMany moved (records from trash()); never over something that is there now
  function undo(records) {
    let n = 0;
    for (const r of (records || []).slice().reverse()) {
      if (!r || !r.ok || !r.at || fs.existsSync(r.path)) continue;
      if (!fs.existsSync(r.at)) continue;
      try { fs.mkdirSync(path.dirname(r.path), { recursive: true }); fs.renameSync(r.at, r.path); n++; } catch (e) { lg('undo failed', r.path, e.message); }
    }
    return n;
  }
  // empty the Trash: only ever the Trash folder's own contents. Returns { ok, freed, left }
  function empty(du) {
    const d = dir(); let list; try { list = fs.readdirSync(d); } catch (e) { return { ok: false, why: e.code === 'EPERM' || e.code === 'EACCES' ? 'fda' : 'missing', freed: 0, left: 0 }; }
    let freed = 0, left = 0;
    for (const n of list) {
      if (n === '.DS_Store' && !fakeDir) continue;
      const p = path.join(d, n); const s = du ? du(p) : 0;
      try { fs.rmSync(p, { recursive: true, force: true }); freed += s; } catch { left++; }
    }
    return { ok: left === 0, freed, left };
  }
  return { trash, trashMany, undo, empty, locate, dir };
}
// a quick synchronous size, for emptying the Trash (lstat only, never follows links)
function duSync(p) {
  let st; try { st = fs.lstatSync(p); } catch { return 0; }
  if (!st.isDirectory()) return st.size;
  let n = 0; let list = []; try { list = fs.readdirSync(p); } catch { return 0; }
  for (const k of list) n += duSync(path.join(p, k));
  return n;
}
module.exports = { Trash, duSync };
