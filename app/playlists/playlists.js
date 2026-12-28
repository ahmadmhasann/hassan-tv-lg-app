// Playlists: choosing one, its groups and items, and playing them. An item is a
// live channel, a video or a recording. Back goes from playing to the lists, then
// to the playlists. The red button goes to the home screen; what plays goes on
// until then.
(function () {
  'use strict';

  var ROWS = 10;
  var BANNER_MS = 5000;
  var NUMBER_MS = 2000; // after the last digit
  var TYPING_MS = 400;
  var SKIP_SECONDS = 10;
  var LAST_KEY = 'playlistsLast';
  var KEY = {
    OK: 13, ESC: 27, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, CH_UP: 33, CH_DOWN: 34, RED: 403, GREEN: 404, YELLOW: 405,
    PLAY: 415, PAUSE: 19, STOP: 413, REWIND: 412, FORWARD: 417, BACK: 461
  };
  var STATUS = {
    connecting: 'Connecting…', playing: '', paused: 'Paused', ended: 'Finished',
    failed: 'This cannot be played now. Try another one, or press OK to try again.'
  };
  var HEADER = ['search', 'home'];
  var JUMPS = ['groups-start', 'groups-end', 'channels-start', 'channels-end'];

  function $(id) { return document.getElementById(id); }

  var video = $('player');
  var browser = $('browser');
  var lists = $('lists');
  var messageEl = $('message');
  var titleEl = document.querySelector('h1');
  var searchBtn = $('search');
  var searchInput = $('search-input');
  var banner = $('banner');
  var audioEl = $('audio');

  var opened = null;      // the playlist whose lists are shown or being loaded
  var allGroups = [];     // of that playlist: { name, channels }, "All" first, in the playlist's order
  var groups = [];        // as shown: what a search found comes first
  var found = [];         // the groups that a search found
  var playing = null;     // the item chosen
  var queue = null;       // { playlist, group }: where it was chosen, for Up and Down
  var state = 'connecting';
  var focus = 'channels'; // or 'groups', or one of HEADER or JUMPS
  var bannerTimer = null;

  function goHome() { location.replace('../index.html'); }

  function readLast() {
    try { return JSON.parse(localStorage.getItem(LAST_KEY)) || {}; } catch (err) { return {}; }
  }

  // ---- The lists ----

  function onRow(action) {
    return function (list, index) {
      if (!searchInput.hidden) { hideSearchBox(); }
      list.select(index);
      action();
    };
  }

  function decorate(row, item) {
    if (item === playing) { row.classList.add('playing'); }
    if (found.indexOf(item) >= 0) { row.classList.add('found'); }
  }

  var groupList = new window.List('groups', {
    rows: ROWS,
    decorate: decorate,
    onClick: onRow(function () { showGroup(); setFocus('groups'); }),
    fill: function (row, group) {
      if (isStarred(group)) { row.appendChild(starIcon()); }
      window.List.addText(row, 'name', group.name);
      window.List.addText(row, 'count', String(group.channels.length));
    }
  });

  var itemList = new window.List('channels', {
    rows: ROWS,
    numbered: true,
    decorate: decorate,
    onClick: onRow(function () { setFocus('channels'); watch(); }),
    fill: function (row, item) {
      if (item.logo) { window.List.addLogo(row, item.logo); }
      window.List.addText(row, 'name', item.name);
      window.List.addText(row, 'group', item.group);
    }
  });

  function showGroup(index) {
    var group = groups[groupList.index];
    itemList.el.classList.toggle('mixed', Boolean(group.mixed));
    itemList.set(group.channels, index || 0);
    itemList.el.hidden = !group.channels.length;
    $('empty').hidden = group.channels.length > 0;
    showHint();
  }

  function setFocus(name) {
    if (name === 'channels' && !itemList.items.length) { name = 'groups'; }
    focus = name;
    ['groups', 'channels'].concat(HEADER, JUMPS).forEach(function (id) { $(id).classList.toggle('focused', id === name); });
  }

  // ---- Starred groups ----

  var noteTimer = null;

  function starIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('class', 'category-icon filled');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z');
    svg.appendChild(path);
    return svg;
  }

  function isStarred(group) { return !group.mixed && window.Saved.starsOf(opened.id).indexOf(group.name) >= 0; }

  // "All", then the starred groups, then the others.
  function inOrder() {
    var starred = window.Saved.starsOf(opened.id).map(function (name) {
      return allGroups.filter(function (group) { return !group.mixed && group.name === name; })[0];
    }).filter(Boolean);
    var rest = allGroups.filter(function (group) { return starred.indexOf(group) < 0; });
    return rest[0] && rest[0].mixed ? [rest[0]].concat(starred, rest.slice(1)) : starred.concat(rest);
  }

  // What a search found stays first.
  function arrange() {
    var searched = groups[0] && groups[0].search ? [groups[0]].concat(found) : [];
    groups = searched.concat(inOrder().filter(function (group) { return found.indexOf(group) < 0; }));
  }

  function showHint() {
    var group = groups[groupList.index];
    $('star').hidden = group.mixed;
    $('star').textContent = isStarred(group) ? 'Remove the star' : 'Star this group';
  }

  function starGroup() {
    var index = groupList.index;
    var group = groups[index];
    if (group.mixed) { return; }
    var itemIndex = itemList.index;
    window.Saved.toggleStar(opened.id, group.name);
    arrange();
    var now = groups.indexOf(group);
    if (focus === 'channels') { // stay in the group
      groupList.replace(groups, now);
      showGroup(itemIndex);
    } else {
      // The group moves elsewhere. Stay here, on the one after it, so that several
      // can be starred in a row.
      groupList.replace(groups, now < index ? index + 1 : index);
      showGroup();
    }
    var note = $('star-note');
    note.textContent = group.name + (isStarred(group) ? ' is now at the top.' : ' has no star now.');
    note.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { note.hidden = true; }, BANNER_MS);
  }

  // The cloud copy came: other groups may have stars now.
  function refreshStars() {
    if (!opened || lists.hidden) { return; }
    var group = groups[groupList.index];
    var itemIndex = itemList.index;
    arrange();
    groupList.replace(groups, groups.indexOf(group));
    showGroup(itemIndex);
  }

  // ---- Opening a playlist ----

  function open(playlist) {
    opened = playlist;
    window.Chooser.hide();
    titleEl.textContent = playlist.name;
    messageEl.textContent = 'Loading the playlist…';
    window.Playlist.load(playlist.url, window.Saved.keyOf(playlist)).then(function (items) {
      if (opened !== playlist) { return; } // the user went back
      messageEl.textContent = '';
      showItems(items);
    }, function (err) {
      if (opened !== playlist) { return; }
      messageEl.textContent = 'The playlist could not be loaded: ' + err.message + '. Press OK to try again, or Back.';
    });
  }

  function showItems(items) {
    // The item playing is from an earlier loading of the same playlist
    var same = playing && queue.playlist === opened.id;
    var byName = new Map();
    items.forEach(function (item, i) {
      if (same && item.url === playing.url && item.name === playing.name && item.group === playing.group) {
        item = items[i] = playing;
      }
      if (!byName.has(item.group)) { byName.set(item.group, []); }
      byName.get(item.group).push(item);
    });
    allGroups = [];
    byName.forEach(function (channels, name) { allGroups.push({ name: name, channels: channels }); });
    if (allGroups.length !== 1) { allGroups.unshift({ name: 'All', channels: items, mixed: true }); }
    found = [];
    groups = inOrder();
    lists.hidden = false;
    searchBtn.hidden = false;

    // Go to the last one played in this playlist.
    var last = readLast();
    if (last.playlist !== opened.id) { last = {}; }
    var groupIndex = Math.max(0, groups.findIndex(function (group) { return group.name === last.group; }));
    groupList.set(groups, groupIndex);
    showGroup(Math.max(0, groups[groupIndex].channels.findIndex(function (item) {
      return item.name === last.name && item.group === last.itemGroup;
    })));
    setFocus(last.playlist ? 'channels' : 'groups');
  }

  function backToChooser() {
    var id = opened && opened.id;
    opened = null;
    hideSearchBox();
    searchInput.value = '';
    lists.hidden = true;
    searchBtn.hidden = true;
    messageEl.textContent = '';
    titleEl.textContent = 'Playlists';
    HEADER.forEach(function (name) { $(name).classList.remove('focused'); });
    window.Chooser.show(id || readLast().playlist);
  }

  // ---- Playing ----

  function clock(seconds) {
    seconds = Math.floor(seconds);
    var hours = Math.floor(seconds / 3600);
    var minutes = Math.floor(seconds / 60) % 60;
    var rest = ('0' + seconds % 60).slice(-2);
    return hours ? hours + ':' + ('0' + minutes).slice(-2) + ':' + rest : minutes + ':' + rest;
  }

  function hasNoPicture() { return (state === 'playing' || state === 'paused') && !video.videoWidth; }

  // The banner stays while there is no picture to cover.
  function render() {
    var isFile = window.Player.isFile() && (state === 'playing' || state === 'paused');
    if (state !== 'connecting') { audioEl.hidden = !playing || state === 'failed' || (state !== 'ended' && !hasNoPicture()); }
    $('progress').hidden = !isFile;
    var status = STATUS[state];
    if (isFile) {
      $('progress-fill').style.width = 100 * video.currentTime / video.duration + '%';
      status = (status ? status + ' · ' : '') + clock(video.currentTime) + ' / ' + clock(video.duration);
    }
    $('banner-status').textContent = status;
  }

  function showBanner() {
    clearTimeout(bannerTimer);
    render();
    banner.hidden = !browser.hidden || !playing;
    if (state === 'playing') {
      bannerTimer = setTimeout(function () { if (audioEl.hidden && state === 'playing') { banner.hidden = true; } }, BANNER_MS);
    }
  }

  window.Player.onState(function (newState) {
    state = newState;
    showBanner();
  });
  window.Player.onEnded(function () {
    var items = queue.group.channels;
    var next = items.indexOf(playing) + 1;
    if (next < items.length) { playNumber(next); }
  });
  setInterval(function () { if (playing && browser.hidden) { render(); } }, 500);

  function play(item) {
    playing = item;
    document.body.classList.add('has-channel');
    localStorage.setItem(LAST_KEY, JSON.stringify({
      playlist: queue.playlist, group: queue.group.mixed ? '' : queue.group.name, name: item.name, itemGroup: item.group
    }));
    $('banner-number').textContent = queue.group.channels.indexOf(item) + 1;
    $('banner-name').textContent = item.name;
    $('audio-name').textContent = item.name;
    $('audio-group').textContent = item.group;
    var logo = $('audio-logo');
    logo.style.visibility = 'hidden';
    if (item.logo && logo.src !== item.logo) { logo.src = item.logo; } else if (item.logo && logo.naturalWidth) { logo.style.visibility = ''; }
    window.Player.play(item.url);
    itemList.render();
  }
  $('audio-logo').addEventListener('load', function () { $('audio-logo').style.visibility = ''; });

  function showBrowser(show) {
    browser.hidden = !show;
    if (show) {
      banner.hidden = true;
      itemList.render();
    } else {
      showBanner();
    }
  }

  // OK on an item. If it is already on, this only returns to full screen.
  function watch() {
    var item = itemList.items[itemList.index];
    queue = { playlist: opened.id, group: groups[groupList.index] };
    browser.hidden = true;
    if (item === playing && state !== 'failed' && state !== 'ended') { showBrowser(false); } else { play(item); }
  }

  // Changes the item in full screen, within the group it was chosen from.
  function playNumber(index) {
    if (itemList.items === queue.group.channels) { itemList.select(index); }
    play(queue.group.channels[index]);
  }

  function zap(step) {
    var items = queue.group.channels;
    playNumber((items.indexOf(playing) + step + items.length) % items.length);
  }

  function stop() {
    if (!playing) { return; }
    window.Player.stop();
    playing = null;
    audioEl.hidden = true;
    document.body.classList.remove('has-channel');
    showBrowser(true);
  }

  // Keeps a paused item's banner; otherwise it goes away by itself again.
  function skip(seconds) {
    window.Player.seek(seconds);
    showBanner();
  }

  // ---- Numbers ----

  var typedEl = $('typed');
  var typed = '';
  var typedTimer = null;

  function digitOf(keyCode) {
    if (keyCode >= 48 && keyCode <= 57) { return keyCode - 48; }
    return keyCode >= 96 && keyCode <= 105 ? keyCode - 96 : -1;
  }

  function typeDigit(digit) {
    var items = browser.hidden ? queue.group.channels : itemList.items;
    if (!items.length || (!typed && !digit)) { return; }
    typed += digit;
    var number = Number(typed);
    var item = items[number - 1];
    $('typed-number').textContent = typed;
    $('typed-name').textContent = item ? item.name : 'The last number is ' + items.length;
    typedEl.hidden = false;
    clearTimeout(typedTimer);
    if (!item) {
      typed = '';
      typedTimer = setTimeout(clearTyped, NUMBER_MS);
    } else if (number * 10 > items.length) {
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
    if (browser.hidden) {
      playNumber(index);
    } else {
      itemList.select(index);
      setFocus('channels');
    }
  }

  // Returns true if the key was part of typing a number.
  function numberKey(e) {
    var digit = digitOf(e.keyCode);
    if (digit >= 0) {
      if (!e.repeat) { typeDigit(digit); }
      return true;
    }
    var typing = typed !== '';
    if (typing && e.keyCode === KEY.OK) { goToTyped(); return true; }
    clearTyped();
    return typing && (e.keyCode === KEY.BACK || e.keyCode === KEY.ESC);
  }

  // ---- Search ----

  var typingTimer = null;

  function openSearch() {
    if (lists.hidden || !searchInput.hidden) { return; }
    if (browser.hidden) { showBrowser(true); }
    titleEl.hidden = true;
    searchInput.hidden = false;
    setFocus('search');
    searchInput.focus();
    searchInput.select();
  }

  // The items found are a group of their own at the top, and the groups found
  // come next. An empty search removes them.
  function runSearch() {
    clearTimeout(typingTimer);
    var text = searchInput.value.trim();
    var items = allGroups[0].channels;
    found = text ? window.Search.find(allGroups.filter(function (group) { return !group.mixed; }), text) : [];
    groups = text ? [{ name: 'Search: ' + text, mixed: true, search: true, channels: window.Search.find(items, text) }] : [];
    arrange();
    // If the text only matches groups, open the first of them.
    groupList.set(groups, text && !groups[0].channels.length && found.length ? 1 : 0);
    showGroup();
  }

  function closeSearch() {
    if (searchInput.hidden) { return; }
    runSearch();
    hideSearchBox();
    setFocus('channels');
  }

  function hideSearchBox() {
    clearTimeout(typingTimer);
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
    var list = focus === 'groups' ? groupList : itemList;
    var before = list.index;
    list.select(before + step);
    if (list === groupList && list.index !== before) { showGroup(); }
    return list.index !== before;
  }

  function headerKey(e) {
    switch (e.keyCode) {
      case KEY.LEFT: setFocus('search'); break;
      case KEY.RIGHT: setFocus('home'); break;
      case KEY.DOWN: setFocus('channels'); break;
      case KEY.OK: if (!e.repeat) { if (focus === 'home') { goHome(); } else { openSearch(); } } break;
      default: return;
    }
    e.preventDefault();
  }

  // The buttons beside each list: to its start and its end
  function jump(id) {
    var name = id.split('-')[0];
    var list = name === 'groups' ? groupList : itemList;
    list.select(id === name + '-start' ? 0 : list.items.length - 1);
    if (list === groupList) { showGroup(); }
    setFocus(name);
  }

  // At the start of a list, the button to its end is the useful one.
  function focusJump(name) {
    setFocus(name + ((name === 'groups' ? groupList : itemList).index === 0 ? '-end' : '-start'));
  }

  function jumpKey(e) {
    var name = focus.split('-')[0];
    switch (e.keyCode) {
      case KEY.UP: setFocus(focus === name + '-start' && !e.repeat ? 'home' : name + '-start'); break;
      case KEY.DOWN: setFocus(name + '-end'); break;
      case KEY.OK: if (!e.repeat) { jump(focus); } break;
      case name === 'groups' ? KEY.RIGHT : KEY.LEFT: setFocus(name); break;
      default: return;
    }
    e.preventDefault();
  }

  function browserKey(e) {
    if (e.keyCode === KEY.BACK || e.keyCode === KEY.ESC) {
      e.preventDefault();
      if (!e.repeat) { backToChooser(); }
      return;
    }
    if (lists.hidden) { // loading, or it failed
      if (e.keyCode === KEY.OK && !e.repeat && !/^Loading/.test(messageEl.textContent)) { open(opened); }
      return;
    }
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
      default: return;
    }
    e.preventDefault();
  }

  function fullScreenKey(e) {
    var isFile = window.Player.isFile();
    switch (e.keyCode) {
      case KEY.UP:
      case KEY.CH_UP: zap(1); break;
      case KEY.DOWN:
      case KEY.CH_DOWN: zap(-1); break;
      case KEY.LEFT:
      case KEY.REWIND: if (isFile) { skip(-SKIP_SECONDS); } break;
      case KEY.RIGHT:
      case KEY.FORWARD: if (isFile) { skip(SKIP_SECONDS); } break;
      case KEY.PLAY: if (state === 'paused') { window.Player.toggle(); } break;
      case KEY.PAUSE: if (state === 'playing') { window.Player.toggle(); } break;
      case KEY.OK:
        if (e.repeat) { break; }
        if (state === 'failed' || state === 'ended') { play(playing); } else if (isFile) { window.Player.toggle(); } else { showBrowser(true); }
        break;
      case KEY.ESC:
      case KEY.BACK:
        if (e.repeat) { break; }
        showBrowser(true);
        break;
      default: return;
    }
    e.preventDefault();
  }

  document.addEventListener('keydown', function (e) {
    if (e.keyCode === KEY.RED) { goHome(); return; }
    if (e.keyCode === KEY.STOP) { stop(); return; }
    if (!opened && !browser.hidden) { window.Chooser.onKey(e); return; } // choosing a playlist
    if (!searchInput.hidden) { searchKey(e); return; }
    if ((browser.hidden || !lists.hidden) && numberKey(e)) { e.preventDefault(); return; }
    if (e.keyCode === KEY.GREEN) { e.preventDefault(); openSearch(); return; }
    if (e.keyCode === KEY.YELLOW) { if (!e.repeat && !browser.hidden && !lists.hidden) { starGroup(); } return; }
    if (browser.hidden) { fullScreenKey(e); } else { browserKey(e); }
  });
  document.addEventListener('click', clearTyped, true);
  [video, audioEl].forEach(function (el) { el.addEventListener('click', function () { showBrowser(true); }); });
  $('home').addEventListener('click', goHome);
  $('home').addEventListener('mouseenter', function () { if (!opened) { $('home').focus(); } });
  searchBtn.addEventListener('click', openSearch);
  $('star').addEventListener('click', starGroup);
  JUMPS.forEach(function (id) {
    $(id).addEventListener('click', function () {
      closeSearch();
      jump(id);
    });
  });
  searchInput.addEventListener('input', function () {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(runSearch, TYPING_MS);
  });
  [[groupList, 'groups'], [itemList, 'channels']].forEach(function (pair) {
    pair[0].el.addEventListener('wheel', function (e) {
      setFocus(pair[1]);
      move(e.deltaY > 0 ? 1 : -1);
    });
  });

  // ---- Start ----

  var sync = new window.Sync({
    path: '/playlists',
    storeKey: 'playlistsCloud',
    noteEl: $('cloud-note'),
    toDocument: function () { return { playlists: window.Saved.all() }; },
    use: function (doc) {
      window.Saved.replace(doc.playlists.map(function (p) { return { id: p.id, name: p.name, url: p.url, starredGroups: p.starredGroups }; }));
      window.Chooser.refresh();
      refreshStars();
    },
    isBusy: window.Chooser.isEditing
  });
  window.Saved.onChange(sync.changed);
  window.Chooser.onOpen(open);
  window.Chooser.show(readLast().playlist);
  sync.start();
}());
