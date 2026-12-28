'use strict';

// Puts cloud/worker.js online in the user's Cloudflare account, and gives its
// address and key to the TV app in app/live/cloud.local.js.
//
//   npm run setup-cloud
//
// It can be run again at any time: the key and the saved categories stay.

const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const FOLDER = path.join(__dirname, '..', 'cloud');
const FILE = path.join(__dirname, '..', 'app', 'live', 'cloud.local.js');
const ONLINE_MS = 120000; // a new address can take a minute or two to work

function fail(message) {
  console.error('\n' + message);
  process.exit(1);
}

function step(text) { console.log('\n== ' + text); }

function wrangler(args, options) {
  return spawnSync('npx', ['--yes', 'wrangler@4'].concat(args), Object.assign({ cwd: FOLDER, encoding: 'utf8', stdio: 'inherit' }, options));
}

function currentKey() {
  const found = fs.existsSync(FILE) && /^\s*key: '([0-9a-f]{64})'/m.exec(fs.readFileSync(FILE, 'utf8'));
  return found ? found[1] : crypto.randomBytes(32).toString('hex');
}

// Returns the Worker's address.
function deploy() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-cloud-'));
  const report = path.join(folder, 'report.ndjson');
  try {
    const result = wrangler(['deploy'], { env: Object.assign({}, process.env, { WRANGLER_OUTPUT_FILE_PATH: report }) });
    if (result.status !== 0) { fail('This step failed. See the message above.'); }
    const deployed = fs.readFileSync(report, 'utf8').trim().split('\n').map((line) => JSON.parse(line)).find((entry) => entry.type === 'deploy');
    const address = deployed && (deployed.targets || []).find((target) => /^https:\/\/.*\.workers\.dev/.test(target));
    if (!address) { fail('Cloudflare did not give the Worker an address.'); }
    return address;
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

async function status(address, key) {
  try {
    return (await fetch(address, { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(10000) })).status;
  } catch (err) {
    return 0; // not online yet
  }
}

async function test(address, key) {
  for (const start = Date.now(); Date.now() - start < ONLINE_MS; await new Promise((resolve) => setTimeout(resolve, 3000))) {
    // 404: it works, and nothing has been saved yet.
    if ([200, 404].includes(await status(address, key)) && await status(address, 'wrong') === 401) { return true; }
  }
  return false;
}

async function main() {
  const version = process.versions.node.split('.').map(Number);
  if (version[0] < 22 || (version[0] === 22 && version[1] < 19)) { fail('This needs Node.js 22.19 or newer. This is ' + process.version + '.'); }

  step('Cloudflare account');
  const who = wrangler(['whoami', '--json'], { stdio: 'pipe' });
  if (who.error || who.status !== 0 || !/"loggedIn":\s*true/.test(who.stdout)) {
    console.log('A login page opens in the browser. Log in, or make a free account, then allow access.');
    if (wrangler(['login']).status !== 0) { fail('The login failed. Run this again.'); }
  }

  step('Putting the Worker online');
  const address = deploy();

  step('Setting the key');
  const key = currentKey();
  if (wrangler(['secret', 'put', 'SYNC_KEY'], { input: key, stdio: ['pipe', 'inherit', 'inherit'] }).status !== 0) {
    fail('This step failed. See the message above.');
  }
  fs.writeFileSync(FILE, '// Private: anyone with this key can change the categories. Made by npm run setup-cloud.\n' +
    'window.LIVE_CLOUD = {\n  url: \'' + address + '\',\n  key: \'' + key + '\'\n};\n', { mode: 0o600 });

  step('Testing it');
  if (!await test(address, key)) { fail('It does not answer yet. Wait a few minutes, then run this again.'); }
  console.log('It works. Now put the app on the TV again: npm run setup-tv');
}

main().catch((err) => fail(err.message));
