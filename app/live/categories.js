// The user's own categories of channels, kept on the TV.
(function () {
  'use strict';

  var STORE_KEY = 'liveCategories';
  var FIRST = ['Favorites', 'Entertainment', 'News', 'Kids'];

  var list = read(); // { name, ids }

  function read() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY));
      if (Array.isArray(saved)) { return saved; }
    } catch (err) { /* damaged: start again */ }
    return FIRST.map(function (name) { return { name: name, ids: [] }; });
  }

  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(list)); }

  // Names a channel without its address, which can hold the user's password.
  function idOf(channel) {
    var m = /\/live\/[^/]+\/[^/]+\/(\d+)\.\w+$/.exec(channel.url);
    return m ? m[1] : channel.group + '|' + channel.name;
  }

  // Returns what is wrong with a name, or '' if it can be used.
  function problem(name, except) {
    if (!name) { return 'Type a name first.'; }
    var taken = list.some(function (c) { return c !== except && c.name.toLowerCase() === name.toLowerCase(); });
    return taken ? 'There is already a category with this name.' : '';
  }

  window.Categories = {
    all: function () { return list; },
    idOf: idOf,
    problem: problem,
    add: function (name) { list.push({ name: name, ids: [] }); save(); },
    rename: function (category, name) { category.name = name; save(); },
    remove: function (category) { list.splice(list.indexOf(category), 1); save(); },
    has: function (category, channel) { return category.ids.indexOf(idOf(channel)) >= 0; },
    toggle: function (category, channel) {
      var at = category.ids.indexOf(idOf(channel));
      if (at >= 0) { category.ids.splice(at, 1); } else { category.ids.push(idOf(channel)); }
      save();
    }
  };
}());
