// The moving light behind the home screen. It takes the colours of the selected
// button. Drawn small and stretched, because the TV's graphics chip is modest.
// Without WebGL, the page's own background stays.
(function () {
  'use strict';

  var WIDTH = 384;
  var HEIGHT = 216;
  var FRAME_MS = 32;      // about 30 pictures a second
  var FADE_MS = 500;      // how fast the colours change

  var VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
  // Four ribbons of light: sharp below, fading upwards, with rays in them.
  var FRAGMENT = [
    'precision mediump float;',
    'uniform float time; uniform vec2 size; uniform vec3 first; uniform vec3 second;',
    'float ribbon(vec2 uv, float n) {',
    '  float t = time * (0.10 + 0.025 * n);',
    '  float y = 0.42 + 0.13 * n + 0.13 * sin(uv.x * (2.0 + n * 0.7) + t * 2.1 + n * 1.9)',
    '    + 0.06 * sin(uv.x * (5.3 - n) - t * 3.0 + n);',
    '  float d = uv.y - y;',
    '  float light = d < 0.0 ? exp(d * 26.0) : exp(-d * (7.5 - n * 0.8));',
    '  float rays = 0.72 + 0.28 * sin(uv.x * 34.0 + 5.0 * sin(uv.x * 4.0 + t) + t * 6.0 + n * 2.0);',
    '  return light * mix(1.0, rays, smoothstep(0.0, 0.25, d));',
    '}',
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / size;',
    '  vec3 color = vec3(0.010, 0.008, 0.075) + vec3(0.02, 0.01, 0.10) * uv.y;',
    '  color += first * ribbon(uv, 0.0) * 0.62;',
    '  color += mix(first, second, 0.5 + 0.5 * sin(uv.x * 3.0 + time * 0.2)) * ribbon(uv, 1.0) * 0.55;',
    '  color += second * ribbon(uv, 2.0) * 0.60;',
    '  color += mix(second, first, uv.x) * ribbon(uv, 3.0) * 0.40;',
    '  color *= 0.35 + 0.65 * smoothstep(0.05, 0.75, uv.y);', // darker behind the apps
    '  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);',
    '  gl_FragColor = vec4(color + (grain - 0.5) / 128.0, 1.0);', // no visible steps
    '}'
  ].join('\n');

  var canvas = document.getElementById('aurora');
  var now = [0.10, 0.78, 1.0, 0.48, 0.17, 1.0]; // both colours, as shown
  var target = now.slice();
  var last = 0;

  function toNumbers(hex) {
    return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16) / 255; });
  }

  window.Aurora = {
    // Two colours such as #19c8ff
    tint: function (first, second) { target = toNumbers(first).concat(toNumbers(second)); }
  };

  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  var gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
  if (!gl) { canvas.hidden = true; return; }

  function shader(type, source) {
    var made = gl.createShader(type);
    gl.shaderSource(made, source);
    gl.compileShader(made);
    return made;
  }

  var program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { canvas.hidden = true; return; }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'p'));
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  function uniform(name) { return gl.getUniformLocation(program, name); }
  var time = uniform('time');
  var first = uniform('first');
  var second = uniform('second');
  gl.uniform2f(uniform('size'), WIDTH, HEIGHT);

  function draw(at) {
    requestAnimationFrame(draw); // the TV stops these while the app is not shown
    if (at - last < FRAME_MS - 4) { return; }
    var part = Math.min(1, (at - last) / FADE_MS * 2);
    last = at;
    now = now.map(function (value, i) { return value + (target[i] - value) * part; });
    gl.uniform1f(time, 20 + at / 1000 % 3600);
    gl.uniform3f(first, now[0], now[1], now[2]);
    gl.uniform3f(second, now[3], now[4], now[5]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(draw);
}());
