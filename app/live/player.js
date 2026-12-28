// Plays one channel at a time and reconnects when it stops.
(function () {
  'use strict';

  var STALL_MS = 15000;     // no progress for this long: try again
  var RETRY_MS = 1500;
  var MAX_TRIES = 4;
  var STEADY_SECONDS = 10;  // after playing this long, the tries start over

  var video = document.getElementById('player');
  var url = null;
  var hls = null;
  var captions = false; // only hls.js can read the subtitles
  var tries = 0;
  var retryTimer = null;
  var lastTime = 0;
  var startTime = 0;
  var lastProgressAt = 0;
  var onState = function () {};

  // The TV's own player handles the most formats, so it goes first there. HLS
  // can also use hls.js, because the TV's player hangs on some HLS streams. With
  // subtitles on, hls.js goes first.
  function canUseHlsJs() { return /\.m3u8?([?#]|$)/i.test(url) && window.Hls.isSupported(); }

  function useHlsJs() {
    if (!canUseHlsJs()) { return false; }
    return window.PalmServiceBridge ? (tries % 2 === 1) !== captions : true;
  }

  function unload() {
    clearTimeout(retryTimer);
    retryTimer = null;
    if (hls) { hls.destroy(); hls = null; }
    video.pause();
    video.removeAttribute('src');
    video.load();
    // Text tracks cannot be removed, and must not keep the last channel's subtitles.
    Array.prototype.forEach.call(video.textTracks, function (track) {
      track.mode = 'hidden';
      while (track.cues && track.cues.length) { track.removeCue(track.cues[0]); }
    });
  }

  function start() {
    unload();
    lastTime = 0;
    startTime = 0;
    lastProgressAt = Date.now();
    if (useHlsJs()) {
      hls = new window.Hls();
      hls.on(window.Hls.Events.ERROR, function (event, data) { if (data.fatal) { retry(); } });
      hls.loadSource(url);
      hls.attachMedia(video);
    } else {
      video.src = url;
    }
    var started = video.play();
    // Real failures arrive through the error event or the stall check.
    if (started) { started.catch(function () {}); }
  }

  function retry() {
    if (!url || retryTimer) { return; }
    tries += 1;
    unload();
    if (tries >= MAX_TRIES) {
      url = null;
      onState('failed');
      return;
    }
    onState('connecting');
    retryTimer = setTimeout(start, RETRY_MS);
  }

  function play(address) {
    url = address;
    tries = 0;
    onState('connecting');
    start();
  }

  // Turning them off keeps the player in use, so that the picture is not interrupted.
  function useCaptions(on) {
    captions = on;
    if (on && url && !hls && canUseHlsJs()) { play(url); }
  }

  function stop() {
    url = null;
    unload();
  }

  video.addEventListener('error', function () { if (video.getAttribute('src')) { retry(); } });
  video.addEventListener('ended', retry);
  video.addEventListener('timeupdate', function () {
    if (!url || retryTimer || video.currentTime === lastTime) { return; }
    if (!lastTime) {
      startTime = video.currentTime;
      onState('playing');
    }
    lastTime = video.currentTime;
    lastProgressAt = Date.now();
    if (lastTime - startTime > STEADY_SECONDS) { tries = 0; }
  });
  setInterval(function () {
    if (url && !retryTimer && !document.hidden && Date.now() - lastProgressAt > STALL_MS) { retry(); }
  }, 1000);

  // Leaving the app stops the channel; returning reconnects.
  document.addEventListener('visibilitychange', function () {
    if (!url) { return; }
    if (document.hidden) { unload(); } else { play(url); }
  });

  window.Player = {
    play: play,
    stop: stop,
    useCaptions: useCaptions,
    onState: function (listener) { onState = listener; }
  };
}());
