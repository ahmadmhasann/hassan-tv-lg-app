// Shows the subtitles that a channel sends. The TV's own player does not give
// them to the app, so with subtitles on, player.js uses hls.js, which reads them
// into the video's text tracks.
(function () {
  'use strict';

  var STORE_KEY = 'liveCaptions';
  var TICK_MS = 200;
  var NONE_MS = 20000;  // playing this long without any: say so
  var NOTE_MS = 4000;

  var video = document.getElementById('player');
  var textEl = document.getElementById('captions');
  var noteEl = document.getElementById('captions-note');
  var stateEl = document.getElementById('banner-captions');

  var on = localStorage.getItem(STORE_KEY) === 'on';
  var playingSince = 0; // 0 while not playing
  var found = false;    // this channel has sent some
  var shown = '';
  var noteTimer = null;

  function note(text) {
    noteEl.textContent = text;
    noteEl.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { noteEl.hidden = true; }, NOTE_MS);
  }

  // The lines to show now, from the first track that has any subtitles.
  function currentLines() {
    var tracks = Array.prototype.slice.call(video.textTracks);
    tracks.forEach(function (track) { if (track.mode !== 'hidden') { track.mode = 'hidden'; } });
    var track = tracks.filter(function (t) { return t.cues && t.cues.length; })[0];
    if (!track) { return []; }
    found = true;
    return Array.prototype.slice.call(track.activeCues || []).sort(function (a, b) {
      return (Number(a.line) || 0) - (Number(b.line) || 0) || a.startTime - b.startTime;
    }).map(function (cue) {
      return cue.text.replace(/<[^>]*>/g, '').trim();
    }).filter(function (line, i, lines) { return line && line !== lines[i - 1]; });
  }

  function show(lines) {
    var text = lines.join('\n');
    if (text === shown) { return; }
    shown = text;
    textEl.textContent = '';
    lines.forEach(function (line) {
      var row = document.createElement('p');
      var span = document.createElement('span');
      span.dir = 'auto';
      span.textContent = line;
      row.appendChild(span);
      textEl.appendChild(row);
    });
  }

  function tick() {
    if (!on || !playingSince) { return; }
    show(currentLines());
    if (!found && Date.now() - playingSince > NONE_MS) {
      found = true; // say it once
      note('No subtitles on this channel');
    }
  }

  function render() { stateEl.textContent = on ? 'Subtitles on' : 'Subtitles off'; }

  function toggle() {
    on = !on;
    localStorage.setItem(STORE_KEY, on ? 'on' : 'off');
    found = false;
    if (playingSince) { playingSince = Date.now(); }
    show([]);
    render();
    note(on ? 'Subtitles on' : 'Subtitles off');
    window.Player.useCaptions(on);
  }

  // Told by live.js when the channel connects, plays or fails.
  function onState(state) {
    playingSince = state === 'playing' ? Date.now() : 0;
    found = false;
    show([]);
  }

  render();
  window.Player.useCaptions(on);
  setInterval(tick, TICK_MS);

  window.Captions = { toggle: toggle, onState: onState };
}());
