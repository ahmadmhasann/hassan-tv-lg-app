// The home screen: one button for each mode. Each mode is a page of its
// own, with a button that returns here. The remote's Back button leaves the app.
(function () {
  'use strict';

  var MESSAGE_MS = 3000;
  var KEY = { LEFT: 37, RIGHT: 39, BACK: 461, ONE: 49 };

  var buttons = Array.prototype.slice.call(document.querySelectorAll('nav button'));
  var messageEl = document.getElementById('message');
  var messageTimer = null;

  function showMessage(text) {
    clearTimeout(messageTimer);
    messageEl.textContent = text;
    messageTimer = setTimeout(function () { messageEl.textContent = ''; }, MESSAGE_MS);
  }

  buttons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var page = btn.getAttribute('data-page');
      if (page) {
        location.href = page;
      } else {
        showMessage(btn.querySelector('.name').textContent + ' is coming soon');
      }
    });
    // Magic Remote pointer: hovering moves the focus too.
    btn.addEventListener('mouseenter', function () { btn.focus(); });
  });

  document.addEventListener('keydown', function (e) {
    // appinfo.json turns off the TV's own Back handling, so pass it on here.
    if (e.keyCode === KEY.BACK) {
      var tv = window.webOSSystem || window.PalmSystem;
      if (tv && tv.platformBack && !e.repeat) { tv.platformBack(); }
      return;
    }
    // The number buttons open the modes in order, as shown on the buttons.
    var numbered = buttons[e.keyCode - KEY.ONE];
    if (numbered) {
      if (!e.repeat) { numbered.focus(); numbered.click(); }
      return;
    }
    if (e.keyCode !== KEY.LEFT && e.keyCode !== KEY.RIGHT) { return; }
    e.preventDefault();
    var index = buttons.indexOf(document.activeElement); // -1 if none has the focus
    var next = index < 0 ? 0 : index + (e.keyCode === KEY.RIGHT ? 1 : -1);
    buttons[Math.max(0, Math.min(next, buttons.length - 1))].focus();
  });

  buttons[0].focus();
}());
