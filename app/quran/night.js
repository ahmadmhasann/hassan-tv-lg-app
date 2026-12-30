// Night mode: a dark screen with only an analog clock, the current programme and
// the next prayer. The texts are copied from the normal screen under it. It all
// moves to another place every 30 seconds, so that nothing marks the screen.
(function () {
  'use strict';

  var GREEN = 404;
  // Any of these leaves night mode: OK, Esc, the arrows, green and Back.
  var KEYS = [13, 27, 37, 38, 39, 40, GREEN, 461];
  var MOVE_MS = 30000;
  var FADE_MS = 1500;     // as in style.css
  var MARGIN = 80;        // kept free at the edges of the screen
  var MIN_DISTANCE = 350; // a shorter move would cover much of the old place
  var block = document.getElementById('night-block');
  var copies = [
    { from: '#now-title', to: document.getElementById('night-title') },
    { from: '#prayers .next', to: document.getElementById('night-prayer') }
  ];
  var hourHand = document.getElementById('night-hour');
  var minuteHand = document.getElementById('night-minute');
  var secondHand = document.getElementById('night-second');
  var x = 0;
  var y = 0;
  var copyTimer = null;
  var moveTimer = null;
  var fadeTimer = null;
  var openBtn = document.getElementById('night-open');

  function isOn() { return document.body.classList.contains('night'); }

  function copy() {
    copies.forEach(function (item) {
      var source = document.querySelector(item.from);
      var html = source ? source.innerHTML : ''; // no prayer until the times load
      if (item.html !== html) { item.to.innerHTML = item.html = html; }
    });
    var now = window.Cairo.now();
    var minutes = now.getUTCHours() % 12 * 60 + now.getUTCMinutes();
    hourHand.setAttribute('transform', 'rotate(' + minutes / 2 + ')');
    minuteHand.setAttribute('transform', 'rotate(' + minutes % 60 * 6 + ')');
    secondHand.setAttribute('transform', 'rotate(' + now.getUTCSeconds() * 6 + ')');
    copyTimer = setTimeout(copy, 1000 - Date.now() % 1000); // as each second starts
  }

  function place() {
    var maxX = window.innerWidth - block.offsetWidth - 2 * MARGIN;
    var maxY = window.innerHeight - block.offsetHeight - 2 * MARGIN;
    var oldX = x;
    var oldY = y;
    var tries = 0;
    do {
      x = Math.round(MARGIN + Math.random() * maxX);
      y = Math.round(MARGIN + Math.random() * maxY);
      tries += 1;
    } while (Math.hypot(x - oldX, y - oldY) < MIN_DISTANCE && tries < 50);
    block.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
    block.classList.add('shown');
  }

  function move() {
    block.classList.remove('shown');
    fadeTimer = setTimeout(place, FADE_MS);
  }

  function turnOn() {
    history.pushState({ night: true }, '');
    document.body.classList.add('night');
    copy();
    place();
    moveTimer = setInterval(move, MOVE_MS);
  }

  function turnOff() {
    clearTimeout(copyTimer);
    clearInterval(moveTimer);
    clearTimeout(fadeTimer);
    block.classList.remove('shown');
    document.body.classList.remove('night');
  }

  openBtn.addEventListener('click', function (e) {
    e.stopPropagation(); // or the listener below would leave at once
    turnOn();
  });

  window.addEventListener('popstate', function () {
    if (!isOn()) { return; }
    turnOff();
    openBtn.focus();
  });

  document.addEventListener('click', function () {
    if (isOn()) { history.back(); }
  });
  // The key only leaves night mode; it must not also press or scroll something.
  document.addEventListener('keydown', function (e) {
    if (!isOn() && e.keyCode === GREEN && !e.repeat && document.getElementById('settings').hidden) {
      turnOn();
      return;
    }
    if (!isOn() || KEYS.indexOf(e.keyCode) < 0) { return; }
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) { history.back(); } // still holding the OK that turned it on
  }, true);
}());
