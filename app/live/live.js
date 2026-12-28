// Live TV: an empty screen for now.
(function () {
  'use strict';

  var RED = 403;
  var homeBtn = document.getElementById('home');

  function goHome() { location.replace('../index.html'); }

  homeBtn.addEventListener('click', goHome);
  homeBtn.addEventListener('mouseenter', function () { homeBtn.focus(); });

  document.addEventListener('keydown', function (e) {
    if (e.keyCode === RED) { goHome(); }
  });

  homeBtn.focus();
}());
