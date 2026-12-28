// Two windows: the settings, where the user edits the categories, and the
// picker, which puts one channel in them.
(function () {
  'use strict';

  var KEY = { OK: 13, ESC: 27, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, BACK: 461 };

  var dialog = document.getElementById('dialog');
  var title = document.getElementById('dialog-title');
  var rowsEl = document.getElementById('dialog-rows');
  var note = document.getElementById('dialog-note');
  var input = document.getElementById('dialog-input');
  var addBtn = document.getElementById('dialog-add');
  var editing = null;  // the category being renamed, or 'new'
  var changed = false;
  var onClose = function () {};

  function button(row, text, onClick) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    btn.addEventListener('click', function () { onClick(btn); });
    btn.addEventListener('mouseenter', function () { if (!editing) { btn.focus(); } });
    row.appendChild(btn);
    return btn;
  }

  function addRow() {
    var row = document.createElement('div');
    row.className = 'row';
    rowsEl.appendChild(row);
    return row;
  }

  function open(text) {
    title.textContent = text;
    note.textContent = '';
    changed = false;
    dialog.hidden = false;
  }

  function close() {
    stopEditing();
    document.activeElement.blur();
    dialog.hidden = true;
    onClose(changed);
  }

  // ---- Settings ----

  function openSettings() {
    open('Settings');
    addBtn.hidden = false;
    renderCategories();
    addBtn.focus();
  }

  function renderCategories() {
    rowsEl.textContent = '';
    window.Categories.all().forEach(function (category) {
      var row = addRow();
      var name = document.createElement('span');
      name.className = 'name';
      name.dir = 'auto';
      name.textContent = category.name;
      row.appendChild(window.Categories.icon(category));
      row.appendChild(name);
      var count = document.createElement('span');
      count.className = 'count';
      count.textContent = category.ids.length + (category.ids.length === 1 ? ' channel' : ' channels');
      row.appendChild(count);
      button(row, 'Rename', function () { edit(category); });
      var sure = false;
      var remove = button(row, 'Delete', function () {
        if (!sure) { sure = true; remove.textContent = 'Sure?'; return; }
        window.Categories.remove(category);
        changed = true;
        renderCategories();
        addBtn.focus();
      });
      remove.addEventListener('blur', function () { sure = false; remove.textContent = 'Delete'; });
    });
  }

  // The TV shows its keyboard while the text box has the focus.
  function edit(category) {
    editing = category;
    input.value = category === 'new' ? '' : category.name;
    input.hidden = false;
    addBtn.hidden = true;
    note.textContent = 'Type the name, then press OK to save. Back cancels.';
    input.focus();
  }

  function stopEditing() {
    if (!editing) { return; }
    editing = null;
    note.textContent = '';
    input.hidden = true;
    addBtn.hidden = false;
    addBtn.focus();
  }

  function saveName() {
    var name = input.value.trim();
    var wrong = window.Categories.problem(name, editing);
    if (wrong) { note.textContent = wrong; return; }
    if (editing === 'new') { window.Categories.add(name); } else { window.Categories.rename(editing, name); }
    changed = true;
    renderCategories();
    stopEditing();
  }

  // ---- Picker ----

  function openPicker(channel) {
    open(channel.name);
    addBtn.hidden = true;
    rowsEl.textContent = '';
    window.Categories.all().forEach(function (category) {
      var btn = button(addRow(), '', function () {
        window.Categories.toggle(category, channel);
        changed = true;
        render();
      });
      btn.className = 'choice';
      var name = document.createElement('span');
      name.dir = 'auto';
      name.textContent = category.name;
      btn.appendChild(window.Categories.icon(category));
      btn.appendChild(name);
      btn.setAttribute('role', 'checkbox');
      function render() { btn.setAttribute('aria-checked', String(window.Categories.has(category, channel))); }
      render();
    });
    note.textContent = rowsEl.firstChild ? 'Choose the categories for this channel.' : 'There are no categories. Add one in the settings.';
    (rowsEl.querySelector('button') || document.getElementById('dialog-close')).focus();
  }

  // ---- Remote ----

  function moveFocus(down, along) {
    var rows = Array.prototype.map.call(dialog.querySelectorAll('.row'), function (row) {
      return Array.prototype.filter.call(row.querySelectorAll('button'), function (btn) { return !btn.hidden; });
    }).filter(function (row) { return row.length; });
    var y = rows.findIndex(function (row) { return row.indexOf(document.activeElement) >= 0; });
    if (y < 0) { rows[0][0].focus(); return; }
    var x = rows[y].indexOf(document.activeElement) + along;
    var row = rows[Math.max(0, Math.min(y + down, rows.length - 1))];
    row[Math.max(0, Math.min(x, row.length - 1))].focus();
  }

  function onKey(e) {
    if (editing) {
      if (e.keyCode === KEY.OK) { saveName(); } else if (e.keyCode === KEY.BACK || e.keyCode === KEY.ESC) { stopEditing(); } else { return; }
      e.preventDefault();
      return;
    }
    switch (e.keyCode) {
      case KEY.UP: moveFocus(-1, 0); break;
      case KEY.DOWN: moveFocus(1, 0); break;
      case KEY.LEFT: moveFocus(0, -1); break;
      case KEY.RIGHT: moveFocus(0, 1); break;
      case KEY.ESC:
      case KEY.BACK: if (!e.repeat) { close(); } break;
      case KEY.OK: if (!e.repeat) { return; } break; // the button's own click
      default: return;
    }
    e.preventDefault();
  }

  addBtn.addEventListener('click', function () { edit('new'); });
  document.getElementById('dialog-close').addEventListener('click', close);
  [addBtn, document.getElementById('dialog-close')].forEach(function (btn) {
    btn.addEventListener('mouseenter', function () { if (!editing) { btn.focus(); } });
  });

  window.Dialogs = {
    openSettings: openSettings,
    openPicker: openPicker,
    isOpen: function () { return !dialog.hidden; },
    onKey: onKey,
    onClose: function (listener) { onClose = listener; } // told if anything changed
  };
}());
