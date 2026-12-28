// Plays one channel at a time and reconnects when it stops. Used by Live TV and
// Playlists. With onEnded(), it can also play files, which have an end: these
// can be paused, and continue from the same place after a problem.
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
  var onEnded = null;
  var paused = false;
  var resumeAt = 0; // seconds into the file

  // The TV's own player handles the most formats, so it goes first there. HLS
  // can also use hls.js, because the TV's player hangs on some HLS streams. With
  // subtitles on, hls.js goes first.
  function canUseHlsJs() { return /\.m3u8?([?#]|$)/i.test(url) && window.Hls.isSupported(); }

  function useHlsJs() {
    if (!canUseHlsJs()) { return false; }
    return window.PalmServiceBridge ? (tries % 2 === 1) !== captions : true;
  }

  function isFile() { return !!onEnded && isFinite(video.duration) && video.duration > 0; }

  function unload() {
    if (isFile() && video.currentTime) { resumeAt = video.currentTime; }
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
    paused = false;
    lastTime = 0;
    startTime = 0;
    lastProgressAt = Date.now();
    if (useHlsJs()) {
      hls = new window.Hls({ liveDurationInfinity: true });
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
    unload();
    resumeAt = 0;
    url = address;
    restart();
  }

  function restart() {
    tries = 0;
    onState('connecting');
    start();
  }

  // Pauses a file, or continues it.
  function toggle() {
    if (!url || !lastTime || !isFile()) { return; }
    paused = !paused;
    if (paused) {
      video.pause();
    } else {
      lastProgressAt = Date.now();
      var started = video.play();
      if (started) { started.catch(function () {}); }
    }
    onState(paused ? 'paused' : 'playing');
  }

  function seek(seconds) {
    if (!url || !lastTime || !isFile()) { return; }
    lastProgressAt = Date.now();
    video.currentTime = Math.max(0, Math.min(video.currentTime + seconds, video.duration - 1));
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
  video.addEventListener('ended', function () {
    if (!isFile()) { retry(); return; }
    url = null;
    onState('ended');
    onEnded();
  });
  video.addEventListener('loadedmetadata', function () {
    if (resumeAt && isFile()) { video.currentTime = resumeAt; }
    resumeAt = 0;
  });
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
    if (url && !paused && !retryTimer && !document.hidden && Date.now() - lastProgressAt > STALL_MS) { retry(); }
  }, 1000);

  // Leaving the app stops the channel; returning reconnects.
  document.addEventListener('visibilitychange', function () {
    if (!url) { return; }
    if (document.hidden) { unload(); } else { restart(); }
  });

  window.Player = {
    play: play,
    stop: stop,
    useCaptions: useCaptions,
    toggle: toggle,
    seek: seek,
    isFile: isFile,
    onEnded: function (listener) { onEnded = listener; }, // a file has played to its end
    onState: function (listener) { onState = listener; }
  };
}());
