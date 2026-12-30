// The home screen: one button for each mode, and one for each of the TV's own
// apps. Each mode is a page of its own, with a button that returns here. The
// remote's Back button leaves the app.
(function () {
  'use strict';

  var MESSAGE_MS = 5000;
  var OPENING_MS = 380; // as long as the animation in home.css
  var NOT_INSTALLED = -101;
  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, BACK: 461, ZERO: 48, GREEN: 404, YELLOW: 405, BLUE: 406 };

  function toArray(found) { return Array.prototype.slice.call(found); }

  var rows = toArray(document.querySelectorAll('.row')).map(function (row) { return toArray(row.querySelectorAll('button')); });
  var buttons = Array.prototype.concat.apply([], rows);
  var byKey = {}; // key code -> the button that shows this number or colour
  buttons.forEach(function (btn) {
    var number = btn.querySelector('.number');
    if (number) { byKey[KEY.ZERO + Number(number.textContent)] = btn; }
  });
  byKey[KEY.GREEN] = document.querySelector('.quran');
  byKey[KEY.YELLOW] = document.querySelector('.live');
  byKey[KEY.BLUE] = document.querySelector('.playlists');
  var messageEl = document.getElementById('message');
  var messageTimer = null;

  function showMessage(text) {
    clearTimeout(messageTimer);
    messageEl.textContent = text;
    messageTimer = setTimeout(function () { messageEl.textContent = ''; }, MESSAGE_MS);
  }

  // ---- The TV's own apps ----

  var bridge = null; // kept, or the answer may never come

  function openApp(id, name) {
    if (!window.PalmServiceBridge) { showMessage(name + ' only opens on the TV.'); return; }
    showMessage('Opening ' + name + '…');
    bridge = new window.PalmServiceBridge();
    bridge.onservicecallback = function (text) {
      var reply = JSON.parse(text);
      if (reply.returnValue) { return; }
      showMessage(reply.errorCode === NOT_INSTALLED
        ? name + ' is not installed on this TV. Get it from the TV\'s app store first.'
        : name + ' could not be opened.');
    };
    bridge.call('luna://com.webos.applicationManager/launch', JSON.stringify({ id: id }));
  }

  // ---- The modes ----

  // The colour of the button fills the screen, and then the page opens.
  var opening = document.getElementById('opening');
  var openingTimer = null;

  function openPage(btn) {
    if (openingTimer) { return; }
    var box = btn.getBoundingClientRect();
    opening.style.left = box.left + box.width / 2 + 'px';
    opening.style.top = box.top + box.height / 2 + 'px';
    opening.style.backgroundColor = colorsOf(btn)[0];
    opening.className = 'on';
    openingTimer = setTimeout(function () { location.href = btn.getAttribute('data-page'); }, OPENING_MS);
  }

  function nameOf(btn) { return (btn.querySelector('.name') || {}).textContent || btn.querySelector('img').alt; }

  function colorsOf(btn) { return btn.getAttribute('data-colors').split(' '); }

  // The browser may show this page again as it was left.
  window.addEventListener('pageshow', function () {
    clearTimeout(openingTimer);
    openingTimer = null;
    opening.className = '';
  });

  // What was on last, where it is known.
  function tellLast() {
    function read(key) {
      try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (err) { return {}; }
    }
    var channels = read('liveCloud').channels || {};
    var channel = channels[read('liveLastChannel').id] || {};
    var item = read('playlistsLast');
    if (channel.name) { document.querySelector('.live .about').textContent = channel.name; }
    if (item.name) { document.querySelector('.playlists .about').textContent = item.name + (item.itemGroup ? ' · ' + item.itemGroup : ''); }
  }
  tellLast();

  buttons.forEach(function (btn) {
    btn.addEventListener('focus', function () { window.Aurora.tint.apply(null, colorsOf(btn)); });
    btn.addEventListener('click', function () {
      var app = btn.getAttribute('data-app');
      if (app) { openApp(app, nameOf(btn)); } else { openPage(btn); }
    });
    // Magic Remote pointer: hovering moves the focus too.
    btn.addEventListener('mouseenter', function () { btn.focus(); });
  });

  // ---- Remote ----

  function moveFocus(down, along) {
    var y = rows.findIndex(function (row) { return row.indexOf(document.activeElement) >= 0; });
    if (y < 0) { buttons[0].focus(); return; }
    if (along) {
      var x = rows[y].indexOf(document.activeElement) + along;
      rows[y][Math.max(0, Math.min(x, rows[y].length - 1))].focus();
    } else if (rows[y + down]) {
      nearest(rows[y + down], document.activeElement).focus();
    }
  }

  // The button of a row that is most directly above or below another one.
  function nearest(row, btn) {
    function middle(el) { return el.offsetLeft + el.offsetWidth / 2; }
    return row.reduce(function (best, other) {
      return Math.abs(middle(other) - middle(btn)) < Math.abs(middle(best) - middle(btn)) ? other : best;
    });
  }

  document.addEventListener('keydown', function (e) {
    // appinfo.json turns off the TV's own Back handling, so pass it on here.
    if (e.keyCode === KEY.BACK) {
      var tv = window.webOSSystem || window.PalmSystem;
      if (tv && tv.platformBack && !e.repeat) { tv.platformBack(); }
      return;
    }
    // The number and colour buttons open what shows them.
    var direct = byKey[e.keyCode];
    if (direct) {
      if (!e.repeat) { direct.focus(); direct.click(); }
      return;
    }
    switch (e.keyCode) {
      case KEY.UP: moveFocus(-1, 0); break;
      case KEY.DOWN: moveFocus(1, 0); break;
      case KEY.LEFT: moveFocus(0, -1); break;
      case KEY.RIGHT: moveFocus(0, 1); break;
      default: return;
    }
    e.preventDefault();
  });

  // ---- Clock ----

  var $ = function (id) { return document.getElementById(id); };
  var shown = '';

  // 60 lights in the logo's colours, from blue through violet to pink
  var lights = [];
  for (var n = 0; n < 60; n++) {
    var light = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    light.setAttribute('y1', -63);
    light.setAttribute('y2', n % 5 ? -68 : -73);
    light.setAttribute('transform', 'rotate(' + n * 6 + ')');
    light.setAttribute('stroke', 'hsl(' + (190 + n * 2.2) + ', 100%, 66%)');
    $('seconds').appendChild(light);
    lights.push(light);
  }

  function showSeconds(seconds) {
    lights.forEach(function (light, i) {
      light.setAttribute('class', i === seconds ? 'lit last' : i < seconds ? 'lit' : '');
    });
  }

  // The sun crosses from 6:00 to 18:00, and the moon from 18:00 to 6:00.
  function showSky(hour) {
    var isDay = hour >= 6 && hour < 18;
    var angle = Math.PI * ((hour + 18) % 12) / 12;
    var place = 'translate(' + (-36 * Math.cos(angle)).toFixed(1) + ' ' + (20 - 46 * Math.sin(angle)).toFixed(1) + ')';
    var sky = hour < 5 || hour >= 19 ? 'night' : hour < 7 ? 'dawn' : hour < 17 ? 'day' : 'dusk';
    $('sky').setAttribute('class', sky);
    $('air').setAttribute('fill', 'url(#' + sky + ')');
    $('sun').style.display = isDay ? '' : 'none';
    $('moon').style.display = isDay ? 'none' : '';
    $(isDay ? 'sun' : 'moon').setAttribute('transform', place);
  }

  function glyph(character, className) {
    var i = document.createElement('i');
    i.textContent = character;
    i.className = className;
    return i;
  }

  function showDigits(time) {
    var box = $('digits');
    var roll = shown.length === time.length;
    if (!roll) { box.textContent = ''; }
    time.split('').forEach(function (character, i) {
      if (!roll) { box.appendChild(document.createElement('span')).appendChild(glyph(character, '')); return; }
      if (character === shown[i]) { return; }
      var place = box.children[i];
      place.textContent = '';
      place.appendChild(glyph(shown[i], 'out'));
      place.appendChild(glyph(character, 'in'));
    });
    shown = time;
  }

  function showTime() {
    var now = new Date();
    var hour = now.getHours();
    var minutes = now.getMinutes();
    var time = (hour % 12 || 12) + ':' + (minutes < 10 ? '0' : '') + minutes;
    showSeconds(now.getSeconds());
    if (time === shown) { return; }
    showDigits(time);
    showSky(hour + minutes / 60);
    $('half').textContent = hour < 12 ? 'AM' : 'PM';
    $('weekday').textContent = now.toLocaleDateString('en-GB', { weekday: 'long' });
    $('day-month').textContent = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  }

  showTime();
  setInterval(showTime, 1000);
  buttons[0].focus();
}());
