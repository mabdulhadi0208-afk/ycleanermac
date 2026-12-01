// yCleaner's What's new: the film (ui/whatsnew.html) plays ONCE after yCleaner updates to a new version, and again from
// Settings, About. Standing rule (CLAUDE.md): every update rewrites WHATS_NEW with ONLY that version's changes and makes
// the film, the intro and the update card better than the last version. The update card's "What is new" list reads it too.
const WHATS_NEW = {
  version: '1.1.1',
  items: [
    { icon: 'shield', text: 'yCleaner is now signed and notarized by its developer, so macOS opens it without warnings and the permissions you give it stay granted across updates' },
    { icon: 'lock', text: 'Grant Full Disk Access (and Automation, if macOS asks) once more after this update, and from now on they stick' },
    { icon: 'check', text: 'The update card wears a seal when your copy is signed and notarized, read from the app\'s own signature' },
    { icon: 'film', text: 'The intro stamps that seal down on a spring, between the sweep and the tour' },
  ],
};
function wantsWhatsNew(version, seen) {
  const v = String(version || ''), f = String(WHATS_NEW.version || ''), norm = x => x.replace(/(\.0)+$/, '');
  if (!v || !f || seen === v) return false;
  return norm(v) === norm(f) || v.startsWith(f + '.');
}
const data = (version) => ({ version, forVersion: WHATS_NEW.version, items: WHATS_NEW.items.map(i => ({ ...i })) });
module.exports = { WHATS_NEW, wantsWhatsNew, data };
