// The user's playlists, kept on the TV and in the cloud. An address can hold a
// password, so it must never appear in a message or a log.
(function () {
  'use strict';

  var STORE_KEY = 'playlists';
  var FIRST = [{ id: 'quranicaudio', name: 'Quranic Audio', url: 'https://quran.aymane.xyz/quranicaudio.m3u8' }];

  var list = read(); // { id, name, url, starredGroups: names, in the order they were starred }
  var onChange = function () {};

  function read() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY));
      if (Array.isArray(saved)) { return saved; }
    } catch (err) { /* damaged: start again */ }
    return FIRST.slice();
  }

  function store() { localStorage.setItem(STORE_KEY, JSON.stringify(list)); }

  function save() {
    store();
    onChange();
  }

  function get(id) { return list.filter(function (p) { return p.id === id; })[0]; }

  // Playlists saved before there were stars have none.
  function starsOf(id) { return (get(id) || {}).starredGroups || []; }

  // What the channels of a playlist are saved as.
  function keyOf(playlist) { return 'playlist:' + playlist.id; }

  // Returns the address in full, or '' if it is not one.
  function toAddress(text) {
    text = text.trim();
    if (!text) { return ''; }
    try {
      var url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : 'http://' + text);
      return /^https?:$/.test(url.protocol) && /[.:]|^localhost$/.test(url.host) ? url.href : '';
    } catch (err) {
      return '';
    }
  }

  window.Saved = {
    all: function () { return list; },
    keyOf: keyOf,
    toAddress: toAddress,
    hostOf: function (playlist) { return new URL(playlist.url).host; },
    onChange: function (listener) { onChange = listener; }, // told when the user changes something
    starsOf: starsOf,
    toggleStar: function (id, name) {
      var playlist = get(id);
      if (!playlist) { return; } // deleted by another app meanwhile
      var stars = starsOf(id).slice();
      var at = stars.indexOf(name);
      if (at >= 0) { stars.splice(at, 1); } else { stars.push(name); }
      playlist.starredGroups = stars;
      save();
    },
    // With the cloud copy
    replace: function (newList) {
      list.forEach(function (old) {
        if (!newList.some(function (p) { return p.id === old.id; })) { window.Playlist.forget(keyOf(old)); }
      });
      list = newList;
      store();
    },
    add: function (name, url) {
      list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name: name, url: url });
      save();
    },
    change: function (playlist, name, url) {
      playlist.name = name;
      playlist.url = url;
      save();
    },
    remove: function (playlist) {
      list.splice(list.indexOf(playlist), 1);
      window.Playlist.forget(keyOf(playlist));
      save();
    }
  };
}());
