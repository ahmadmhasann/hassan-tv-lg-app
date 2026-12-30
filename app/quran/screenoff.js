// The button that turns the TV's picture off while the sound goes on. Apps may
// not ask the TV for this directly, so it goes through the TV's connection for
// remote-control apps. The TV asks the listener to allow that the first time.
(function () {
  'use strict';

  var ADDRESS = 'ws://127.0.0.1:3000/';
  var STORE_KEY = 'remoteKey';  // what the TV gives once it is allowed
  var YELLOW = 405;
  var ANSWER_MS = 8000;
  var ALLOW_MS = 60000;         // while the TV's question is on screen
  var MESSAGE_MS = 8000;
  var STILL_MS = 1000;          // without a key or pointer movement
  var HELD_MS = 3000;           // a held key repeats; without that it was released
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
  var socket = null; // while a request is running
  var timer = null;
  var messageTimer = null;
  var inputAt = 0;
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

  // Any input turns the picture on again, even letting go of the OK that pressed
  // the button or a small movement of the pointer. So wait for those to end.
  function sendWhenStill() {
    var quiet = Date.now() - inputAt;
    clearTimeout(timer);
    if (quiet < (held ? HELD_MS : STILL_MS)) {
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
      say(TEXT.still);
      sendWhenStill();
    } else if (reply.id === 'register') {
      say(TEXT.allow); // the TV is asking the listener
      waitFor(ALLOW_MS);
    } else if (reply.id === 'off') {
      console.info('screen off: ' + JSON.stringify(payload));
      finish('');
    }
  }

  function turnOff() {
    if (socket) { return; }
    var mine = socket = new WebSocket(ADDRESS);
    say('');
    waitFor(ANSWER_MS);
    mine.onopen = function () {
      var payload = {
        forcePairing: false, pairingType: 'PROMPT',
        manifest: { manifestVersion: 1, permissions: PERMISSIONS }
      };
      var key = localStorage.getItem(STORE_KEY);
      if (key) { payload['client-key'] = key; }
      mine.send(JSON.stringify({ type: 'register', id: 'register', payload: payload }));
    };
    mine.onmessage = function (e) { if (socket === mine) { onReply(JSON.parse(e.data)); } };
    mine.onclose = mine.onerror = function () { if (socket === mine) { finish(TEXT.failed); } };
  }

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
