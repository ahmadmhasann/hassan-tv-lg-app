// Keeps the user's JSON documents for the TV app and other apps: the Live TV
// categories, and the playlists. README.md describes the requests and documents.

const MAX_BYTES = 1024 * 1024;
const HEADERS = {
  'Access-Control-Allow-Origin': '*', // the key protects it, and the TV app has no origin
  'Access-Control-Allow-Methods': 'GET, PUT',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store'
};

function isText(value) { return typeof value === 'string' && value !== ''; }
function isTextOrNone(value) { return value === undefined || typeof value === 'string'; }
function hasRepeats(values) { return new Set(values).size < values.length; }

// path -> how to save the document, the fields it has, and a check that returns
// what is wrong with it, or ''. A mistake in one app must not reach the others.
const DOCUMENTS = {
  '/': {
    key: 'live',
    fields: ['categories', 'starredGroups'],
    problem(doc) {
      if (!Array.isArray(doc.categories)) { return 'categories must be a list'; }
      for (const category of doc.categories) {
        if (!category || !isText(category.name) || !isTextOrNone(category.icon)) { return 'every category needs a name'; }
        const ok = Array.isArray(category.channels) && category.channels.every((channel) =>
          channel && isText(channel.id) && isTextOrNone(channel.name) && isTextOrNone(channel.group));
        if (!ok) { return 'every category needs a list of channels, and every channel an id (text)'; }
      }
      if (hasRepeats(doc.categories.map((c) => c.name.toLowerCase()))) { return 'two categories have the same name'; }
      if (!Array.isArray(doc.starredGroups) || !doc.starredGroups.every(isText)) { return 'starredGroups must be a list of names'; }
      return '';
    }
  },
  '/playlists': {
    key: 'playlists',
    fields: ['playlists'],
    problem(doc) {
      const ok = Array.isArray(doc.playlists) && doc.playlists.every((playlist) =>
        playlist && isText(playlist.id) && isText(playlist.name) && isText(playlist.url) && /^https?:\/\/./i.test(playlist.url));
      if (!ok) { return 'playlists must be a list, and every playlist needs an id, a name and an http address'; }
      const stars = doc.playlists.every(({ starredGroups: names }) => names === undefined || (Array.isArray(names) && names.every(isText)));
      if (!stars) { return 'starredGroups must be a list of names'; }
      return hasRepeats(doc.playlists.map((p) => p.id)) ? 'two playlists have the same id' : '';
    }
  }
};

function reply(status, body) { return Response.json(body, { status, headers: HEADERS }); }

async function isAllowed(request, env) {
  if (!env.SYNC_KEY) { return false; } // not set up yet
  const hash = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const given = await hash(request.headers.get('Authorization') || '');
  return crypto.subtle.timingSafeEqual(given, await hash('Bearer ' + env.SYNC_KEY));
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') { return new Response(null, { status: 204, headers: HEADERS }); }
    if (!await isAllowed(request, env)) { return reply(401, { error: 'wrong key' }); }
    const path = new URL(request.url).pathname;
    if (!Object.hasOwn(DOCUMENTS, path)) { return reply(404, { error: 'no such address' }); }
    const { key, fields, problem } = DOCUMENTS[path];

    if (request.method === 'GET') {
      const saved = await env.SAVED.get(key, 'json');
      return saved ? reply(200, saved) : reply(404, { error: 'nothing saved yet' });
    }

    if (request.method === 'PUT') {
      const text = await request.text();
      if (text.length > MAX_BYTES) { return reply(413, { error: 'too large' }); }
      let doc;
      try { doc = JSON.parse(text); } catch { return reply(400, { error: 'not JSON' }); }
      const wrong = !doc || doc.format !== 1 ? 'format must be 1' : problem(doc);
      if (wrong) { return reply(400, { error: wrong }); }
      const saved = { format: 1, savedAt: Date.now() };
      for (const field of fields) { saved[field] = doc[field]; }
      await env.SAVED.put(key, JSON.stringify(saved));
      return reply(200, { savedAt: saved.savedAt });
    }

    return reply(405, { error: 'use GET or PUT' });
  }
};
