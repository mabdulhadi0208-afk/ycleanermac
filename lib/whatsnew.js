// yCleaner's What's new: the film (ui/whatsnew.html) plays ONCE after yCleaner updates to a new version, and again from
// Settings, About. Standing rule (CLAUDE.md): every update rewrites WHATS_NEW with ONLY that version's changes and makes
// the film, the intro and the update card better than the last version. The update card's "What is new" list reads it too.
const WHATS_NEW = {
  version: '1.0.0',
  items: [
    { icon: 'spark', text: 'Smart Clean finds safe junk (caches, logs, Xcode leftovers, old installers and more) and moves only what you tick to the Trash' },
    { icon: 'lens', text: 'Space Lens shows the biggest files and folders in your home as a calm list or a map' },
    { icon: 'copy', text: 'Duplicates finds identical files, keeps the newest, and moves the rest to the Trash with Undo' },
    { icon: 'tidy', text: 'Tidy Mac: hide desktop icons, calm the Dock and Finder, and restore every change in one click' },
    { icon: 'power', text: 'Login Items: see what starts with your Mac and switch launch agents off, with a backup to restore' },
  ],
};
function wantsWhatsNew(version, seen) {
  const v = String(version || ''), f = String(WHATS_NEW.version || ''), norm = x => x.replace(/(\.0)+$/, '');
  if (!v || !f || seen === v) return false;
  return norm(v) === norm(f) || v.startsWith(f + '.');
}
const data = (version) => ({ version, forVersion: WHATS_NEW.version, items: WHATS_NEW.items.map(i => ({ ...i })) });
module.exports = { WHATS_NEW, wantsWhatsNew, data };
