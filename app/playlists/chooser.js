// The first screen, where the user chooses, adds, changes and deletes playlists,
// and the window with a playlist's name and address.
(function () {
  'use strict';

  var KEY = { OK: 13, ESC: 27, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, BACK: 461 };

  var chooser = document.getElementById('chooser');
  var rowsEl = document.getElementById('playlist-rows');
  var addBtn = document.getElementById('add');
  var homeBtn = document.getElementById('home');
  var dialog = document.getElementById('dialog');
  var nameInput = document.getElementById('dialog-name');
  var urlInput = document.getElementById('dialog-url');
  var saveBtn = document.getElementById('dialog-save');
  var cancelBtn = document.getElementById('dialog-cancel');
  var note = document.getElementById('dialog-note');
  var editing = null; // the playlist being changed, or 'new'
  var onOpen = function () {};

  function button(row, text, onClick) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    btn.addEventListener('click', onClick);
    btn.addEventListener('mouseenter', function () { btn.focus(); });
    row.appendChild(btn);
    return btn;
  }

  function addText(btn, className, text) {
    var el = document.createElement('span');
    el.className = className;
    el.dir = 'auto';
    el.textContent = text;
    btn.appendChild(el);
  }

  function render() {
    rowsEl.textContent = '';
    window.Saved.all().forEach(function (playlist) {
      var row = document.createElement('div');
      row.className = 'row';
      rowsEl.appendChild(row);
      var openBtn = button(row, '', function () { onOpen(playlist); });
      openBtn.className = 'open';
      openBtn.playlist = playlist.id;
      addText(openBtn, 'name', playlist.name);
      addText(openBtn, 'host', window.Saved.hostOf(playlist)); // the rest can hold a password
      button(row, 'Edit', function () { edit(playlist); });
      var sure = false;
      var remove = button(row, 'Delete', function () {
        if (!sure) { sure = true; remove.textContent = 'Sure?'; return; }
        window.Saved.remove(playlist);
        render();
        addBtn.focus();
      });
      remove.addEventListener('blur', function () { sure = false; remove.textContent = 'Delete'; });
    });
  }

  // Selects this playlist, or the first one.
  function focusOn(id) {
    var buttons = Array.prototype.slice.call(rowsEl.querySelectorAll('.open'));
    var btn = buttons.filter(function (b) { return b.playlist === id; })[0] || buttons[0] || addBtn;
    btn.focus();
  }

  function show(id) {
    chooser.hidden = false;
    render();
    focusOn(id);
  }

  function hide() {
    chooser.hidden = true;
    document.activeElement.blur();
  }

  // ---- The window ----

  // The TV shows its keyboard while a text box has the focus.
  function edit(playlist) {
    editing = playlist;
    var isNew = playlist === 'new';
    document.getElementById('dialog-title').textContent = isNew ? 'Add a playlist' : 'Edit the playlist';
    nameInput.value = isNew ? '' : playlist.name;
    urlInput.value = isNew ? '' : playlist.url;
    note.textContent = 'The address of an M3U playlist. OK goes to the next box.';
    dialog.hidden = false;
    nameInput.focus();
  }

  function close() {
    var id = editing.id;
    editing = null;
    document.activeElement.blur();
    dialog.hidden = true;
    render();
    focusOn(id);
  }

  function save() {
    var url = window.Saved.toAddress(urlInput.value);
    if (!url) {
      note.textContent = 'This is not an address. Example: https://example.com/list.m3u';
      urlInput.focus();
      return;
    }
    var name = nameInput.value.trim() || new URL(url).host;
    if (editing === 'new') {
      window.Saved.add(name, url);
      editing = window.Saved.all()[window.Saved.all().length - 1];
    } else {
      window.Saved.change(editing, name, url);
    }
    close();
  }

  // ---- Remote ----

  function dialogKey(e) {
    var stops = [nameInput, urlInput, saveBtn, cancelBtn];
    var at = stops.indexOf(document.activeElement);
    var inText = at === 0 || at === 1;
    switch (e.keyCode) {
      case KEY.BACK:
      case KEY.ESC: if (!e.repeat) { close(); } break;
      case KEY.UP: stops[at === 3 ? 1 : Math.max(0, at - 1)].focus(); break;
      case KEY.DOWN: stops[Math.min(2, at + 1)].focus(); break;
      case KEY.LEFT: if (inText) { return; } saveBtn.focus(); break;
      case KEY.RIGHT: if (inText) { return; } cancelBtn.focus(); break;
      case KEY.OK:
        if (!inText) { if (e.repeat) { break; } return; } // the button's own click
        if (!e.repeat) { if (at === 0) { urlInput.focus(); } else { save(); } }
        break;
      default: return;
    }
    e.preventDefault();
  }

  function moveFocus(down, along) {
    var rows = [[homeBtn], [addBtn]].concat(Array.prototype.map.call(rowsEl.children, function (row) {
      return Array.prototype.slice.call(row.children);
    }));
    var y = rows.findIndex(function (row) { return row.indexOf(document.activeElement) >= 0; });
    if (y < 0) { addBtn.focus(); return; }
    var x = rows[y].indexOf(document.activeElement) + along;
    var row = rows[Math.max(0, Math.min(y + down, rows.length - 1))];
    row[Math.max(0, Math.min(x, row.length - 1))].focus();
  }

  // Returns true if the key was used here.
  function onKey(e) {
    if (editing) { dialogKey(e); return true; }
    switch (e.keyCode) {
      case KEY.UP: moveFocus(-1, 0); break;
      case KEY.DOWN: moveFocus(1, 0); break;
      case KEY.LEFT: moveFocus(0, -1); break;
      case KEY.RIGHT: moveFocus(0, 1); break;
      case KEY.OK: if (!e.repeat) { return true; } break; // the button's own click
      default: return false;
    }
    e.preventDefault();
    return true;
  }

  document.querySelector('.window').addEventListener('submit', function (e) { e.preventDefault(); });
  addBtn.addEventListener('click', function () { edit('new'); });
  saveBtn.addEventListener('click', save);
  cancelBtn.addEventListener('click', close);
  [addBtn, saveBtn, cancelBtn].forEach(function (btn) {
    btn.addEventListener('mouseenter', function () { btn.focus(); });
  });

  // The cloud copy came: draw it, and keep the same playlist selected.
  function refresh() {
    if (chooser.hidden) { return; }
    var id = document.activeElement.playlist;
    var inRows = rowsEl.contains(document.activeElement);
    render();
    if (inRows) { focusOn(id); }
  }

  window.Chooser = {
    show: show,
    hide: hide,
    refresh: refresh,
    isEditing: function () { return !!editing; },
    onKey: onKey,
    onOpen: function (listener) { onOpen = listener; }
  };
}());
