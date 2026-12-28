// Downloads the playlist and turns it into a list of channels.
// The address is private, so it must never appear in a message or a log.
(function () {
  'use strict';

  var TIMEOUT_MS = 180000; // some playlists are tens of megabytes
  var FRESH_MS = 24 * 60 * 60000; // after this, download the list again

  function attribute(line, name) {
    var m = new RegExp(name + '="([^"]*)"', 'i').exec(line);
    return m ? m[1].trim() : '';
  }

  // #EXTINF:-1 tvg-logo="http://…" group-title="News",Channel name
  function parse(text, base) {
    var channels = [];
    var info = null;
    var group = '';
    text.split('\n').forEach(function (line) {
      line = line.trim();
      if (/^#EXTINF:/i.test(line)) {
        var plain = line.replace(/[\w-]+="[^"]*"/g, ''); // names in quotes may hold commas
        info = {
          name: plain.slice(plain.indexOf(',') + 1).trim() || attribute(line, 'tvg-name') || 'Unnamed',
          group: attribute(line, 'group-title'),
          logo: attribute(line, 'tvg-logo')
        };
      } else if (/^#EXTGRP:/i.test(line)) {
        group = line.slice(8).trim();
      } else if (line && line[0] !== '#' && info) {
        try {
          info.url = new URL(line, base).href;
          info.group = info.group || group || 'Other';
          channels.push(info);
        } catch (err) { /* not an address: skip this channel */ }
        info = null;
        group = '';
      }
    });
    return channels;
  }

  // Resolves to the text at the address, or rejects with an error whose message can be shown.
  function download(url) {
    var abort = new AbortController();
    var timer = setTimeout(function () { abort.abort(); }, TIMEOUT_MS);
    return fetch(url, { signal: abort.signal }).then(function (res) {
      if (!res.ok) { throw new Error('the server answered with error ' + res.status); }
      return res.text();
    }).then(function (text) {
      clearTimeout(timer);
      return text;
    }, function (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') { throw new Error('the server is too slow'); }
      throw err.name === 'TypeError' ? new Error('no answer from the server') : err;
    });
  }

  function loadM3u(url) {
    return download(url).then(function (text) {
      // Not a list of channels, but a single stream in parts
      if (/^#EXT-X-(TARGETDURATION|STREAM-INF)/m.test(text)) {
        return [{ name: 'Stream', group: 'Other', logo: '', url: url }];
      }
      return parse(text, url);
    });
  }

  // Addresses like http://server/get.php?username=…&password=… belong to an
  // "Xtream" server. Some of these refuse the playlist file (error 884), but
  // give the same channels through the API that IPTV apps use.
  function isXtream(url) {
    var address = new URL(url);
    return /\/get\.php$/.test(address.pathname) &&
      address.searchParams.has('username') && address.searchParams.has('password');
  }

  function loadXtream(url) {
    var user = new URL(url).searchParams.get('username');
    var password = new URL(url).searchParams.get('password');
    function call(action) {
      var api = new URL('player_api.php', url);
      api.searchParams.set('username', user);
      api.searchParams.set('password', password);
      api.searchParams.set('action', action);
      return download(api.href).then(function (text) {
        var reply;
        try { reply = JSON.parse(text); } catch (err) { /* handled below */ }
        if (!Array.isArray(reply)) { throw new Error('the server did not send a channel list'); }
        return reply;
      });
    }
    return Promise.all([call('get_live_categories'), call('get_live_streams')]).then(function (replies) {
      var order = new Map(); // category id -> { name, position }
      replies[0].forEach(function (category, i) {
        order.set(String(category.category_id), { name: category.category_name, position: i });
      });
      var other = { name: 'Other', position: Infinity };
      var folder = 'live/' + encodeURIComponent(user) + '/' + encodeURIComponent(password) + '/';
      return replies[1].map(function (stream) {
        var category = order.get(String(stream.category_id)) || other;
        return {
          name: String(stream.name || 'Unnamed').trim(),
          group: category.name,
          position: category.position,
          logo: stream.stream_icon || '',
          url: new URL(folder + stream.stream_id + '.m3u8', url).href
        };
      }).sort(function (a, b) { return a.position === b.position ? 0 : a.position - b.position; });
    });
  }

  // The last list is kept on the TV, because downloading a big one is slow.
  // Without storage these still work, and the list is downloaded every time.
  function withStore(mode, use) {
    return new Promise(function (resolve, reject) {
      var opening = indexedDB.open('live', 1);
      opening.onupgradeneeded = function () { opening.result.createObjectStore('lists'); };
      opening.onerror = function () { reject(opening.error); };
      opening.onsuccess = function () {
        var db = opening.result;
        var action = db.transaction('lists', mode);
        var request = use(action.objectStore('lists'));
        action.oncomplete = function () { db.close(); resolve(request.result); };
        action.onabort = function () { db.close(); reject(action.error); };
      };
    });
  }

  function readSaved(url, key) {
    return withStore('readonly', function (store) { return store.get(key); }).then(function (saved) {
      return saved && saved.url === url ? saved : null; // the address may have changed
    }).catch(function () { return null; });
  }

  function save(url, key, channels) {
    return withStore('readwrite', function (store) {
      return store.put({ url: url, time: Date.now(), channels: channels }, key);
    }).catch(function (err) { console.warn('playlist not saved: ' + err.name); });
  }

  // Resolves to the channels: { name, group, logo, url }. An old saved list is
  // shown at once, and its replacement is used the next time. The key is what the
  // list is saved as; Live TV's own playlist has none.
  function load(url, key) {
    key = key || 'last';
    return readSaved(url, key).then(function (saved) {
      if (!saved) { return refresh(url, key); }
      if (Date.now() - saved.time > FRESH_MS) { refresh(url, key).catch(function () {}); }
      return saved.channels;
    });
  }

  function refresh(url, key) {
    var channels = isXtream(url)
      ? loadXtream(url).catch(function () { return loadM3u(url); })
      : loadM3u(url);
    return channels.then(function (list) {
      if (!list.length) { throw new Error('it has no channels'); }
      save(url, key, list);
      return list;
    });
  }

  // Removes a saved list.
  function forget(key) {
    return withStore('readwrite', function (store) { return store.delete(key); }).catch(function () {});
  }

  window.Playlist = { load: load, parse: parse, forget: forget };
}());
