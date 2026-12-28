// Finds channels, or groups of channels, by name.
(function () {
  'use strict';

  // The same text however it is written: capitals, accents, small letters such
  // as ᴴᴰ, and the Arabic letters that are often swapped.
  function simplify(text) {
    return text.normalize('NFKD').toLowerCase()
      .replace(/[\p{M}\u0640]/gu, '') // accents, tashkeel and tatweel
      .replace(/ٱ/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/[^\p{L}\p{N}+]+/gu, ' ').trim();
  }

  var indexes = new WeakMap(); // a list -> { item, name, joined } for each item, made once

  // Every word must be in the name, in any order. "mbc1" also finds "MBC 1".
  // Names with a word that starts with the text come first.
  function search(items, text) {
    var query = simplify(text);
    if (!query) { return []; }
    if (!indexes.has(items)) {
      indexes.set(items, items.map(function (item) {
        var name = simplify(item.name);
        return { item: item, name: ' ' + name, joined: name.replace(/ /g, '') };
      }));
    }
    var words = query.split(' ');
    var joined = query.replace(/ /g, '');
    var first = [];
    var rest = [];
    indexes.get(items).forEach(function (entry) {
      if (entry.name.indexOf(' ' + query) >= 0) {
        first.push(entry.item);
      } else if (entry.joined.indexOf(joined) >= 0 ||
          words.every(function (word) { return entry.name.indexOf(word) >= 0; })) {
        rest.push(entry.item);
      }
    });
    return first.concat(rest);
  }

  window.Search = { find: search };
}());
