// The home screen: one button for each mode. The remote's Back button returns
// here from a mode, because each mode is a page of its own.
(function () {
  'use strict';

  var MESSAGE_MS = 3000;
  var KEY = { LEFT: 37, RIGHT: 39 };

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
        showMessage(btn.textContent.trim() + ' is coming soon');
      }
    });
    // Magic Remote pointer: hovering moves the focus too.
    btn.addEventListener('mouseenter', function () { btn.focus(); });
  });

  document.addEventListener('keydown', function (e) {
    if (e.keyCode !== KEY.LEFT && e.keyCode !== KEY.RIGHT) { return; }
    e.preventDefault();
    var index = buttons.indexOf(document.activeElement); // -1 if none has the focus
    var next = index < 0 ? 0 : index + (e.keyCode === KEY.RIGHT ? 1 : -1);
    buttons[Math.max(0, Math.min(next, buttons.length - 1))].focus();
  });

  buttons[0].focus();
}());
