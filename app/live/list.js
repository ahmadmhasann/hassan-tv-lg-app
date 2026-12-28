// A list that only has elements for the rows on the screen, so that it can have
// any number of items. Used by Live TV and Playlists.
//
// options: rows, how many fit; numbered; fill(row, item) puts an item in a row;
// decorate(row, item) adds classes each time; onClick(list, index)
(function () {
  'use strict';

  function addText(row, className, text) {
    var el = document.createElement('span');
    el.className = className;
    el.dir = 'auto';
    el.textContent = text;
    row.appendChild(el);
  }

  function addLogo(row, address) {
    var img = document.createElement('img');
    img.className = 'logo';
    img.alt = '';
    img.onerror = function () { img.style.visibility = 'hidden'; };
    img.src = address;
    row.appendChild(img);
  }

  function List(id, options) {
    var el = document.getElementById(id);
    var list = { el: el, items: [], index: 0, top: 0 };
    var rows = [];
    for (var i = 0; i < options.rows; i += 1) { rows.push(addRow(i)); }

    function addRow(i) {
      var row = document.createElement('li');
      row.addEventListener('click', function () {
        var index = list.top + i;
        if (index < list.items.length) { options.onClick(list, index); }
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
            if (options.numbered) { addText(row, 'number', ''); }
            options.fill(row, item);
          }
        }
        if (item && options.numbered) {
          row.firstChild.textContent = list.top + i + 1;
          row.firstChild.style.minWidth = String(list.items.length).length + 'ch'; // names line up
        }
        if (item) { options.decorate(row, item); }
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
      if (list.index >= list.top + options.rows) { list.top = list.index - options.rows + 1; }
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
      list.top = Math.max(0, Math.min(index - 3, items.length - options.rows));
      list.select(index);
    };
    return list;
  }

  List.addText = addText;
  List.addLogo = addLogo;
  window.List = List;
}());
