// The user's own categories of channels, kept on the TV.
(function () {
  'use strict';

  var STORE_KEY = 'liveCategories';
  var VERSION_KEY = 'liveCategoriesVersion';
  var VERSION = 4; // raise it when adding to FIRST, and give the new one that number
  var FIRST = [
    { name: 'Favorites', icon: 'heart' },
    { name: 'Entertainment', icon: 'film' },
    { name: 'News', icon: 'paper' },
    { name: 'Kids', icon: 'smile' },
    { name: 'Music', icon: 'note', since: 2 },
    { name: 'Quran', icon: 'book', since: 2 },
    { name: 'Global', icon: 'globe', since: 3 },
    { name: 'Sports', icon: 'ball', since: 4 }
  ];
  // Drawn as lines on a 24 x 24 square. Categories the user adds get the star.
  var ICONS = {
    heart: 'M12 20C5 15 3 12 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 12 19 15 12 20z',
    film: 'M3 5h18v14H3zM7.5 5v14M16.5 5v14M3 9.7h4.5M3 14.3h4.5M16.5 9.7H21M16.5 14.3H21',
    paper: 'M3 5h14v14H5a2 2 0 0 1-2-2zM17 9h4v8a2 2 0 0 1-4 0M6.5 9h7M6.5 12.5h7M6.5 16h4',
    smile: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 9.5v.5M15.5 9.5v.5M8 14c2 3 6 3 8 0',
    note: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    book: 'M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.5v14',
    globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18',
    ball: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8l3.8 2.8-1.4 4.4H9.6l-1.4-4.4zM12 8V3M15.8 10.8l4.8-1.6M14.4 15.2l3 4M9.6 15.2l-3 4M8.2 10.8L3.4 9.2',
    star: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z'
  };

  var list = read(); // { name, icon, ids }
  var onChange = function () {};

  function read() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY));
      if (Array.isArray(saved)) { return update(saved); }
    } catch (err) { /* damaged: start again */ }
    localStorage.setItem(VERSION_KEY, String(VERSION));
    return FIRST.map(create);
  }

  function create(first) { return { name: first.name, icon: first.icon, ids: [] }; }

  // Brings a list saved by an older version up to date, once: what the user
  // deletes afterwards stays deleted.
  function update(saved) {
    var version = Number(localStorage.getItem(VERSION_KEY)) || 1;
    if (version >= VERSION) { return saved; }
    FIRST.forEach(function (first) {
      var same = saved.filter(function (c) { return c.name.toLowerCase() === first.name.toLowerCase(); })[0];
      if (same) {
        same.icon = first.icon;
      } else if (first.since > version) {
        saved.push(create(first));
      }
    });
    localStorage.setItem(STORE_KEY, JSON.stringify(saved));
    localStorage.setItem(VERSION_KEY, String(VERSION));
    return saved;
  }

  function icon(category) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('class', 'category-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', ICONS[category.icon] || ICONS.star);
    svg.appendChild(path);
    return svg;
  }

  function store() { localStorage.setItem(STORE_KEY, JSON.stringify(list)); }

  function save() {
    store();
    onChange();
  }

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
    replace: function (newList) { list = newList; store(); }, // with the cloud copy
    onChange: function (listener) { onChange = listener; },   // told when the user changes something
    idOf: idOf,
    icon: icon,
    problem: problem,
    add: function (name) { list.push({ name: name, ids: [] }); save(); },
    rename: function (category, name) { category.name = name; save(); },
    remove: function (category) { list.splice(list.indexOf(category), 1); save(); },
    has: function (category, channel) { return category.ids.indexOf(idOf(channel)) >= 0; },
    // Saves a new order. Channels that are not in the playlist now keep their place.
    reorder: function (category, channels) {
      var ids = channels.map(idOf);
      var known = new Set(ids);
      category.ids = category.ids.map(function (id) { return known.has(id) ? ids.shift() : id; });
      save();
    },
    toggle: function (category, channel) {
      var at = category.ids.indexOf(idOf(channel));
      if (at >= 0) { category.ids.splice(at, 1); } else { category.ids.push(idOf(channel)); }
      save();
    }
  };
}());
