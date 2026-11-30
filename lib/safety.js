// yCleaner's safety gate. Every path that yCleaner moves to the Trash, moves aside or measures for cleaning passes check()
// first. The rules never bend:
//   - a hard allowlist of roots inside the user's home (ROOTS below); a root itself is never removed, only what is in it
//   - nothing outside the home: not /System, not /Library, not /Applications, not another user
//   - no app bundles (any part of the path ending in .app), so an app is never taken apart
//   - no symlink escapes: the real path of the parent folder must still be inside the same allowed root, and a symlink
//     item is only accepted when it points inside the home (the link itself is what moves, never its target)
// Pure apart from fs reads, so test/unit.js runs it on a fake home.
const fs = require('fs'), path = require('path');

// paths relative to the home. `deep` roots accept anything below them; a RegExp matches the whole relative path of the
// item's root folder (used for browser profile caches, so only the cache folders inside a profile ever qualify)
const ROOTS = [
  'Library/Caches',
  'Library/Logs',
  'Library/Developer/Xcode/DerivedData',
  'Library/Developer/Xcode/Archives',
  'Library/Developer/Xcode/iOS DeviceSupport',
  'Library/Application Support/MobileSync/Backup',
  'Library/Containers/com.apple.mail/Data/Library/Mail Downloads',
  'Library/Mail Downloads',
  'Library/Containers/com.apple.Safari/Data/Library/Caches',
  '.npm/_cacache',
  '.yarn/berry/cache',
  '.cache/pip',
  '.cache/yarn',
  '.Trash',
  'Downloads', 'Desktop', 'Documents', 'Pictures', 'Movies', 'Music',
  // Chromium browsers keep two pure caches inside each profile: Code Cache and GPUCache. Only those, never the profile.
  /^Library\/Application Support\/(Google\/Chrome|BraveSoftware\/Brave-Browser|Microsoft Edge|Arc\/User Data)\/(Default|Profile \d+|Guest Profile)\/(Code Cache|GPUCache)$/,
];
// never, whatever the root says (checked against every path segment relative to the home)
const NEVER_SEGMENT = /\.(app|framework|kext|bundle|plugin|appex|xpc|systemextension)$/i;
const NEVER_ABS = ['/System', '/Library', '/Applications', '/usr', '/bin', '/sbin', '/private', '/etc', '/var', '/opt', '/Volumes', '/cores', '/dev'];

function real(p) { try { return fs.realpathSync.native ? fs.realpathSync.native(p) : fs.realpathSync(p); } catch { return null; } }
const inside = (child, parent) => child === parent || child.startsWith(parent.endsWith(path.sep) ? parent : parent + path.sep);

// the allowed root that holds `rel` (a path relative to the home), or null. Returns the root's relative path.
function rootOf(rel) {
  for (const r of ROOTS) {
    if (typeof r === 'string') { if (rel.startsWith(r + '/')) return r; }
    else {
      // a pattern root names the cache folder itself: that folder may go as a whole (its parent is the root), and so may
      // anything inside it
      if (r.test(rel)) return path.posix.dirname(rel);
      const parts = rel.split('/'); for (let i = parts.length - 1; i > 0; i--) { const head = parts.slice(0, i).join('/'); if (r.test(head)) return head; }
    }
  }
  return null;
}

// check(p, home) -> { ok: true, path, root } or { ok: false, why }
function check(p, home, opts = {}) {
  if (typeof p !== 'string' || !p || p.includes('\0')) return { ok: false, why: 'not a path' };
  if (!path.isAbsolute(p)) return { ok: false, why: 'not an absolute path' };
  const abs = path.resolve(p);
  if (p.split('/').some(s => s === '..' || s === '.')) return { ok: false, why: 'path has .. or odd parts' };
  if (!home || !path.isAbsolute(home)) return { ok: false, why: 'no home folder' };
  const H = path.resolve(home), HR = real(H) || H;
  if (!inside(abs, H) || abs === H) {
    if (NEVER_ABS.some(n => inside(abs, n))) return { ok: false, why: 'a system path: yCleaner never touches it' };
    return { ok: false, why: 'outside your home folder' };
  }
  const rel = path.relative(H, abs);
  if (rel.split('/').some(s => NEVER_SEGMENT.test(s))) return { ok: false, why: 'inside an app or system bundle' };
  const root = rootOf(rel);
  if (!root) return { ok: false, why: 'not in a folder yCleaner cleans' };
  if (opts.roots && !opts.roots.includes(root)) return { ok: false, why: 'not in the folders this section may touch' };
  // the parent folder, followed through any symlinks, must still sit inside the same root, inside the real home
  const rootReal = real(path.join(H, root));
  const parentReal = real(path.dirname(abs));
  if (!rootReal || !parentReal) return { ok: false, why: 'the folder is gone' };
  if (!inside(rootReal, HR)) return { ok: false, why: 'the root folder is a link out of your home' };
  if (!inside(parentReal, rootReal)) return { ok: false, why: 'a symlink leads out of the folder' };
  let st; try { st = fs.lstatSync(abs); } catch { return { ok: false, why: 'the item is gone' }; }
  if (st.isSymbolicLink()) {
    // the link itself moves, never what it points at; still refuse links that point out of the home, so nothing that looks
    // like it belongs to the user is really something else
    let target; try { target = path.resolve(path.dirname(abs), fs.readlinkSync(abs)); } catch { return { ok: false, why: 'unreadable link' }; }
    if (!inside(target, H) && !inside(target, HR)) return { ok: false, why: 'a symlink that points out of your home' };
  } else if (!st.isFile() && !st.isDirectory()) return { ok: false, why: 'not a file or folder' };
  return { ok: true, path: abs, root, isDir: st.isDirectory(), link: st.isSymbolicLink() };
}
const allowed = (p, home, opts) => check(p, home, opts).ok;

module.exports = { ROOTS, check, allowed, rootOf, NEVER_ABS };
