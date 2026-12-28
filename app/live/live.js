// The Live TV screen: groups and channels, and the channel in full screen.
(function () {
  'use strict';

  var ROWS = 10;           // rows on the screen; a playlist can have thousands
  var BANNER_MS = 4000;
  var RETRY_MS = 10000;
  var TYPING_MS = 300;     // search when the typing pauses
  var NUMBER_MS = 2000;    // go to the typed number when the typing pauses
  var LAST_KEY = 'liveLastChannel';
  var KEY = {
    OK: 13, ESC: 27, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40,
    CH_UP: 33, CH_DOWN: 34, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406, STOP: 413, BACK: 461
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
  var settingsBtn = document.getElementById('settings');
  var emptyEl = document.getElementById('empty');
  var moveBtn = document.getElementById('move');
  var pickBtn = document.getElementById('pick');
  var searchBtn = document.getElementById('search');
  var searchInput = document.getElementById('search-input');
  var titleEl = document.querySelector('h1');
  var banner = document.getElementById('banner');
  var bannerName = document.getElementById('banner-name');
  var bannerStatus = document.getElementById('banner-status');

  var allGroup = null;       // every channel
  var playlistGroups = [];   // the groups the playlist has
  var groupByName = new Map(); // the same, by name
  var searchGroup = null;    // the channels the last search found, if any
  var foundGroups = [];      // and the groups it found
  var byId = new Map();      // Categories.idOf(channel) -> channel
  var groups = [];     // all groups shown: { key, name, category, channels }
  var playing = null;  // the channel chosen
  var queue = null;    // the group it was chosen from, for Up and Down
  var moving = null;   // the channel being moved: { channel, group, before }
  var bannerTimer = null;
  var focus = 'channels'; // or 'groups', or one of HEADER or JUMPS
  var HEADER = ['search', 'settings', 'home'];
  var JUMPS = ['groups-start', 'groups-end', 'channels-start', 'channels-end'];

  function goHome() { location.replace('../index.html'); }

  // A list that only has elements for the rows on the screen.
  function List(id, fill, onClick, numbered) {
    var el = document.getElementById(id);
    var list = { el: el, items: [], index: 0, top: 0 };
    var rows = [];
    for (var i = 0; i < ROWS; i += 1) { rows.push(addRow(i)); }

    function addRow(i) {
      var row = document.createElement('li');
      row.addEventListener('click', function () {
        var index = list.top + i;
        if (index >= list.items.length) { return; }
        if (moving) { moveTo(index); endMove(true); return; } // only channels get here
        if (!searchInput.hidden) { hideSearchBox(); }
        list.select(index);
        onClick();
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
          if (item) {
            if (numbered) { addText(row, 'number', ''); }
            fill(row, item);
          }
        }
        if (item && numbered) {
          row.firstChild.textContent = list.top + i + 1;
          row.firstChild.style.minWidth = String(list.items.length).length + 'ch'; // names line up
        }
        if (item && item === playing) { row.classList.add('playing'); }
        if (item && moving && item === moving.channel) { row.classList.add('moving'); }
        if (foundGroups.indexOf(item) >= 0) { row.classList.add('found'); }
      });
    };
    // Draws the rows again, for when something about the items has changed.
    list.redraw = function () {
      rows.forEach(function (row) { row.item = null; });
      list.render();
    };
    list.select = function (index) {
      list.index = Math.max(0, Math.min(index, list.items.length - 1));
      if (list.index < list.top) { list.top = list.index; }
      if (list.index >= list.top + ROWS) { list.top = list.index - ROWS + 1; }
      list.render();
    };
    // Other items in the same place on the screen.
    list.replace = function (items, index) {
      list.items = items;
      list.select(index);
      list.redraw();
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
    if (group.category) { row.appendChild(window.Categories.icon(group.category)); }
    if (isStarred(group)) {
      var star = window.Categories.icon({ icon: 'star' });
      star.classList.add('filled');
      row.appendChild(star);
    }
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
    // The icons of the user's categories it is in
    var icons = document.createElement('span');
    icons.className = 'icons';
    window.Categories.all().forEach(function (category) {
      if (window.Categories.has(category, channel)) { icons.appendChild(window.Categories.icon(category)); }
    });
    row.appendChild(icons);
    addText(row, 'group', channel.group);
  }, function () { setFocus('channels'); watch(); }, true);

  function showGroup(index) {
    var group = groups[groupList.index];
    var channels = group.channels;
    channelList.el.classList.toggle('mixed', playlistGroups.indexOf(group) < 0);
    channelList.set(channels, index || 0);
    channelList.el.hidden = !channels.length;
    emptyEl.hidden = channels.length > 0;
    showHints();
    emptyEl.textContent = group === searchGroup ? 'Nothing found.'
      : 'No channels here yet. Go to a channel in another group and press the yellow button.';
  }

  function setFocus(name) {
    if (name === 'channels' && !channelList.items.length) { name = 'groups'; }
    focus = name;
    groupList.el.classList.toggle('focused', name === 'groups');
    channelList.el.classList.toggle('focused', name === 'channels');
    homeBtn.classList.toggle('focused', name === 'home');
    settingsBtn.classList.toggle('focused', name === 'settings');
    searchBtn.classList.toggle('focused', name === 'search');
    JUMPS.forEach(function (id) { document.getElementById(id).classList.toggle('focused', name === id); });
    showHints();
  }

  // What the yellow and blue buttons do now.
  function showHints() {
    var group = groups[groupList.index];
    if (!group) { return; } // no channels yet
    var onGroup = focus === 'groups';
    pickBtn.textContent = !onGroup ? 'Add to a category' : (isStarred(group) ? 'Remove the star' : 'Star this group');
    pickBtn.hidden = Boolean(moving) || (onGroup && !isFromPlaylist(group));
    moveBtn.hidden = Boolean(moving) || !group.category || group.channels.length < 2;
    document.getElementById('move-help').hidden = !moving;
  }

  // ---- Full screen ----

  function showBanner(state) {
    clearTimeout(bannerTimer);
    var number = queue.channels.indexOf(playing) + 1;
    document.getElementById('banner-number').textContent = number || '';
    bannerName.textContent = playing.name;
    bannerStatus.textContent = STATUS[state];
    banner.hidden = !browser.hidden;
    if (state === 'playing') { bannerTimer = setTimeout(function () { banner.hidden = true; }, BANNER_MS); }
  }

  var state = 'connecting';
  window.Player.onState(function (newState) {
    state = newState;
    window.Captions.onState(state);
    showBanner(state);
  });

  function play(channel) {
    playing = channel;
    document.body.classList.add('has-channel');
    localStorage.setItem(LAST_KEY, JSON.stringify({ group: queue.key, id: window.Categories.idOf(channel) }));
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
    queue = groups[groupList.index];
    browser.hidden = true;
    if (channel === playing && state !== 'failed') { showBrowser(false); } else { play(channel); }
  }

  function zap(step) {
    var channels = queue.channels;
    playNumber((channels.indexOf(playing) + step + channels.length) % channels.length);
  }

  // Changes the channel in full screen, within the group being watched.
  function playNumber(index) {
    if (channelList.items === queue.channels) { channelList.select(index); }
    play(queue.channels[index]);
  }

  function stop() {
    if (!playing) { return; }
    window.Player.stop();
    playing = null;
    document.body.classList.remove('has-channel');
    showBrowser(true);
  }

  // ---- Channel numbers ----

  var typedEl = document.getElementById('typed');
  var typed = '';
  var typedTimer = null;

  // The digit a key stands for, or -1.
  function digitOf(keyCode) {
    if (keyCode >= 48 && keyCode <= 57) { return keyCode - 48; }
    return keyCode >= 96 && keyCode <= 105 ? keyCode - 96 : -1;
  }

  // The numbers are those in the list shown, or in full screen those of the
  // group being watched.
  function numberedChannels() { return browser.hidden ? queue.channels : channelList.items; }

  function typeDigit(digit) {
    var channels = numberedChannels();
    if (!channels.length || (!typed && !digit)) { return; }
    typed += digit;
    var number = Number(typed);
    var channel = channels[number - 1];
    document.getElementById('typed-number').textContent = typed;
    document.getElementById('typed-name').textContent = channel ? channel.name : 'The last number is ' + channels.length;
    typedEl.hidden = false;
    clearTimeout(typedTimer);
    if (!channel) {
      typed = '';
      typedTimer = setTimeout(clearTyped, NUMBER_MS);
    } else if (number * 10 > channels.length) {
      goToTyped(); // no longer number is possible, so do not wait
    } else {
      typedTimer = setTimeout(goToTyped, NUMBER_MS);
    }
  }

  function clearTyped() {
    clearTimeout(typedTimer);
    typed = '';
    typedEl.hidden = true;
  }

  function goToTyped() {
    var index = Number(typed) - 1;
    clearTyped();
    if (!browser.hidden) {
      channelList.select(index);
      setFocus('channels');
    } else if (queue.channels[index] === playing && state !== 'failed') {
      showBanner(state);
    } else {
      playNumber(index);
    }
  }

  // Returns true if the key was part of typing a number.
  function numberKey(e) {
    var digit = digitOf(e.keyCode);
    if (digit >= 0) {
      if (!e.repeat && !lists.hidden) { typeDigit(digit); }
      return true;
    }
    var typing = typed !== '';
    var isBack = e.keyCode === KEY.BACK || e.keyCode === KEY.ESC;
    if (typing && e.keyCode === KEY.OK) { goToTyped(); return true; }
    clearTyped();
    return typing && isBack;
  }

  // ---- Categories ----

  // Puts a channel in the user's categories: the one playing in full screen, or
  // the one selected in the list. On a group of the playlist, stars that instead.
  function pick() {
    if (!browser.hidden && focus === 'groups') { starGroup(); return; }
    var channel = browser.hidden ? playing : channelList.items[channelList.index];
    if (channel && (browser.hidden || focus === 'channels')) { window.Dialogs.openPicker(channel); }
  }

  // What the last search found comes first. The user's categories come after
  // "All channels", then the starred groups, then the playlist's other groups.
  function buildGroups() {
    var mine = window.Categories.all().map(function (category) {
      return {
        key: 'mine:' + category.name, name: category.name, category: category,
        channels: category.ids.map(function (id) { return byId.get(id); }).filter(Boolean)
      };
    });
    var starred = window.Stars.all().map(function (name) { return groupByName.get(name); }).filter(Boolean);
    var others = playlistGroups.filter(function (group) { return !isStarred(group); });
    groups = [allGroup].concat(mine, starred, others);
    foundGroups = [];
    if (searchGroup) {
      var find = window.Search.find;
      foundGroups = find(mine, searchGroup.text).concat(find(playlistGroups, searchGroup.text));
      var found = new Set(foundGroups);
      groups = [searchGroup].concat(foundGroups, groups.filter(function (group) { return !found.has(group); }));
    }
    // The user's categories are new objects now.
    if (queue && queue.category) { queue = groups[indexOfGroup(queue.key)] || null; }
  }

  function indexOfGroup(key) {
    return groups.findIndex(function (group) { return group.key === key; });
  }

  // ---- Starred groups ----

  var noteTimer = null;

  function isFromPlaylist(group) { return groupByName.get(group.name) === group; }

  function isStarred(group) { return isFromPlaylist(group) && window.Stars.has(group.name); }

  function starGroup() {
    var index = groupList.index;
    var group = groups[index];
    if (!isFromPlaylist(group)) { return; }
    window.Stars.toggle(group.name);
    buildGroups();
    // The group moves elsewhere. Stay here, on the one after it, so that several
    // can be starred in a row.
    var now = groups.indexOf(group);
    groupList.replace(groups, now < index ? index + 1 : index);
    showGroup();
    var note = document.getElementById('star-note');
    note.textContent = isStarred(group) ? group.name + ' is now after your categories.' : group.name + ' has no star now.';
    note.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { note.hidden = true; }, BANNER_MS);
  }

  // Shows the categories as they are now, and stays on the same channel.
  function refresh() {
    if (!allGroup) { return; }
    var key = groups[groupList.index].key;
    var channel = channelList.items[channelList.index];
    var channelIndex = channelList.index;
    buildGroups();
    groupList.set(groups, Math.max(0, indexOfGroup(key)));
    var at = groups[groupList.index].channels.indexOf(channel);
    showGroup(at < 0 ? channelIndex : at);
    channelList.redraw();
    if (playing && (!queue || !queue.channels.length)) { queue = allGroup; }
    setFocus(focus);
  }

  window.Dialogs.onClose(function (changed) { if (changed) { refresh(); } });

  // ---- Moving a channel in one of the user's categories ----

  function startMove() {
    var group = groups[groupList.index];
    if (moveBtn.hidden || browser.hidden || focus !== 'channels') { return; }
    moving = { channel: channelList.items[channelList.index], group: group, before: group.channels.slice() };
    showMoving();
  }

  function showMoving() {
    showHints();
    channelList.render();
  }

  function moveTo(index) {
    var channels = moving.group.channels;
    index = Math.max(0, Math.min(index, channels.length - 1));
    channels.splice(channels.indexOf(moving.channel), 1);
    channels.splice(index, 0, moving.channel);
    channelList.select(index);
  }

  function endMove(keep) {
    var channels = moving.group.channels;
    if (keep) {
      window.Categories.reorder(moving.group.category, channels);
    } else {
      // The same array is used for changing channels, so put the old order back in it.
      moving.before.forEach(function (channel, i) { channels[i] = channel; });
      channelList.select(channels.indexOf(moving.channel));
    }
    moving = null;
    showMoving();
  }

  function moveKey(e) {
    switch (e.keyCode) {
      case KEY.UP: moveTo(channelList.index - 1); break;
      case KEY.DOWN: moveTo(channelList.index + 1); break;
      case KEY.CH_UP: moveTo(channelList.index - ROWS); break;
      case KEY.CH_DOWN: moveTo(channelList.index + ROWS); break;
      case KEY.OK:
      case KEY.BLUE: if (!e.repeat) { endMove(true); } break;
      case KEY.ESC:
      case KEY.BACK: if (!e.repeat) { endMove(false); } break;
      default: return;
    }
    e.preventDefault();
  }

  // ---- Search ----

  var typingTimer = null;

  // The channels found are a group of their own at the top of the list, and the
  // groups found come next. They follow the typing, because the TV's keyboard
  // leaves the first rows visible.
  function openSearch() {
    if (!allGroup || !searchInput.hidden) { return; }
    if (browser.hidden) { showBrowser(true); }
    titleEl.hidden = true;
    searchInput.hidden = false;
    setFocus('search');
    searchInput.focus();
    searchInput.select();
  }

  function runSearch() {
    clearTimeout(typingTimer);
    typingTimer = null;
    var text = searchInput.value.trim();
    if (text === (searchGroup ? searchGroup.text : '')) { return; }
    searchGroup = text ? {
      key: 'search', text: text, name: 'Search: ' + text, channels: window.Search.find(allGroup.channels, text)
    } : null;
    buildGroups();
    showResults();
  }

  // If the text only matches groups, open the first of them.
  function showResults() {
    var onlyGroups = searchGroup && !searchGroup.channels.length && foundGroups.length;
    groupList.set(groups, onlyGroups ? 1 : 0);
    showGroup();
  }

  function closeSearch() {
    if (searchInput.hidden) { return; }
    runSearch();
    hideSearchBox();
    if (searchGroup) { // go to the results, even if another group was open
      showResults();
    }
    setFocus('channels');
  }

  function hideSearchBox() {
    searchInput.blur();
    searchInput.hidden = true;
    titleEl.hidden = false;
  }

  function searchKey(e) {
    if ([KEY.OK, KEY.BACK, KEY.ESC, KEY.UP, KEY.DOWN, KEY.GREEN].indexOf(e.keyCode) < 0) { return; }
    e.preventDefault();
    if (!e.repeat) { closeSearch(); }
  }

  // ---- Remote ----

  function move(step) {
    var list = focus === 'groups' ? groupList : channelList;
    var before = list.index;
    list.select(before + step);
    if (list === groupList && list.index !== before) { showGroup(); }
    return list.index !== before;
  }

  function headerKey(e) {
    switch (e.keyCode) {
      case KEY.LEFT: setFocus(HEADER[Math.max(0, HEADER.indexOf(focus) - 1)]); break;
      case KEY.RIGHT: setFocus(HEADER[Math.min(HEADER.length - 1, HEADER.indexOf(focus) + 1)]); break;
      case KEY.DOWN: if (!lists.hidden) { setFocus('channels'); } break;
      case KEY.OK:
        if (e.repeat) { break; }
        if (focus === 'home') { goHome(); } else if (focus === 'search') { openSearch(); } else { window.Dialogs.openSettings(); }
        break;
      case KEY.ESC:
      case KEY.BACK: if (playing && !e.repeat) { showBrowser(false); } break;
      default: return;
    }
    e.preventDefault();
  }

  // ---- The buttons beside each list: to its start and its end ----

  function jump(id) {
    var name = id.split('-')[0];
    var list = name === 'groups' ? groupList : channelList;
    list.select(id === name + '-start' ? 0 : list.items.length - 1);
    if (list === groupList) { showGroup(); }
    setFocus(name);
  }

  // At the start of a list, the button to its end is the useful one.
  function focusJump(name) {
    var list = name === 'groups' ? groupList : channelList;
    setFocus(name + (list.index === 0 ? '-end' : '-start'));
  }

  function jumpKey(e) {
    var name = focus.split('-')[0];
    var back = name === 'groups' ? KEY.RIGHT : KEY.LEFT;
    switch (e.keyCode) {
      case KEY.UP: setFocus(focus === name + '-start' && !e.repeat ? 'home' : name + '-start'); break;
      case KEY.DOWN: setFocus(name + '-end'); break;
      case KEY.OK: if (!e.repeat) { jump(focus); } break;
      case KEY.ESC:
      case KEY.BACK: if (playing && !e.repeat) { showBrowser(false); } break;
      case back: setFocus(name); break;
      default: return;
    }
    e.preventDefault();
  }

  function browserKey(e) {
    if (HEADER.indexOf(focus) >= 0) { headerKey(e); return; }
    if (JUMPS.indexOf(focus) >= 0) { jumpKey(e); return; }
    switch (e.keyCode) {
      case KEY.UP: if (!move(-1) && !e.repeat) { setFocus('home'); } break;
      case KEY.DOWN: move(1); break;
      case KEY.CH_UP: move(-ROWS); break;
      case KEY.CH_DOWN: move(ROWS); break;
      case KEY.LEFT: if (focus === 'groups') { focusJump('groups'); } else { setFocus('groups'); } break;
      case KEY.RIGHT: if (focus === 'channels') { focusJump('channels'); } else { setFocus('channels'); } break;
      case KEY.OK:
        if (e.repeat) { break; }
        if (focus === 'groups') { setFocus('channels'); } else { watch(); }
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
    if (moving) { moveKey(e); return; }
    if (e.keyCode === KEY.STOP) { stop(); return; }
    if (window.Dialogs.isOpen()) { window.Dialogs.onKey(e); return; }
    if (!searchInput.hidden) { searchKey(e); return; }
    if (numberKey(e)) { e.preventDefault(); return; }
    if (e.keyCode === KEY.YELLOW) { pick(); return; }
    if (e.keyCode === KEY.BLUE) {
      if (e.repeat) { return; }
      if (browser.hidden) { window.Captions.toggle(); } else { startMove(); }
      return;
    }
    if (e.keyCode === KEY.GREEN) { e.preventDefault(); openSearch(); return; }
    if (browser.hidden) { fullScreenKey(e); } else { browserKey(e); }
  });
  // A click ends typing a number. While a channel is being moved, a click outside
  // the channels cancels that.
  document.addEventListener('click', function (e) {
    clearTyped();
    if (moving && !channelList.el.contains(e.target)) { endMove(false); }
  }, true);
  moveBtn.addEventListener('click', function () {
    setFocus('channels');
    startMove();
  });
  homeBtn.addEventListener('click', goHome);
  settingsBtn.addEventListener('click', function () {
    closeSearch();
    window.Dialogs.openSettings();
  });
  searchBtn.addEventListener('click', openSearch);
  JUMPS.forEach(function (id) {
    document.getElementById(id).addEventListener('click', function () {
      closeSearch();
      jump(id);
    });
  });
  searchInput.addEventListener('input', function () {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(runSearch, TYPING_MS);
  });
  pickBtn.addEventListener('click', pick);
  document.getElementById('player').addEventListener('click', function () { showBrowser(true); });
  [groupList, channelList].forEach(function (list) {
    list.el.addEventListener('wheel', function (e) {
      if (moving) { moveTo(channelList.index + (e.deltaY > 0 ? 1 : -1)); return; }
      setFocus(list === groupList ? 'groups' : 'channels');
      move(e.deltaY > 0 ? 1 : -1);
    });
  });

  // ---- Start ----

  function show(channels) {
    var byName = new Map();
    channels.forEach(function (channel) {
      byId.set(window.Categories.idOf(channel), channel);
      if (!byName.has(channel.group)) { byName.set(channel.group, []); }
      byName.get(channel.group).push(channel);
    });
    allGroup = { key: 'all', name: 'All channels', channels: channels };
    byName.forEach(function (list, name) {
      var group = { key: 'group:' + name, name: name, channels: list };
      playlistGroups.push(group);
      groupByName.set(name, group);
    });
    buildGroups();
    messageEl.textContent = '';
    lists.hidden = false;

    // Open the last channel watched, in the group it was chosen from.
    var last = JSON.parse(localStorage.getItem(LAST_KEY) || '{}');
    var channel = byId.get(last.id);
    var groupIndex = indexOfGroup(last.group);
    if (channel && (groupIndex < 0 || groups[groupIndex].channels.indexOf(channel) < 0)) {
      groupIndex = indexOfGroup('group:' + channel.group); // from a search, or taken out of the category
    }
    groupIndex = Math.max(0, groupIndex);
    groupList.set(groups, groupIndex);
    showGroup(channel ? groups[groupIndex].channels.indexOf(channel) : 0);
    setFocus('channels');
    if (channel && !window.Dialogs.isOpen()) { watch(); }
    window.Cloud.start({
      find: function (id) { return byId.get(id); },
      isBusy: function () { return !!moving || window.Dialogs.isOpen() || !searchInput.hidden; },
      refresh: refresh
    });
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
