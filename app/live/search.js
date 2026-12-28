// Finds channels by name.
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

  var index = null; // { channel, name, joined } for each channel, made once

  // Every word must be in the name, in any order. "mbc1" also finds "MBC 1".
  // Names with a word that starts with the text come first.
  function search(channels, text) {
    var query = simplify(text);
    if (!query) { return []; }
    index = index || channels.map(function (channel) {
      var name = simplify(channel.name);
      return { channel: channel, name: ' ' + name, joined: name.replace(/ /g, '') };
    });
    var words = query.split(' ');
    var joined = query.replace(/ /g, '');
    var first = [];
    var rest = [];
    index.forEach(function (item) {
      if (item.name.indexOf(' ' + query) >= 0) {
        first.push(item.channel);
      } else if (item.joined.indexOf(joined) >= 0 ||
          words.every(function (word) { return item.name.indexOf(word) >= 0; })) {
        rest.push(item.channel);
      }
    });
    return first.concat(rest);
  }

  window.Search = { find: search };
}());
