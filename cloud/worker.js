// Keeps one JSON document, the user's categories and starred groups, for the TV
// app and other apps. README.md describes the requests and the document.

const KEY = 'live';
const MAX_BYTES = 1024 * 1024;
const HEADERS = {
  'Access-Control-Allow-Origin': '*', // the key protects it, and the TV app has no origin
  'Access-Control-Allow-Methods': 'GET, PUT',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store'
};

function reply(status, body) { return Response.json(body, { status, headers: HEADERS }); }

async function isAllowed(request, env) {
  if (!env.SYNC_KEY) { return false; } // not set up yet
  const hash = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const given = await hash(request.headers.get('Authorization') || '');
  return crypto.subtle.timingSafeEqual(given, await hash('Bearer ' + env.SYNC_KEY));
}

function isText(value) { return typeof value === 'string' && value !== ''; }
function isTextOrNone(value) { return value === undefined || typeof value === 'string'; }

// Returns what is wrong with a document, or ''. A mistake in one app must not
// reach the others.
function problem(doc) {
  if (!doc || doc.format !== 1) { return 'format must be 1'; }
  if (!Array.isArray(doc.categories)) { return 'categories must be a list'; }
  const names = new Set();
  for (const category of doc.categories) {
    if (!category || !isText(category.name) || !isTextOrNone(category.icon)) { return 'every category needs a name'; }
    if (names.has(category.name.toLowerCase())) { return 'two categories have the same name'; }
    names.add(category.name.toLowerCase());
    const ok = Array.isArray(category.channels) && category.channels.every((channel) =>
      channel && isText(channel.id) && isTextOrNone(channel.name) && isTextOrNone(channel.group));
    if (!ok) { return 'every category needs a list of channels, and every channel an id (text)'; }
  }
  if (!Array.isArray(doc.starredGroups) || !doc.starredGroups.every(isText)) { return 'starredGroups must be a list of names'; }
  return '';
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') { return new Response(null, { status: 204, headers: HEADERS }); }
    if (!await isAllowed(request, env)) { return reply(401, { error: 'wrong key' }); }
    if (new URL(request.url).pathname !== '/') { return reply(404, { error: 'no such address' }); }

    if (request.method === 'GET') {
      const saved = await env.SAVED.get(KEY, 'json');
      return saved ? reply(200, saved) : reply(404, { error: 'nothing saved yet' });
    }

    if (request.method === 'PUT') {
      const text = await request.text();
      if (text.length > MAX_BYTES) { return reply(413, { error: 'too large' }); }
      let doc;
      try { doc = JSON.parse(text); } catch { return reply(400, { error: 'not JSON' }); }
      const wrong = problem(doc);
      if (wrong) { return reply(400, { error: wrong }); }
      const savedAt = Date.now();
      await env.SAVED.put(KEY, JSON.stringify({
        format: 1, savedAt, categories: doc.categories, starredGroups: doc.starredGroups
      }));
      return reply(200, { savedAt });
    }

    return reply(405, { error: 'use GET or PUT' });
  }
};
