// Boots the real app (main.js) in this Electron process on a fresh fake home (test/fakehome.js), like a fresh install.
// Returns { app, main, fake }. Set process.env before requiring for extra switches.
const Fake = require('./fakehome.js');
const fake = Fake.make();
Object.assign(process.env, Fake.env(fake, { YCL_FAKE_DISK: '494000000000,361000000000', YCL_FAKE_FDA: process.env.YCL_FAKE_FDA || '1' }));
const { app } = require('electron');
const main = require('../main.js')._test;
module.exports = { app, main, fake };
