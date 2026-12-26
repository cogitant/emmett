const { contextBridge, ipcRenderer, webFrame } = require('electron');

// The only things the page may ask the system to do.
const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);
contextBridge.exposeInMainWorld('emmett', {
  machine: call('machine'),
  profiles: call('profiles'), activate: call('activate'), restore: call('restore'),
  platform: process.platform,
  settings: call('settings'), outline: call('outline'), set: call('set'),
  startup: call('startup'), startupSet: call('startup-set'), startupScreen: call('startup-screen'),
  modeSave: call('mode-save'), modeRemove: call('mode-remove'),
  ...ipcRenderer.sendSync('prefs'), pref: call('pref'), prefsReset: call('prefs-reset'), titlebar: call('titlebar'), zoom: (percent) => webFrame.setZoomFactor(percent / 100),
  load: call('load'), memory: call('memory'), appClose: call('app-close'),
  tidy: call('tidy'), tidyNow: call('tidy-now'), extension: call('extension'),
  actions: call('actions'), action: call('action'),
  live: call('live'), list: call('list'), listSave: call('list-save'), copy: call('copy'), report: call('report'),
  favourites: call('favourites'), favouriteAdd: call('favourite-add'), favouriteRemove: call('favourite-remove'), favouriteOpen: call('favourite-open'),
  bigfiles: call('bigfiles'), bigfileShow: call('bigfile-show'), bigfileTrash: call('bigfile-trash'),
  launchItems: call('launch-items'), launch: call('launch'), launchIcon: call('launch-icon'), launchClose: call('launch-close'), keysTaken: call('keys-taken'),
  onGo: (listener) => ipcRenderer.on('go', (_, view) => listener(view)), onChanged: (listener) => ipcRenderer.on('changed', () => listener()),
  shareSave: call('share-save'), shareOpen: call('share-open'), shareApply: call('share-apply'), shareCanUndo: call('share-can-undo'), shareUndo: call('share-undo'),
  market: call('market'), marketPublish: call('market-publish'),
  checkup: call('checkup'), checkupFix: call('checkup-fix'), checkupCanUndo: call('checkup-can-undo'), checkupUndo: call('checkup-undo'), checkupOpen: call('checkup-open'),
  restart: call('restart'), quit: call('quit'), business: call('business'), policy: call('policy'),
  feedbackWay: call('feedback-way'), feedbackSend: call('feedback-send'), dataSave: call('data-save'), dataDelete: call('data-delete'),
  onBreak: (listener) => ipcRenderer.on('break', (_, text) => listener(text)),
  notes: call('notes'), notesSave: call('notes-save'),
  alarm: call('alarm'), onAlarm: (listener) => ipcRenderer.on('alarm', () => listener()),
  signin: call('signin'), signinSet: call('signin-set'),
  wallpaper: call('wallpaper'), wallpaperChoose: call('wallpaper-choose'), wallpaperDraw: call('wallpaper-draw'), wallpaperUndo: call('wallpaper-undo'),
  scan: call('scan'), clean: call('clean'),
});
