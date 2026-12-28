// The playlist's groups that the user has starred, kept on the TV by name.
(function () {
  'use strict';

  var STORE_KEY = 'liveStarred';
  var names = read(); // in the order they were starred

  function read() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY));
      if (Array.isArray(saved)) { return saved; }
    } catch (err) { /* damaged: start again */ }
    return [];
  }

  window.Stars = {
    all: function () { return names; },
    has: function (name) { return names.indexOf(name) >= 0; },
    toggle: function (name) {
      var at = names.indexOf(name);
      if (at >= 0) { names.splice(at, 1); } else { names.push(name); }
      localStorage.setItem(STORE_KEY, JSON.stringify(names));
    }
  };
}());
