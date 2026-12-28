// The Live TV screen: groups and channels, and the channel in full screen.
(function () {
  'use strict';

  var ROWS = 10;           // rows on the screen; a playlist can have thousands
  var BANNER_MS = 4000;
  var RETRY_MS = 10000;
  var LAST_KEY = 'liveLastChannel';
  var KEY = {
    OK: 13, ESC: 27, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40,
    CH_UP: 33, CH_DOWN: 34, RED: 403, STOP: 413, BACK: 461
  };
  var STATUS = {
    connecting: 'Connecting…',
    playing: '',
    failed: 'This channel is not available. Press Up or Down for another one, or Back for the list.'
  };

  var browser = document.getElementById('browser');
  var lists = document.getElementById('lists');
  var messageEl = document.getElementById('message');
  var homeBtn = document.getElementById('home');
  var banner = document.getElementById('banner');
  var bannerName = document.getElementById('banner-name');
  var bannerStatus = document.getElementById('banner-status');

  var groups = [];     // { name, channels }
  var playing = null;  // the channel chosen
  var queue = [];      // the group it was chosen from, for Up and Down
  var bannerTimer = null;
  var focus = 'channels'; // or 'groups' or 'home'

  function goHome() { location.replace('../index.html'); }

  // A list that only has elements for the rows on the screen.
  function List(id, fill, onClick) {
    var el = document.getElementById(id);
    var list = { el: el, items: [], index: 0, top: 0 };
    var rows = [];
    for (var i = 0; i < ROWS; i += 1) { rows.push(addRow(i)); }

    function addRow(i) {
      var row = document.createElement('li');
      row.addEventListener('click', function () {
        if (list.top + i < list.items.length) { list.select(list.top + i); onClick(); }
      });
      el.appendChild(row);
      return row;
    }
    list.render = function () {
      rows.forEach(function (row, i) {
        var item = list.items[list.top + i];
        row.className = !item ? 'empty' : (list.top + i === list.index ? 'selected' : '');
        if (row.item !== item) {
          row.item = item;
          row.textContent = '';
          if (item) { fill(row, item); }
        }
        if (item && item === playing) { row.classList.add('playing'); }
      });
    };
    list.select = function (index) {
      list.index = Math.max(0, Math.min(index, list.items.length - 1));
      if (list.index < list.top) { list.top = list.index; }
      if (list.index >= list.top + ROWS) { list.top = list.index - ROWS + 1; }
      list.render();
    };
    list.set = function (items, index) {
      list.items = items;
      list.top = Math.max(0, Math.min(index - 3, items.length - ROWS));
      list.select(index);
    };
    return list;
  }

  function addText(row, className, text) {
    var el = document.createElement('span');
    el.className = className;
    el.dir = 'auto';
    el.textContent = text;
    row.appendChild(el);
  }

  var groupList = new List('groups', function (row, group) {
    addText(row, 'name', group.name);
    addText(row, 'count', String(group.channels.length));
  }, function () { showGroup(); setFocus('groups'); });

  var channelList = new List('channels', function (row, channel) {
    if (channel.logo) {
      var img = document.createElement('img');
      img.className = 'logo';
      img.alt = '';
      img.onerror = function () { img.style.visibility = 'hidden'; };
      img.src = channel.logo;
      row.appendChild(img);
    }
    addText(row, 'name', channel.name);
  }, function () { setFocus('channels'); watch(); });

  function showGroup() { channelList.set(groups[groupList.index].channels, 0); }

  function setFocus(name) {
    focus = name;
    groupList.el.classList.toggle('focused', name === 'groups');
    channelList.el.classList.toggle('focused', name === 'channels');
    homeBtn.classList.toggle('focused', name === 'home');
  }

  // ---- Full screen ----

  function showBanner(state) {
    clearTimeout(bannerTimer);
    bannerName.textContent = playing.name;
    bannerStatus.textContent = STATUS[state];
    banner.hidden = !browser.hidden;
    if (state === 'playing') { bannerTimer = setTimeout(function () { banner.hidden = true; }, BANNER_MS); }
  }

  var state = 'connecting';
  window.Player.onState(function (newState) {
    state = newState;
    showBanner(state);
  });

  function play(channel) {
    playing = channel;
    document.body.classList.add('has-channel');
    localStorage.setItem(LAST_KEY, JSON.stringify([channel.group, channel.name]));
    window.Player.play(channel.url);
  }

  function showBrowser(show) {
    browser.hidden = !show;
    if (show) {
      banner.hidden = true;
      channelList.render();
    } else {
      showBanner(state);
    }
  }

  // OK on a channel. If it is already on, this only returns to full screen.
  function watch() {
    var channel = channelList.items[channelList.index];
    queue = channelList.items;
    browser.hidden = true;
    if (channel === playing && state !== 'failed') { showBrowser(false); } else { play(channel); }
  }

  function zap(step) {
    var index = (queue.indexOf(playing) + step + queue.length) % queue.length;
    if (channelList.items === queue) { channelList.select(index); }
    play(queue[index]);
  }

  function stop() {
    if (!playing) { return; }
    window.Player.stop();
    playing = null;
    document.body.classList.remove('has-channel');
    showBrowser(true);
  }

  // ---- Remote ----

  function move(step) {
    if (focus === 'home') { if (step > 0) { setFocus('channels'); } return; }
    var list = focus === 'groups' ? groupList : channelList;
    var before = list.index;
    list.select(before + step);
    if (list === groupList && list.index !== before) { showGroup(); }
    return list.index !== before;
  }

  function browserKey(e) {
    switch (e.keyCode) {
      case KEY.UP: if (!move(-1) && !e.repeat) { setFocus('home'); } break;
      case KEY.DOWN: move(1); break;
      case KEY.CH_UP: move(-ROWS); break;
      case KEY.CH_DOWN: move(ROWS); break;
      case KEY.LEFT: setFocus(focus === 'home' ? 'channels' : 'groups'); break;
      case KEY.RIGHT: setFocus(focus === 'groups' ? 'channels' : focus); break;
      case KEY.OK:
        if (e.repeat) { break; }
        if (focus === 'home') { goHome(); } else if (focus === 'groups') { setFocus('channels'); } else { watch(); }
        break;
      case KEY.ESC:
      case KEY.BACK: if (playing && !e.repeat) { showBrowser(false); } break;
      default: return;
    }
    e.preventDefault();
  }

  function fullScreenKey(e) {
    switch (e.keyCode) {
      case KEY.UP:
      case KEY.CH_UP: zap(1); break;
      case KEY.DOWN:
      case KEY.CH_DOWN: zap(-1); break;
      case KEY.OK:
      case KEY.ESC:
      case KEY.BACK: if (!e.repeat) { showBrowser(true); } break;
      default: return;
    }
    e.preventDefault();
  }

  document.addEventListener('keydown', function (e) {
    if (e.keyCode === KEY.RED) { goHome(); return; }
    if (e.keyCode === KEY.STOP) { stop(); return; }
    if (lists.hidden) { // no channels yet: only the home icon works
      if (e.keyCode === KEY.OK && !e.repeat) { goHome(); }
      return;
    }
    if (browser.hidden) { fullScreenKey(e); } else { browserKey(e); }
  });
  homeBtn.addEventListener('click', goHome);
  document.getElementById('player').addEventListener('click', function () { showBrowser(true); });
  [groupList, channelList].forEach(function (list) {
    list.el.addEventListener('wheel', function (e) {
      setFocus(list === groupList ? 'groups' : 'channels');
      move(e.deltaY > 0 ? 1 : -1);
    });
  });

  // ---- Start ----

  function show(channels) {
    var byName = new Map();
    channels.forEach(function (channel) {
      if (!byName.has(channel.group)) { byName.set(channel.group, []); }
      byName.get(channel.group).push(channel);
    });
    groups = [{ name: 'All channels', channels: channels }];
    byName.forEach(function (list, name) { groups.push({ name: name, channels: list }); });

    // Start at the last channel watched.
    var last = JSON.parse(localStorage.getItem(LAST_KEY) || '[]');
    var groupIndex = Math.max(0, groups.findIndex(function (g, i) { return i && g.name === last[0]; }));
    var channelIndex = groups[groupIndex].channels.findIndex(function (c) { return c.name === last[1]; });
    messageEl.textContent = '';
    lists.hidden = false;
    groupList.set(groups, groupIndex);
    channelList.set(groups[groupIndex].channels, Math.max(0, channelIndex));
    setFocus('channels');
  }

  function load() {
    var url = window.LIVE_CONFIG && window.LIVE_CONFIG.playlistUrl;
    if (!url) {
      messageEl.textContent = 'No playlist yet. Put its address in app/live/playlist.local.js on the computer, then install the app again.';
      return;
    }
    messageEl.textContent = 'Loading the channels… The first time can take a minute or two.';
    window.Playlist.load(url).then(show, function (err) {
      messageEl.textContent = 'The playlist could not be loaded: ' + err.message + '. Trying again…';
      setTimeout(load, RETRY_MS);
    });
  }

  setFocus('home');
  load();
}());
