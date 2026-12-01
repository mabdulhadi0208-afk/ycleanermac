// The one bridge between yCleaner's pages and the main process (window.ycl).
const { contextBridge, ipcRenderer } = require('electron');
const CH = ['settings:update', 'go', 'updater:state', 'junk:progress', 'clean:progress', 'lens:progress', 'dupes:progress'];
const inv = (c, ...a) => ipcRenderer.invoke(c, ...a), snd = (c, ...a) => ipcRenderer.send(c, ...a);
contextBridge.exposeInMainWorld('ycl', {
  on: (ch, cb) => { if (CH.includes(ch)) ipcRenderer.on(ch, (_e, p) => cb(p)); },
  getSettings: () => inv('settings:get'), setSettings: (p) => inv('settings:set', p), info: () => inv('app:info'),
  openFDA: () => snd('fda:open'), reveal: (p) => snd('reveal', p), openExternal: (u) => snd('open:external', u), cancel: (s) => inv('job:cancel', s),
  junkScan: () => inv('junk:scan'), junkClean: (req) => inv('junk:clean', req), emptyTrash: (confirmed) => inv('trash:empty', confirmed === true),
  lensScan: (root) => inv('lens:scan', root), trashItems: (paths) => inv('items:trash', paths), undo: (k) => inv('undo', k),
  dupesScan: () => inv('dupes:scan'),
  tidyState: () => inv('tidy:state'), tidySet: (id, on) => inv('tidy:set', id, !!on), tidyRestoreAll: () => inv('tidy:restoreAll'), tidyGuide: (id) => snd('tidy:guide', id),
  desktopTidy: () => inv('desktop:tidy'), desktopUndo: () => inv('desktop:undo'),
  loginList: () => inv('login:list'), loginSet: (file, on) => inv('login:set', file, !!on), loginApps: () => inv('login:apps'), loginSettings: () => snd('login:settings'),
  introData: () => inv('intro:data'), introDone: () => snd('intro:done'), playIntro: () => snd('intro:play'),
  whatsNew: () => inv('whatsnew:data'), whatsNewDone: () => snd('whatsnew:done'), playWhatsNew: () => snd('whatsnew:play'),
  liveUI: () => inv('liveui:state'), liveUIBuiltIn: (on) => inv('liveui:builtin', !!on),
  updater: (name, arg) => inv('updater:action', name, arg), updHeight: (h) => snd('update:height', h), lagStats: () => inv('lag:stats'),
  platform: process.platform,
});
