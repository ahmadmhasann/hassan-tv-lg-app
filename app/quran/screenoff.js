// Turns the TV's picture off while the sound goes on: with the button, or after
// the time chosen in the settings without using the remote. Apps may
// not ask the TV for this directly, so it goes through the TV's connection for
// remote-control apps. The TV asks the listener to allow that the first time.
(function () {
  'use strict';

  var ADDRESS = 'ws://127.0.0.1:3000/';
  var STORE_KEY = 'remoteKey';  // what the TV gives once it is allowed
  var MINUTES_KEY = 'soundOnlyMinutes';
  var YELLOW = 405;
  var ANSWER_MS = 8000;
  var ALLOW_MS = 60000;         // while the TV's question is on screen
  var MESSAGE_MS = 8000;
  var STILL_MS = 1000;          // without a key or pointer movement
  var HELD_MS = 3000;           // a held key repeats; without that it was released
  var AGAIN_MS = 60000;         // after the TV could not be reached or refused
  var INPUTS = ['keydown', 'keyup', 'mousemove', 'mousedown', 'mouseup', 'wheel'];
  var PERMISSIONS = ['CONTROL_POWER', 'CONTROL_DISPLAY', 'CONTROL_TV_SCREEN', 'CONTROL_TV_STANBY'];
  var TEXT = {
    still: 'ستنطفئ الشاشة، اترك جهاز التحكم دون تحريك.',
    allow: 'اختر الموافقة في رسالة التلفاز للسماح بإطفاء الشاشة.',
    refused: 'لم يسمح التلفاز بإطفاء الشاشة.',
    failed: 'تعذر الاتصال بالتلفاز لإطفاء الشاشة.'
  };

  var button = document.getElementById('screen-off');
  var messageEl = document.getElementById('screen-off-message');
  var choices = Array.prototype.slice.call(document.querySelectorAll('#sound-only button'));
  var minutes = Number(localStorage.getItem(MINUTES_KEY)) || 0; // 0 is never
  var socket = null; // while a request is running
  var link = null;   // stays open, and tells when the picture goes off and on
  var linkAt = 0;    // when it was last tried
  var triedAt = 0;   // when the picture was last turned off without the button
  var offAt = 0;
  var onAt = 0;
  var timer = null;
  var messageTimer = null;
  var inputAt = Date.now();
  var held = false;  // a key or the pointer's button is down

  function say(text) {
    clearTimeout(messageTimer);
    messageEl.textContent = text;
    messageEl.hidden = !text;
    if (text && text !== TEXT.allow && text !== TEXT.still) { messageTimer = setTimeout(say, MESSAGE_MS, ''); }
  }

  function finish(text) {
    var old = socket;
    clearTimeout(timer);
    socket = null;
    if (old) { old.close(); }
    say(text);
  }

  function waitFor(ms) {
    clearTimeout(timer);
    timer = setTimeout(finish, ms, TEXT.failed);
  }

  function isStill() { return Date.now() - inputAt >= (held ? HELD_MS : STILL_MS); }

  // Any input turns the picture on again, even letting go of the OK that pressed
  // the button or a small movement of the pointer. So wait for those to end.
  function sendWhenStill() {
    clearTimeout(timer);
    if (!isStill()) {
      timer = setTimeout(sendWhenStill, 100);
      return;
    }
    waitFor(ANSWER_MS);
    socket.send(JSON.stringify({
      type: 'request', id: 'off', uri: 'ssap://com.webos.service.tvpower/power/turnOffScreen',
      payload: { standbyMode: 'active' }
    }));
  }

  function onReply(reply) {
    var payload = reply.payload || {};
    if (reply.type === 'error' || payload.returnValue === false) {
      console.warn('screen off: ' + JSON.stringify(reply));
      if (reply.id === 'register') { localStorage.removeItem(STORE_KEY); } // ask again next time
      finish(TEXT.refused);
    } else if (reply.type === 'registered') {
      localStorage.setItem(STORE_KEY, payload['client-key']);
      say(isStill() ? '' : TEXT.still);
      sendWhenStill();
    } else if (reply.id === 'register') {
      say(TEXT.allow); // the TV is asking the listener
      waitFor(ALLOW_MS);
    } else if (reply.id === 'off') {
      console.info('screen off: ' + JSON.stringify(payload));
      offAt = Date.now();
      finish('');
    }
  }

  function register(ws) {
    var payload = {
      forcePairing: false, pairingType: 'PROMPT',
      manifest: { manifestVersion: 1, permissions: PERMISSIONS }
    };
    var key = localStorage.getItem(STORE_KEY);
    if (key) { payload['client-key'] = key; }
    ws.send(JSON.stringify({ type: 'register', id: 'register', payload: payload }));
  }

  function turnOff() {
    if (socket) { return; }
    var mine = socket = new WebSocket(ADDRESS);
    say('');
    waitFor(ANSWER_MS);
    mine.onopen = function () { register(mine); };
    mine.onmessage = function (e) { if (socket === mine) { onReply(JSON.parse(e.data)); } };
    mine.onclose = mine.onerror = function () { if (socket === mine) { finish(TEXT.failed); } };
  }

  // ---- After a time without the remote ----

  function isOff() { return offAt > Math.max(inputAt, onAt); }

  // The remote's key that turns the picture on may not reach the app, so the TV
  // tells it. Without the listener's permission, only a choice in the settings
  // may open this, because the TV then asks for it.
  function openLink() {
    if (link) { return; }
    var mine = link = new WebSocket(ADDRESS);
    var state = '';
    linkAt = Date.now();
    mine.onopen = function () { register(mine); };
    mine.onmessage = function (e) {
      var reply = JSON.parse(e.data);
      var payload = reply.payload || {};
      if (reply.type === 'registered') {
        localStorage.setItem(STORE_KEY, payload['client-key']);
        if (messageEl.textContent === TEXT.allow) { say(''); }
        mine.send(JSON.stringify({ type: 'subscribe', id: 'state', uri: 'ssap://com.webos.service.tvpower/power/getPowerState' }));
      } else if (reply.id === 'register') {
        if (reply.type === 'error') { localStorage.removeItem(STORE_KEY); }
        say(reply.type === 'error' ? TEXT.refused : TEXT.allow);
      } else if (reply.id === 'state' && payload.state) {
        if (payload.state === 'Screen Off') { offAt = Date.now(); }
        if (payload.state === 'Active' && state && state !== 'Active') { onAt = Date.now(); }
        state = payload.state;
      }
    };
    mine.onclose = mine.onerror = function () { if (link === mine) { link = null; } };
  }

  function check() {
    var now = Date.now();
    if (!link && localStorage.getItem(STORE_KEY) && now - linkAt >= AGAIN_MS) { openLink(); }
    var isPlaying = document.getElementById('toggle').getAttribute('data-action') === 'stop';
    if (!minutes || !isPlaying || document.hidden || socket || isOff()) { return; }
    if (now - Math.max(inputAt, onAt) < minutes * 60000 || now - triedAt < AGAIN_MS) { return; }
    triedAt = now;
    turnOff();
  }

  function showChoice() {
    choices.forEach(function (btn) {
      btn.setAttribute('aria-checked', String(Number(btn.getAttribute('data-value')) === minutes));
    });
  }

  choices.forEach(function (btn) {
    btn.addEventListener('click', function () {
      minutes = Number(btn.getAttribute('data-value'));
      localStorage.setItem(MINUTES_KEY, String(minutes));
      showChoice();
      if (minutes) { openLink(); }
    });
  });
  // The TV was off or in another app meanwhile.
  document.addEventListener('visibilitychange', function () { onAt = Date.now(); });
  setInterval(check, 1000);
  showChoice();
  window.ScreenOff = { isOff: isOff };

  INPUTS.forEach(function (name) {
    document.addEventListener(name, function () {
      inputAt = Date.now();
      if (/down$/.test(name)) { held = true; }
      if (/up$/.test(name)) { held = false; }
    }, true);
  });
  button.addEventListener('click', turnOff);
  document.addEventListener('keydown', function (e) {
    if (e.keyCode === YELLOW && !e.repeat) { turnOff(); }
  });
}());
