/*
 * CYCLE OF NOW — cycle background.
 * A WebGL band pattern runs through one 28-day cycle every 12 seconds.
 * Drives the phase bar, the logo rotation and the accent colour: the active phase
 * segment and the logo take the live accent the pattern is drawn with.
 */
(function () {
  'use strict';

  var COLORS = { plum: '#33152D', pink: '#F87CFE', orange: '#FF7345', green: '#86A73C', blue: '#8593FE' };
  var DAYS = 28;          // length of one cycle
  var BLEND = 2.5;        // days used to blend into a new phase (starts when the previous phase bar is full)
  var OFFSET = 5;         // shifts the "pulse" curve against the phases
  var DURATION = 15;      // seconds per cycle
  var PHASES = [
    { id: 'build', start: 0, end: 8, accent: COLORS.pink },
    { id: 'express', start: 8, end: 11, accent: COLORS.orange },
    { id: 'ground', start: 11, end: 23, accent: COLORS.green },
    { id: 'restore', start: 23, end: 28, accent: COLORS.blue }
  ];
  var PATTERN = { rows: 9, orient: 'v', style: 'irregular', offset: .02, seed: 101, rep: .84, gw: .32, gpos: .41, edge: .23, bleed: .05, gamt: .07, gsize: .02 };
  var MOTION = { flow: 1, sway: .08, pulse: .08, rows: { restore: 3, build: 3, express: 9, ground: 6 } };

  /* ---------- maths ---------- */

  var wrap = function (d) { return (d % DAYS + DAYS) % DAYS; };
  var gauss = function (d, centre, width) {
    var r = Math.abs(wrap(d) - centre);
    r = Math.min(r, DAYS - r);
    return Math.exp(-(r * r) / (2 * width * width));
  };
  var pulse = function (d) { return .12 + .82 * gauss(d + OFFSET, 12.8, 2) + .38 * gauss(d + OFFSET, 21, 3.4); };
  var phaseAt = function (d) {
    d = wrap(d);
    for (var i = 0; i < PHASES.length; i++) if (d >= PHASES[i].start && d < PHASES[i].end) return PHASES[i];
    return PHASES[0];
  };

  // cubic-bezier(.33, 0, .67, 1), solved by bisection
  function ease(x) {
    x = Math.max(0, Math.min(1, x));
    var bx = function (t) { return 3 * t * (1 - t) * (1 - t) * .33 + 3 * t * t * (1 - t) * .67 + t * t * t; };
    var by = function (t) { return 3 * t * t * (1 - t) + t * t * t; };
    var lo = 0, hi = 1, t = x;
    for (var i = 0; i < 24; i++) { t = (lo + hi) / 2; if (bx(t) < x) lo = t; else hi = t; }
    return by(t);
  }
  // ease with a small overshoot that settles at 1
  var SETTLE = .2, PEAK = .78;
  function overshoot(x) {
    x = Math.max(0, Math.min(1, x));
    return x < PEAK ? 1.025 * ease(x / PEAK) : 1.025 - SETTLE * .125 * ease((x - PEAK) / (1 - PEAK));
  }

  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var hexToRgb = function (hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  var lerpRgb = function (a, b, t) { return a.map(function (v, i) { return Math.max(0, Math.min(255, lerp(v, b[i], t))); }); };
  var rgb = function (c) { return 'rgb(' + c.map(Math.round).join(',') + ')'; };

  // value of `get(phase)` at day d. The transition starts the moment a phase begins, i.e. when
  // the previous phase bar is full, and runs into the new phase (never before the boundary).
  function blended(d, get, mix) {
    d = wrap(d);
    var cur = phaseAt(d), i = PHASES.indexOf(cur);
    var prev = PHASES[(i + PHASES.length - 1) % PHASES.length];
    var s = d - cur.start;                                     // days into the current phase
    var span = Math.min(2 * BLEND, .8 * (cur.end - cur.start)); // short phases (Express) still settle before they end
    if (s < span) return mix(get(prev), get(cur), overshoot(s / span));
    return get(cur);
  }

  var rowShift = function (rows) { return Math.round(rows) % 2 * .5; };

  function frameState(d) {
    var r = wrap(d) / DAYS, sway = Math.sin(2 * Math.PI * r);
    return {
      accent: blended(d, function (p) { return hexToRgb(p.accent); }, lerpRgb),
      pat: Object.assign({}, PATTERN, {
        rows: blended(d, function (p) { return MOTION.rows[p.id]; }, lerp),
        shift: blended(d, function (p) { return rowShift(MOTION.rows[p.id]); }, lerp),
        gpos: PATTERN.gpos + MOTION.flow * r,
        offset: PATTERN.offset + MOTION.sway * sway,
        gw: Math.max(.05, Math.min(.95, PATTERN.gw + MOTION.pulse * (pulse(d) - .4)))
      })
    };
  }

  /* ---------- WebGL ---------- */

  var FRAG = [
    'precision highp float;',
    'uniform vec2 uRes, uOrig, uTile; uniform float uShift, uRows, uOrient, uIrr, uOffset, uSeed, uRep, uWidth, uPos, uEdge, uBleed, uGrain, uGSize, uTime;',
    'uniform vec3 uC0, uC1;',
    'float h1(float n){ return fract(sin(n*127.1 + uSeed*311.7) * 43758.5453); }',
    'float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed*1.7) * 43758.5453); }',
    'float vn(float x){ float i = floor(x), f = fract(x); f = f*f*(3.0 - 2.0*f); return mix(h1(i), h1(i + 1.0), f); }',
    'float band(float i, float a){',
    '  float ph = uPos + uOffset*i + uIrr*(h1(i) - 0.5)*0.6 + uTime*(0.05 + 0.04*h1(i + 40.0));',
    '  float rep = uRep * (1.0 + uIrr*(h1(i + 30.0) - 0.5)*0.35);',
    '  float w = clamp(uWidth * (1.0 + uIrr*(h1(i + 20.0) - 0.5)*0.7), 0.02, 0.98);',
    '  float d = abs(fract(a*rep + ph) - 0.5);',
    '  float e = max(uEdge, 0.002);',
    '  return 1.0 - smoothstep(w*0.5 - e*0.6, w*0.5 + e*0.6, d);',
    '}',
    'vec2 field(float R, float across, float along){',
    '  float cx = (across - 0.5)*R + uShift + 3.0;',
    '  float i = floor(cx), f = fract(cx), b = clamp(uBleed*2.5, 0.0, 0.5);',
    '  float v = band(i, along);',
    '  if (b > 0.0){',
    '    v = mix(v, band(i - 1.0, along), 0.5*(1.0 - smoothstep(0.0, b, f)));',
    '    v = mix(v, band(i + 1.0, along), 0.5*smoothstep(1.0 - b, 1.0, f));',
    '  }',
    '  v += (vn(cx*16.0 + i*3.0) - 0.5)*0.06*(1.0 - abs(v*2.0 - 1.0))*uIrr;',
    '  return vec2(v, 1.0 + uIrr*(h1(i + 60.0) - 0.5)*0.08);',
    '}',
    'void main(){',
    '  vec2 p = vec2(uOrig.x + gl_FragCoord.x, uOrig.y + uTile.y - gl_FragCoord.y);',
    '  float L = uOrient < 0.5 ? uRes.x : uRes.y;',
    '  float across = (uOrient < 0.5 ? p.x : p.y) / L, along = (uOrient < 0.5 ? p.y : p.x) / L;',
    '  vec2 vt = field(max(uRows, 1.0), across, along);',
    '  float v = vt.x;',
    '  float gs = (1.0 + uGSize*4.0) * max(L/1080.0, 0.25);',
    '  float g = h2(floor(p/gs)) - 0.5;',
    '  float k = 4.0*v*(1.0 - v);',
    '  v = clamp(v + g*uGrain*0.9*(0.15 + 0.85*k), 0.0, 1.0);',
    '  gl_FragColor = vec4(mix(uC0*vt.y, uC1, v), 1.0);',
    '}'
  ].join('\n');
  var VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }';
  var UNIFORMS = ['uRes', 'uOrig', 'uTile', 'uShift', 'uRows', 'uOrient', 'uIrr', 'uOffset', 'uSeed', 'uRep', 'uWidth', 'uPos', 'uEdge', 'uBleed', 'uGrain', 'uGSize', 'uTime', 'uC0', 'uC1'];

  function createGL(canvas) {
    var gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    if (!gl) return null;
    var compile = function (type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    var prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var U = {};
    UNIFORMS.forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    return { gl: gl, U: U };
  }

  /* ---------- page ---------- */

  function init() {
    var canvas = document.querySelector('.stage__canvas canvas');
    var fills = Array.prototype.slice.call(document.querySelectorAll('.phases__fill'));
    var names = Array.prototype.slice.call(document.querySelectorAll('.phases__name'));
    var logo = document.querySelector('.hero__mark');
    var turnEl = document.querySelector('.mark-turn');
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!canvas) return;

    var turns = 0;          // logo quarter turns, one per phase change
    var seenFirst = false;
    var lastPhase = null;
    var lastIndex = -1;
    var lastTint = null;

    function paintChrome(index, progress, accent) {
      var tint = accent ? rgb(accent) : '';
      fills.forEach(function (el, i) {
        var s = i < index ? 1 : i === index ? Math.min(1, Math.max(0, progress)) : 0;
        el.style.transform = 'scaleX(' + s + ')';
        el.style.backgroundColor = i === index ? tint : '';
      });
      if (index !== lastIndex) {
        lastIndex = index;
        names.forEach(function (el, i) { el.toggleAttribute('aria-current', i === index); });
      }
      // only touch the logo when its colour actually changes (each change repaints it)
      if (logo && tint !== lastTint) { lastTint = tint; logo.style.color = tint; }
    }

    function onPhase() {
      if (!seenFirst) { seenFirst = true; return; }
      turns += 1;
      turnLogo(turns);
    }

    // Quarter turn with the brand bounce: Easy Ease to 102.5 % (92.25°) at 78 % of the time, then
    // Easy Ease back. Two plain Easy Ease segments instead of one overshooting cubic-bezier: Safari
    // only hands curves within 0–1 to Core Animation; an overshooting curve stutters on the main thread.
    var EASY = 'cubic-bezier(.33, 0, .67, 1)', TURN_MS = 1100;
    function turnLogo(n) {
      if (!turnEl) return;
      var to = n * 90, from = to - 90;
      turnEl.style.transform = 'rotate(' + to + 'deg)';      // resting state once the animation ends
      if (still || !turnEl.animate) return;
      turnEl.animate([
        { transform: 'rotate(' + from + 'deg)', easing: EASY },
        { transform: 'rotate(' + (from + 92.25) + 'deg)', offset: .78, easing: EASY },
        { transform: 'rotate(' + to + 'deg)' }
      ], { duration: TURN_MS });
    }

    var ctx = null;
    try { ctx = createGL(canvas); } catch (e) { console.warn('Pattern shader unavailable:', e); }
    if (!ctx) { canvas.parentNode.style.background = COLORS.plum; return; }

    var gl = ctx.gl, U = ctx.U;
    var plum = hexToRgb(COLORS.plum).map(function (v) { return v / 255; });
    var speed = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? .35 : 1;
    var day = 0, lastTime = 0;

    function resize() {
      // The pattern is soft and its grain scales with the canvas, so 1.5× looks the same as 3×
      // on a phone while drawing far fewer pixels per frame.
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    }

    function draw() {
      var st = frameState(day), p = st.pat, w = canvas.width, h = canvas.height;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(U.uRes, w, h);
      gl.uniform2f(U.uOrig, 0, 0);
      gl.uniform2f(U.uTile, w, h);
      gl.uniform1f(U.uRows, p.rows);
      gl.uniform1f(U.uShift, p.shift);
      gl.uniform1f(U.uOrient, p.orient === 'h' ? 1 : 0);
      gl.uniform1f(U.uIrr, p.style === 'regular' ? 0 : 1);
      gl.uniform1f(U.uOffset, p.offset);
      gl.uniform1f(U.uSeed, (p.seed | 0) % 1000);
      gl.uniform1f(U.uRep, p.rep);
      gl.uniform1f(U.uWidth, p.gw);
      gl.uniform1f(U.uPos, p.gpos);
      gl.uniform1f(U.uEdge, p.edge);
      gl.uniform1f(U.uBleed, p.bleed);
      gl.uniform1f(U.uGrain, p.gamt);
      gl.uniform1f(U.uGSize, p.gsize);
      gl.uniform1f(U.uTime, 0);
      gl.uniform3fv(U.uC0, plum);
      gl.uniform3fv(U.uC1, st.accent.map(function (v) { return v / 255; }));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      var phase = phaseAt(day);
      var progress = (wrap(day) - phase.start) / (phase.end - phase.start);
      paintChrome(PHASES.indexOf(phase), progress, st.accent);
      if (phase.id !== lastPhase) { lastPhase = phase.id; onPhase(); }
    }

    function tick(t) {
      if (lastTime) day = wrap(day + (t - lastTime) / 1000 / DURATION * DAYS * speed);
      lastTime = t;
      draw();
      requestAnimationFrame(tick);
    }

    new ResizeObserver(function () { resize(); draw(); }).observe(canvas);
    resize();
    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
