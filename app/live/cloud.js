// Keeps the categories and the starred groups the same as the cloud copy, which
// other apps can use too. See cloud/README.md. The newest change wins.
(function () {
  'use strict';

  var STORE_KEY = 'liveCloud';
  var SEND_MS = 3000;    // after the last change
  var AGAIN_MS = 60000;  // after a failure
  var BUSY_MS = 5000;    // while the user is in the middle of something
  var TIMEOUT_MS = 15000;

  var config = window.LIVE_CLOUD || {};
  var noteEl = document.getElementById('cloud-note');
  var state = read();
  var app = null;        // what live.js gives to start()
  var timer = null;
  var working = false;

  // at: savedAt of the cloud copy that this TV has. changedAt: when something was
  // changed here that is not in the cloud, or 0. channels: id -> { name, group }.
  function read() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (err) { /* damaged: start again */ }
    saved = saved || {};
    return { at: saved.at || 0, changedAt: saved.changedAt || 0, channels: saved.channels || {} };
  }

  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

  function later(ms) {
    clearTimeout(timer);
    timer = setTimeout(sync, ms);
  }

  function request(method, body, leaving) {
    var stopper = new AbortController();
    var timeout = setTimeout(function () { stopper.abort(); }, TIMEOUT_MS);
    return fetch(config.url, {
      method: method,
      headers: { Authorization: 'Bearer ' + config.key },
      body: body,
      cache: 'no-store',
      keepalive: !!leaving,
      signal: stopper.signal
    }).then(function (response) {
      if (response.status === 404 && method === 'GET') { return null; } // nothing saved yet
      if (!response.ok) { throw new Error('answer ' + response.status); }
      return response.json();
    }).finally(function () { clearTimeout(timeout); });
  }

  // The cloud copy also has the channels' names, so that they can be found again
  // if the provider changes the numbers.
  function toDocument() {
    var channels = {};
    var categories = window.Categories.all().map(function (category) {
      return {
        name: category.name,
        icon: category.icon,
        channels: category.ids.map(function (id) {
          var info = app.find(id) || state.channels[id] || {};
          channels[id] = { name: info.name, group: info.group };
          return { id: id, name: info.name, group: info.group };
        })
      };
    });
    state.channels = channels;
    return JSON.stringify({ format: 1, categories: categories, starredGroups: window.Stars.all() });
  }

  function use(doc) {
    var channels = {};
    window.Categories.replace(doc.categories.map(function (category) {
      return {
        name: category.name,
        icon: category.icon,
        ids: category.channels.map(function (channel) {
          channels[channel.id] = { name: channel.name, group: channel.group };
          return channel.id;
        })
      };
    }));
    window.Stars.replace(doc.starredGroups);
    state = { at: doc.savedAt, changedAt: 0, channels: channels };
    save();
    app.refresh();
  }

  function send() {
    var sending = state.changedAt;
    return request('PUT', toDocument()).then(function (answer) {
      state.at = answer.savedAt;
      if (state.changedAt === sending) { state.changedAt = 0; }
      save();
      if (state.changedAt) { later(SEND_MS); }
    });
  }

  function sync() {
    if (!app || working) { return; } // later() is called again when the work ends
    clearTimeout(timer);
    working = true;
    var wait = 0;
    request('GET').then(function (doc) {
      if (doc && doc.savedAt > state.at && doc.savedAt > state.changedAt) {
        if (app.isBusy()) { wait = BUSY_MS; return null; }
        use(doc);
        return null;
      }
      return state.changedAt || (!doc && !state.at) ? send() : null;
    }).then(function () {
      noteEl.textContent = 'Saved in the cloud too.';
    }, function () {
      noteEl.textContent = 'The cloud cannot be reached. Changes are kept on this TV and sent later.';
      wait = AGAIN_MS;
    }).then(function () {
      working = false;
      if (wait) { later(wait); }
    });
  }

  function changed() {
    state.changedAt = Date.now();
    save();
    noteEl.textContent = 'Sending the change to the cloud…';
    later(SEND_MS);
  }

  if (!config.url || !config.key) {
    window.Cloud = { start: function () {} };
    return;
  }

  window.Categories.onChange(changed);
  window.Stars.onChange(changed);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { sync(); } });
  // Leaving right after a change: there is no time to wait for the answer. The
  // change stays marked, so the next opening checks that it arrived.
  window.addEventListener('pagehide', function () {
    if (app && state.changedAt) { request('PUT', toDocument(), true).catch(function () {}); }
  });

  // Called when the channels are known, with { find(id), isBusy(), refresh() }.
  window.Cloud = {
    start: function (theApp) {
      app = theApp;
      sync();
    }
  };
}());
