// The cloud copy of the categories and the starred groups. sync.js keeps it up
// to date.
(function () {
  'use strict';

  var app = null; // what live.js gives to start()

  // The cloud copy also has the channels' names, so that they can be found again
  // if the provider changes the numbers. state.channels keeps the names of the
  // ones that are not in the playlist now: id -> { name, group }.
  function toDocument(state) {
    var known = state.channels || {};
    var channels = {};
    var categories = window.Categories.all().map(function (category) {
      return {
        name: category.name,
        icon: category.icon,
        channels: category.ids.map(function (id) {
          var info = app.find(id) || known[id] || {};
          channels[id] = { name: info.name, group: info.group };
          return { id: id, name: info.name, group: info.group };
        })
      };
    });
    state.channels = channels;
    return { categories: categories, starredGroups: window.Stars.all() };
  }

  function use(doc, state) {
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
    state.channels = channels;
    app.refresh();
  }

  var sync = new window.Sync({
    path: '/',
    storeKey: 'liveCloud',
    noteEl: document.getElementById('cloud-note'),
    toDocument: toDocument,
    use: use,
    isBusy: function () { return app.isBusy(); }
  });
  window.Categories.onChange(sync.changed);
  window.Stars.onChange(sync.changed);

  // Called when the channels are known, with { find(id), isBusy(), refresh() }.
  window.Cloud = {
    start: function (theApp) {
      app = theApp;
      sync.start();
    }
  };
}());
