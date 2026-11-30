// Login Items and Background: the launch agents in ~/Library/LaunchAgents (and, read only, the ones in /Library for every
// user), with an on/off switch. Off moves the plist into yCleaner's backup folder (and unloads it on a Mac); On moves it
// back (and loads it). Nothing is ever deleted, so every switch can be undone, even after yCleaner itself is gone: the
// backup folder is plain files in Application Support. The apps that open at login come from System Events, on request.
const fs = require('fs'), path = require('path');

// a small plist reader: XML plists are read here; binary ones are read through plutil on a Mac (readPlist below)
function parseXmlPlist(text) {
  const out = {}; const s = String(text || '');
  const str = (k) => { const m = new RegExp(`<key>${k}</key>\\s*<string>([^<]*)</string>`).exec(s); return m ? unxml(m[1]) : null; };
  const boolOf = (k) => { const m = new RegExp(`<key>${k}</key>\\s*<(true|false)\\s*/>`).exec(s); return m ? m[1] === 'true' : null; };
  out.Label = str('Label'); out.Program = str('Program');
  const pa = new RegExp('<key>ProgramArguments</key>\\s*<array>([\\s\\S]*?)</array>').exec(s);
  out.ProgramArguments = pa ? [...pa[1].matchAll(/<string>([^<]*)<\/string>/g)].map(m => unxml(m[1])) : null;
  out.RunAtLoad = boolOf('RunAtLoad'); out.KeepAlive = boolOf('KeepAlive'); out.Disabled = boolOf('Disabled');
  return out;
}
const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// a friendly name: the app the program lives in, else the label's last parts
function nameFor(info, file) {
  const prog = info.Program || (info.ProgramArguments && info.ProgramArguments[0]) || '';
  const app = /\/([^/]+)\.app\//.exec(prog); if (app) return app[1];
  const label = info.Label || path.basename(file, '.plist');
  const parts = label.split('.').filter(p => !/^(com|org|net|io|app|co|de|uk|me)$/.test(p));
  const n = (parts.slice(-2).join(' ') || label).replace(/[-_]/g, ' ');
  return n.charAt(0).toUpperCase() + n.slice(1);
}

function LoginAgents({ home, backupDir, readPlist, launchctl, log }) {
  const dir = path.join(home, 'Library', 'LaunchAgents');
  const sysDir = '/Library/LaunchAgents';
  const lg = log || (() => {});
  async function read(file) {
    let text = ''; try { text = fs.readFileSync(file, 'utf8'); } catch { return {}; }
    if (text.startsWith('<?xml') || text.includes('<plist')) return parseXmlPlist(text);
    return readPlist ? (await readPlist(file)) || {} : {};
  }
  async function entries(d, state, extra) {
    let names = []; try { names = fs.readdirSync(d).filter(n => n.endsWith('.plist')); } catch { return []; }
    const out = [];
    for (const n of names) {
      const file = path.join(d, n); const info = await read(file);
      out.push({ id: (extra.system ? 'sys:' : '') + n, file: n, path: file, label: info.Label || n.replace(/\.plist$/, ''), name: nameFor(info, n), program: info.Program || (info.ProgramArguments || [])[0] || '',
        runAtLoad: !!info.RunAtLoad, keepAlive: !!info.KeepAlive, on: state === 'on' && info.Disabled !== true, ...extra });
    }
    return out;
  }
  async function list() {
    const on = await entries(dir, 'on', { mine: true });
    const off = await entries(backupDir, 'off', { mine: true, backedUp: true });
    const sys = fs.existsSync(sysDir) && sysDir !== dir ? await entries(sysDir, 'on', { system: true, mine: false }) : [];
    return [...on, ...off, ...sys].sort((a, b) => a.name.localeCompare(b.name));
  }
  const safeName = n => typeof n === 'string' && /^[^/\\\0]+\.plist$/.test(n) && n !== '..';
  async function disable(file) {
    if (!safeName(file)) throw new Error('not a launch agent');
    const from = path.join(dir, file), to = path.join(backupDir, file);
    if (!fs.existsSync(from)) throw new Error('not found');
    const st = fs.lstatSync(from); if (!st.isFile()) throw new Error('not a plain file');
    fs.mkdirSync(backupDir, { recursive: true });
    if (fs.existsSync(to)) fs.renameSync(to, to + '.' + Date.now() + '.old');
    if (launchctl) await launchctl('bootout', from).catch(() => {});
    fs.renameSync(from, to); lg('login: switched off', file);
    return true;
  }
  async function enable(file) {
    if (!safeName(file)) throw new Error('not a launch agent');
    const from = path.join(backupDir, file), to = path.join(dir, file);
    if (!fs.existsSync(from)) throw new Error('not in the backup');
    if (fs.existsSync(to)) throw new Error('already on');
    fs.mkdirSync(dir, { recursive: true });
    fs.renameSync(from, to); lg('login: switched on', file);
    if (launchctl) await launchctl('bootstrap', to).catch(() => {});
    return true;
  }
  return { list, disable, enable, dir, backupDir };
}

module.exports = { LoginAgents, parseXmlPlist, nameFor };
