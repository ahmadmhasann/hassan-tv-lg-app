// Keeps something saved on the TV the same as its copy in the cloud, which other
// apps can use too. See cloud/README.md. The newest change wins.
//
// options: path, the document's address on the Worker; storeKey; noteEl, where
// the state is told; toDocument(state) makes the document; use(document, state)
// takes the cloud's; isBusy() says that the user is in the middle of something.
// Both functions can keep things of their own in state.
(function () {
  'use strict';

  var SEND_MS = 3000;    // after the last change
  var AGAIN_MS = 60000;  // after a failure
  var BUSY_MS = 5000;    // while the user is in the middle of something
  var TIMEOUT_MS = 15000;

  var config = window.LIVE_CLOUD || {};

  function Sync(options) {
    // at: savedAt of the cloud copy that this TV has. changedAt: when something was
    // changed here that is not in the cloud, or 0.
    var state = read();
    var started = false;
    var timer = null;
    var working = false;

    function read() {
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem(options.storeKey)); } catch (err) { /* damaged: start again */ }
      return Object.assign({ at: 0, changedAt: 0 }, saved);
    }

    function save() { localStorage.setItem(options.storeKey, JSON.stringify(state)); }

    function later(ms) {
      clearTimeout(timer);
      timer = setTimeout(sync, ms);
    }

    function request(method, body, leaving) {
      var stopper = new AbortController();
      var timeout = setTimeout(function () { stopper.abort(); }, TIMEOUT_MS);
      return fetch(new URL(options.path, config.url).href, {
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

    function body() { return JSON.stringify(Object.assign({ format: 1 }, options.toDocument(state))); }

    function use(doc) {
      state.at = doc.savedAt;
      state.changedAt = 0;
      options.use(doc, state);
      save();
    }

    function send() {
      var sending = state.changedAt;
      return request('PUT', body()).then(function (answer) {
        state.at = answer.savedAt;
        if (state.changedAt === sending) { state.changedAt = 0; }
        save();
        if (state.changedAt) { later(SEND_MS); }
      });
    }

    function sync() {
      if (!started || working) { return; } // a change made meanwhile is seen when the work ends
      clearTimeout(timer);
      working = true;
      var wait = 0;
      request('GET').then(function (doc) {
        if (doc && doc.savedAt > state.at && doc.savedAt > state.changedAt) {
          if (options.isBusy()) { wait = BUSY_MS; } else { use(doc); }
          return null;
        }
        return state.changedAt || (!doc && !state.at) ? send() : null;
      }).then(function () {
        options.noteEl.textContent = 'Saved in the cloud too.';
      }, function () {
        options.noteEl.textContent = 'The cloud cannot be reached. Changes are kept on this TV and sent later.';
        wait = AGAIN_MS;
      }).then(function () {
        working = false;
        if (wait) { later(wait); }
      });
    }

    if (!config.url || !config.key) { return { start: function () {}, changed: function () {} }; }

    document.addEventListener('visibilitychange', function () { if (!document.hidden) { sync(); } });
    // Leaving right after a change: there is no time to wait for the answer. The
    // change stays marked, so the next opening checks that it arrived.
    window.addEventListener('pagehide', function () {
      if (started && state.changedAt) { request('PUT', body(), true).catch(function () {}); }
    });

    return {
      start: function () {
        started = true;
        sync();
      },
      // The user changed something here.
      changed: function () {
        state.changedAt = Date.now();
        save();
        options.noteEl.textContent = 'Sending the change to the cloud…';
        later(SEND_MS);
      }
    };
  }

  window.Sync = Sync;
}());
