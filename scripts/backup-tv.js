'use strict';

// Copies what the app has saved on the TV (the categories, the starred groups,
// the playlists, the settings) to this computer, or puts it back.
//
//   npm run backup-tv               saves a copy in backups/
//   npm run restore-tv              puts the newest copy back
//   npm run restore-tv -- FILE      puts this copy back
//
// The addresses of the playlists are part of it, but not Live TV's own.

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TOOLS = path.join(ROOT, 'node_modules', '@webos-tools', 'cli', 'bin');
const FOLDER = path.join(ROOT, 'backups');
const DEVICE = 'tv'; // the name setup-tv.js uses
const APP = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'appinfo.json'), 'utf8')).id;
const WAIT_MS = 20000;

function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function ares(tool, args) {
  const result = spawnSync(process.execPath, [path.join(TOOLS, 'ares-' + tool + '.js'), '--device', DEVICE].concat(args), {
    cwd: ROOT, encoding: 'utf8', timeout: WAIT_MS
  });
  return { ok: result.status === 0, output: (result.stdout || '') + (result.stderr || '') };
}

// Opens the app if needed, and calls use(run), where run(code) runs code in it.
async function withApp(use) {
  const running = ares('launch', ['--running']);
  if (!running.ok) { throw new Error('No connection to the TV. Is it on, with Developer Mode on? If so, run: npm run setup-tv'); }
  if (!running.output.split(/\s+/).includes(APP)) {
    if (!ares('launch', [APP]).ok) { throw new Error('The app is not on the TV. Run: npm run setup-tv'); }
    await wait(3000);
  }
  const inspector = spawn(process.execPath, [path.join(TOOLS, 'ares-inspect.js'), '--device', DEVICE, '--app', APP], { cwd: ROOT });
  let socket = null;
  try {
    let output = '';
    inspector.stdout.on('data', (data) => { output += data; });
    let address = null;
    for (const start = Date.now(); !address && Date.now() - start < WAIT_MS; await wait(200)) {
      address = /http:\/\/(?:localhost|127\.0\.0\.1):\d+/.exec(output);
    }
    if (!address) { throw new Error('The TV did not let this computer look into the app. Try again.'); }
    const pages = await (await fetch(address[0] + '/json')).json();
    const page = pages.find((p) => p.url.includes(APP));
    if (!page) { throw new Error('The app is not open on the TV. Try again.'); }
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = () => reject(new Error('The connection to the app failed. Try again.'));
    });
    let id = 0;
    return await use((code) => new Promise((resolve, reject) => {
      id += 1;
      const mine = id;
      const timer = setTimeout(() => reject(new Error('The app did not answer. Try again.')), WAIT_MS);
      socket.addEventListener('message', (event) => {
        const reply = JSON.parse(event.data);
        if (reply.id !== mine) { return; }
        clearTimeout(timer);
        if (!reply.result || reply.result.exceptionDetails) { reject(new Error('The app reported an error.')); return; }
        resolve(reply.result.result.value);
      });
      socket.send(JSON.stringify({ id: mine, method: 'Runtime.evaluate', params: { expression: code } }));
    }));
  } finally {
    if (socket) { socket.close(); }
    inspector.kill();
  }
}

// Without what sync.js remembers about the cloud copies: it is only right for now.
async function read(run) {
  const data = JSON.parse(await run('JSON.stringify(Object.assign({}, localStorage))'));
  delete data.liveCloud;
  delete data.playlistsCloud;
  return data;
}

function describe(data) {
  const categories = JSON.parse(data.liveCategories || '[]');
  const stars = JSON.parse(data.liveStarred || '[]');
  const playlists = data.playlists ? '; playlists: ' + JSON.parse(data.playlists).length : ''; // older backups have none
  return categories.map((c) => c.name + ' ' + c.ids.length).join(', ') + '; starred groups: ' + stars.length + playlists;
}

function save(data, prefix) {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  const name = prefix + local.toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '') + '.json';
  fs.mkdirSync(FOLDER, { recursive: true });
  const file = path.join(FOLDER, name);
  fs.writeFileSync(file, JSON.stringify({ app: APP, saved: now.toISOString(), data: data }, null, 2) + '\n', { flag: 'wx' });
  return path.relative(ROOT, file);
}

function newest() {
  const files = fs.existsSync(FOLDER) ? fs.readdirSync(FOLDER).filter((f) => /^tv-.*\.json$/.test(f)).sort() : [];
  if (!files.length) { throw new Error('There is no backup yet. Run: npm run backup-tv'); }
  return path.join(FOLDER, files[files.length - 1]);
}

function open(file) {
  let backup;
  try {
    backup = JSON.parse(fs.readFileSync(file, 'utf8'));
    describe(backup.data);
  } catch (err) {
    throw new Error('This backup cannot be read: ' + file);
  }
  delete backup.data.liveCloud;
  delete backup.data.playlistsCloud;
  const strings = Object.values(backup.data).every((value) => typeof value === 'string');
  if (backup.app !== APP || !backup.data.liveCategories || !strings) { throw new Error('This is not a backup of the app: ' + file); }
  return backup;
}

async function backup() {
  const data = await withApp(read);
  // Otherwise an empty TV would become the newest backup.
  if (!data.liveCategories) { throw new Error('Nothing to back up: no category has been changed on the TV.'); }
  console.log('Saved ' + save(data, 'tv-') + '\n' + describe(data));
}

async function restore(file) {
  const chosen = open(file); // before touching the TV
  await withApp(async (run) => {
    const before = await read(run);
    if (before.liveCategories) { console.log('What was on the TV is in ' + save(before, 'before-restore-')); }
    // Counts as a change made now, so that it also replaces the cloud copies. Then
    // opens the home screen, so that no page still has the old data.
    await run('(function (data) {' +
      'Object.keys(data).forEach(function (key) { localStorage.setItem(key, data[key]); });' +
      'localStorage.setItem("liveCloud", JSON.stringify({ changedAt: Date.now() }));' +
      'if (data.playlists) { localStorage.setItem("playlistsCloud", JSON.stringify({ changedAt: Date.now() })); }' +
      'location.replace(location.pathname.replace(/(live|playlists|quran)\\/index\\.html$/, "index.html"));' +
      '}(' + JSON.stringify(chosen.data) + '))');
    await wait(1500);
    const now = await read(run);
    if (Object.keys(chosen.data).some((key) => now[key] !== chosen.data[key])) { throw new Error('The TV did not keep everything. Try again.'); }
  });
  console.log('Restored ' + path.relative(ROOT, file) + ' from ' + new Date(chosen.saved).toLocaleString() + '\n' + describe(chosen.data));
}

async function main() {
  if (Number(process.versions.node.split('.')[0]) < 22) { throw new Error('This needs Node.js 22 or newer. This is ' + process.version + '.'); }
  if (!fs.existsSync(TOOLS)) { throw new Error('LG\'s tools are missing. Run: npm install'); }
  if (process.argv[2] === 'restore') {
    await restore(process.argv[3] ? path.resolve(process.argv[3]) : newest());
  } else {
    await backup();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
