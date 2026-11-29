/* ==========================================================================
   THE COAST BY RAD — cinematic 3D scroll journey (v2)
   Real Three.js scene: perspective camera flying down -Z through 18 photographs placed at
   different depths on one straight path, with a calm atmospheric background,
   choreographed with GSAP + ScrollTrigger. Starts only after the original homepage hero.

   Modes
     immersive : full WebGL journey (sticky stage, ~1500vh scroll runway on desktop)
     static    : reduced-motion, no WebGL, blocked libraries or old browsers
                 -> calm stacked editorial layout with the same photos & copy
   URL switches for testing:  ?journey=static   ?journey=immersive
   ========================================================================== */
(function () {
  'use strict';

  var root = document.getElementById('journey');
  if (!root) return;

  var stage = document.getElementById('journeyStage');
  var canvas = document.getElementById('journeyCanvas');
  var IMG = window.COAST_IMAGES || {};
  var query = new URLSearchParams(location.search).get('journey');
  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var narrowMq = window.matchMedia('(max-width: 800px)');
  var coarseMq = window.matchMedia('(pointer: coarse)');

  /* ------------------------------------------------------------------ */
  /*  Capability checks                                                  */
  /* ------------------------------------------------------------------ */
  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  }
  function canRun() {
    if (query === 'static') return false;
    // browsers block WebGL textures (and fonts) from file:// pages -> use the static layout when double-clicked
    if (location.protocol === 'file:') return false;
    if (reduceMq.matches) return false;
    if (!window.THREE || !window.gsap || !window.ScrollTrigger) return false;
    if (!(window.CSS && CSS.supports && CSS.supports('overflow-x', 'clip'))) return false;
    return hasWebGL();
  }

  /* ------------------------------------------------------------------ */
  /*  Story data                                                         */
  /*  The camera travels along -z; s = distance travelled.               */
  /*  Chapter boundaries control the atmosphere and on-screen copy.      */
  /* ------------------------------------------------------------------ */
  var END = 302;
  var GATES = [12, 50, 110, 166, 230, 268];
  var CHAPTERS = [
    { s0: 0,   s1: 50  },   // 01 Arrival
    { s0: 50,  s1: 110 },   // 02 The Property
    { s0: 110, s1: 166 },   // 03 The Stay      (hero card: Stay)
    { s0: 166, s1: 230 },   // 04 The Café      (hero card: Café)
    { s0: 230, s1: 268 },   // 05 The Events    (hero card: Events)
    { s0: 268, s1: END }    // 06 The Coast
  ];
  // [top, bottom] sky/sea colours per chapter — each chapter has its own atmosphere
  var PALETTE = [
    ['#0a2733', '#2a6670'],   // arrival: first light over teal water
    ['#0b3a4a', '#2f8a8c'],   // property: clear daylight, turquoise
    ['#14303a', '#4d7f80'],   // stay: calm sea-teal (hero card accent: sea)
    ['#2a1d18', '#b8714a'],   // café: warm golden coral (hero card accent: coral)
    ['#0c2438', '#24506a'],   // events: early-evening blue
    ['#1a1030', '#c4693f']    // coast: sunset
  ];
  var GLOW   = ['#f0d9a8', '#8fd0cb', '#9fcfc9', '#f2b27e', '#e6c997', '#ff9a5a'];
  // accent colour per chapter. Stay / Café / Events reuse the hero cards' bottom-border colours
  var ACCENT = ['#e6c997', '#8fc3c0', '#8fc3c0', '#e29a7b', '#e6c997', '#f2b27e'];
  // when each chapter's copy arrives / leaves (in s)
  var TEXT_IN = [[6, 12], [51, 56], [111, 116], [167, 172], [231, 236], [269, 274]];
  var TEXT_OUT = [[34, 42], [96, 103], [152, 159], [214, 221], [254, 261], null];

  // key, s (depth), width, hero(1)
  var SHOTS = [
    // 01 ARRIVAL
    ['sign-sea',        15, 7.6, 1],
    ['sea-terrace',     32, 5.8, 0],
    ['terrace-gold',    48, 5.6, 0],
    // 02 THE PROPERTY
    ['house-pool',      64, 7.8, 1],
    ['pool-lounge',     81, 4.4, 0],
    ['pool-sunset',     98, 4.4, 0],
    // 03 THE STAY
    ['room-blue',      115, 7.6, 1],
    ['room-suite',     132, 6.2, 0],
    ['room-bed',       149, 6.0, 0],
    // 04 THE CAFÉ
    ['cafe-glass',     167, 7.8, 1],
    ['coffee-camera',  184, 6.0, 0],
    ['drink-red',      201, 3.9, 0],
    ['pasta-sea',      218, 4.2, 0],
    // 05 THE EVENTS
    ['hall-chandelier',235, 5.6, 1],
    ['hall-wide',      252, 7.0, 0],
    // 06 THE COAST
    ['night-terrace',  269, 7.4, 1],
    ['gate-dusk',      287, 5.8, 0],
    ['sign-dusk',      312, 8.6, 1]
  ];
  var HERO_S = [15, 64, 115, 167, 235, 269];

  /* pacing: p (0..1 scroll) <-> s (distance). The camera decelerates into every photograph
     (strongly for each chapter's hero) so each picture can be appreciated, then glides on. */
  var WELLS = [[3, 0.55]];
  SHOTS.forEach(function (d) { WELLS.push([d[1] - 15, 0.82]); });
  WELLS.push([END - 1, 0.7]);
  var TAB_N = 2000, S_TAB = [], P_TAB = [];
  (function buildPacing() {
    var acc = 0, prev = 0, i, s, v, k;
    for (i = 0; i <= TAB_N; i++) {
      s = END * i / TAB_N;
      v = 1;
      for (k = 0; k < WELLS.length; k++) v -= WELLS[k][1] * Math.exp(-Math.pow((s - WELLS[k][0]) / 8.0, 2));
      v = Math.max(.2, v);
      if (i > 0) acc += (s - prev) / v;
      prev = s; S_TAB.push(s); P_TAB.push(acc);
    }
    for (i = 0; i <= TAB_N; i++) P_TAB[i] /= acc;
  })();
  function lookup(xs, ys, x) {
    var lo = 0, hi = xs.length - 1, mid;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[hi]) return ys[hi];
    while (hi - lo > 1) { mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
    var t = (x - xs[lo]) / (xs[hi] - xs[lo]);
    return ys[lo] + (ys[hi] - ys[lo]) * t;
  }
  function pToS(p) { return lookup(P_TAB, S_TAB, p); }
  function sToP(s) { return lookup(S_TAB, P_TAB, s); }

  /* ------------------------------------------------------------------ */
  /*  Shaders                                                            */
  /* ------------------------------------------------------------------ */
  var PHOTO_VS = [
    'varying vec2 vUv; varying float vViewZ;',
    'void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vViewZ = -mv.z; gl_Position = projectionMatrix*mv; }'
  ].join('\n');

  var PHOTO_FS = [
    'uniform sampler2D uMap; uniform float uHasMap, uAspect, uVis, uFade, uOpacity, uBrightness;',
    'uniform vec3 uFogColor, uGrade; uniform float uFogNear, uFogFar;',
    'varying vec2 vUv; varying float vViewZ;',
    'float sdBox(vec2 p, vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }',
    'void main(){',
    '  vec2 p = (vUv-.5)*vec2(uAspect,1.);',
    '  float r=.012; float d = sdBox(p, vec2(uAspect*.5-r,.5-r)) - r;',
    '  float shape = 1.-smoothstep(-.003,.003,d);',
    '  float border = smoothstep(-.02,-.008,d);',
    '  float f = vUv.y;',
    '  float x = uVis*1.25-.1;',
    '  float rv = smoothstep(f-.05,f+.07,x);',
    '  float band = smoothstep(f-.05,f,x)*(1.-smoothstep(f,f+.07,x));',
    '  float ex = 1.-uFade;',
    '  vec3 col = uHasMap>.5 ? texture2D(uMap,vUv).rgb : uFogColor;',
    '  col *= uGrade*uBrightness;',
    '  col *= 1.-.3*smoothstep(.25,.85,length(vUv-.5));',
    /* atmospheric perspective: distance pushes the photo into the fog */
    '  float fogA = smoothstep(uFogNear,uFogFar,vViewZ);',
    '  float lum = dot(col,vec3(.299,.587,.114));',
    '  col = mix(col, vec3(lum), fogA*.35);',
    '  col = mix(col, uFogColor, fogA*.84);',
    '  col += vec3(1.,.82,.52)*band*.32;',
    '  col = mix(col, vec3(.87,.76,.57), border);',
    '  gl_FragColor = vec4(col, shape*rv*ex*uOpacity);',
    '  #include <colorspace_fragment>',
    '}'
  ].join('\n');

  var PHOTO_BACKDROP_FS = [
    'uniform sampler2D uMap; uniform float uBlur, uOpacity;',
    'varying vec2 vUv;',
    'void main(){',
    '  vec2 b=vec2(uBlur);',
    '  vec3 c=texture2D(uMap,vUv).rgb*.25;',
    '  c+=(texture2D(uMap,vUv+vec2(b.x,0.)).rgb+texture2D(uMap,vUv-vec2(b.x,0.)).rgb',
    '     +texture2D(uMap,vUv+vec2(0.,b.y)).rgb+texture2D(uMap,vUv-vec2(0.,b.y)).rgb)*.125;',
    '  c+=(texture2D(uMap,vUv+b).rgb+texture2D(uMap,vUv-b).rgb',
    '     +texture2D(uMap,vUv+vec2(b.x,-b.y)).rgb+texture2D(uMap,vUv+vec2(-b.x,b.y)).rgb)*.0625;',
    '  float edge=min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y));',
    '  float alpha=smoothstep(0.,.1,edge)*uOpacity;',
    '  gl_FragColor=vec4(c*.98,alpha);',
    '  #include <colorspace_fragment>',
    '}'
  ].join('\n');

  var BG_VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,.9999,1.); }';
  var BG_FS = [
    'uniform vec3 uTop, uBottom, uGlowColor; uniform float uTime, uGlowAmt; uniform vec2 uRes, uCenter; varying vec2 vUv;',
    'float h(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }',
    'void main(){',
    '  vec3 c = mix(uBottom,uTop,smoothstep(0.,1.,vUv.y));',
    '  float hz = exp(-pow((vUv.y-.42)/.17,2.));',                       // soft horizon band
    '  c += uGlowColor*hz*.15;',
    '  float g = pow(max(0.,1.-length((vUv-vec2(uCenter.x,.52))*vec2(1.2,1.6))),2.);',
    '  c += uGlowColor*g*uGlowAmt;',
    '  vec2 q = vUv-vec2(uCenter.x+.16,1.18); float ang = atan(q.x,-q.y);',   // faint light shafts
    '  float rays = pow(max(0.,sin(ang*9.+1.3+uTime*.03)*.5+.5),5.)*smoothstep(1.5,.2,length(q));',
    '  c += uGlowColor*rays*.05;',
    '  c += (h(vUv*uRes+fract(uTime)*91.)-.5)*.014;',                  // fine film grain
    '  gl_FragColor=vec4(c,1.);',
    '#include <colorspace_fragment>',
    '}'
  ].join('\n');

  /* ------------------------------------------------------------------ */
  /*  Engine                                                             */
  /* ------------------------------------------------------------------ */
  var THREE_, renderer, scene, camera, clock;
  var bgMat, shots = [], shift = { x: 0, y: 0 };
  var tl = null, handoff = null, rafId = 0, running = false, visible = false;
  var state = { p: 0 };
  var fogUniform;
  var enabled = false, quality = { dpr: 1, lay: 1, ws: 1, mobile: false };
  var loader, cfg = { loadAhead: 92, keep: 125, tex: 'lg' };
  var frameTimes = [], lastT = 0, adaptDone = false, chapterEls = [], railEls = [];
  var progressEl = document.getElementById('journeyProgress');
  var loadingEl = document.getElementById('journeyLoading');
  var curChapter = -1;

  function col(hex) { return new THREE_.Color(hex); }

  function setupQuality() {
    var mobile = narrowMq.matches || coarseMq.matches;
    quality.mobile = mobile;
    cfg.tex = (mobile || window.innerWidth < 1100) ? 'sm' : 'lg';
    quality.dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
    root.style.setProperty('--journey-height', mobile ? '1150vh' : (window.innerWidth < 1100 ? '1300vh' : '1500vh'));
  }

  function init() {
    THREE_ = window.THREE;
    clock = new THREE_.Clock();
    renderer = new THREE_.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE_.SRGBColorSpace;
    renderer.setClearColor(0x06151c, 1);
    scene = new THREE_.Scene();
    camera = new THREE_.PerspectiveCamera(46, 16 / 9, 0.1, 140);
    loader = new THREE_.TextureLoader();
    fogUniform = { value: col('#102f3a') };

    /* background: gradient + glow + film grain on a full-screen triangle */
    var bgGeo = new THREE_.PlaneGeometry(2, 2);
    bgMat = new THREE_.ShaderMaterial({
      vertexShader: BG_VS, fragmentShader: BG_FS, depthTest: false, depthWrite: false,
      uniforms: { uTop: { value: col(PALETTE[0][0]) }, uBottom: { value: col(PALETTE[0][1]) },
        uGlowColor: { value: col(GLOW[0]) }, uGlowAmt: { value: .12 }, uTime: { value: 0 }, uRes: { value: new THREE_.Vector2(1, 1) }, uCenter: { value: new THREE_.Vector2(.5, .5) } }
    });
    var bg = new THREE_.Mesh(bgGeo, bgMat); bg.frustumCulled = false; bg.renderOrder = -100; scene.add(bg);

    /* photographs */
    SHOTS.forEach(function (d, i) { buildShot(d, i); });

    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); fallback(); });
    resize();
  }

  function buildShot(d, i) {
    var key = d[0], ar = IMG[key] || 1.5, w = d[2] * (ar < 1 ? 1.35 : 1), h = w / ar;
    var group = new THREE_.Group();
    var backdropUniforms = {
      uMap: { value: null }, uBlur: { value: .0035 }, uOpacity: { value: 0 }
    };
    var backdropMat = new THREE_.ShaderMaterial({
      vertexShader: PHOTO_VS, fragmentShader: PHOTO_BACKDROP_FS, uniforms: backdropUniforms,
      transparent: true, depthWrite: false
    });
    var backdrop = new THREE_.Mesh(new THREE_.PlaneGeometry(1, 1), backdropMat);
    backdrop.scale.set(w * 2.4, h * 2.4, 1);
    backdrop.position.z = -.08;
    backdrop.renderOrder = -1;
    group.add(backdrop);
    var uniforms = {
      uMap: { value: null }, uHasMap: { value: 0 }, uAspect: { value: ar }, uVis: { value: 0 }, uFade: { value: 0 },
      uOpacity: { value: 1 }, uBrightness: { value: 1 },
      uFogColor: fogUniform, uGrade: { value: new THREE_.Vector3(1.03, 1.0, .965) },
      uFogNear: { value: 11 }, uFogFar: { value: 52 }
    };
    var mat = new THREE_.ShaderMaterial({ vertexShader: PHOTO_VS, fragmentShader: PHOTO_FS, uniforms: uniforms, transparent: true, depthWrite: false });
    var mesh = new THREE_.Mesh(new THREE_.PlaneGeometry(1, 1), mat);
    mesh.scale.set(w, h, 1);
    mesh.renderOrder = 0;
    group.add(mesh); scene.add(group);
    shots.push({
      key: key, s: d[1], w: w, h: h, group: group, mesh: mesh, backdrop: backdrop, backdropUniforms: backdropUniforms,
      u: uniforms, status: 'idle', tex: null, born: 0
    });
  }

  /* ---------- texture streaming: only textures near the camera stay on the GPU ---------- */
  function loadShot(sh) {
    sh.status = 'loading';
    var url = 'images/journey/' + sh.key + '-' + cfg.tex + '.webp';
    loader.load(url, function (t) {
      if (!enabled) { t.dispose(); return; }
      t.colorSpace = THREE_.SRGBColorSpace;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      renderer.initTexture(t);
      sh.tex = t; sh.u.uMap.value = t; sh.u.uHasMap.value = 1; sh.status = 'ready'; sh.born = performance.now();
      sh.backdropUniforms.uMap.value = t;
      if (sh.key === SHOTS[0][0]) markReady();
    }, undefined, function () { sh.status = 'idle'; sh.failed = (sh.failed || 0) + 1; });
  }
  function streamTextures(camS) {
    var wanted = [];
    shots.forEach(function (sh) {
      var dist = Math.abs(sh.s - camS);
      if (sh.status === 'idle' && dist < cfg.loadAhead && (sh.failed || 0) < 3) wanted.push([dist, sh]);
      else if (sh.status === 'ready' && dist > cfg.keep) {
        sh.tex.dispose(); sh.tex = null; sh.u.uMap.value = null; sh.u.uHasMap.value = 0; sh.status = 'idle'; sh.u.uVis.value = 0;
        sh.backdropUniforms.uMap.value = null; sh.backdropUniforms.uOpacity.value = 0;
      }
    });
    // nearest photographs first, so a long scroll-jump shows something immediately
    wanted.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (w) { loadShot(w[1]); });
  }
  var readyMarked = false;
  function markReady() { if (readyMarked) return; readyMarked = true; root.setAttribute('data-ready', 'true'); }

  /* ---------- layout ---------- */
  function resize() {
    if (!renderer) return;
    var w = stage.clientWidth || window.innerWidth, h = stage.clientHeight || window.innerHeight;
    if (!w || !h) return;
    var aspect = w / h;
    renderer.setPixelRatio(quality.dpr);
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    camera.fov = aspect < 0.9 ? 62 : (aspect < 1.3 ? 54 : 46);
    /* the 3D world's vanishing point sits right of centre (or above centre on portrait screens),
       leaving a dedicated, photo-free space for each chapter's text */
    if (aspect >= 1.05) { shift.x = Math.round(w * (aspect > 1.5 ? .12 : .17)); shift.y = 0; }
    else { shift.x = 0; shift.y = Math.round(h * .19); }
    camera.setViewOffset(w, h, -shift.x, shift.y, w, h);
    camera.updateProjectionMatrix();
    bgMat.uniforms.uCenter.value.set(.5 + shift.x / w, .5 - shift.y / h);
    quality.lay = Math.max(.42, Math.min(1.12, aspect / 1.6));
    quality.ws = Math.max(.78, Math.min(1.05, .42 + .58 * quality.lay));
    if (aspect >= 1.05) quality.ws *= (aspect > 1.5 ? .93 : .82);   // leave room for the text column (squarer screens need more)
    else quality.ws *= (w >= 700 ? 1 : .86);  // portrait phones: keep photo edges inside the screen
    bgMat.uniforms.uRes.value.set(w * quality.dpr, h * quality.dpr);
    shots.forEach(function (sh) {
      var k = quality.ws * (aspect >= 1.05 ? 1.2 : 1.1);
      sh.mesh.scale.set(sh.w * k, sh.h * k, 1);
    });
  }

  /* ---------- per-frame update ---------- */
  var colA, colB;
  function smooth(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  function chapterAt(s, pad) {
    var i = 0;
    for (var k = 1; k < GATES.length; k++) if (s >= GATES[k] - (pad || 0)) i = k;
    return i;
  }
  function paletteAt(s) {
    // The atmosphere changes at each chapter boundary.
    var i = chapterAt(s), a = i, b = i, t = 0;
    var gThis = i > 0 ? GATES[i] : null, gNext = i < GATES.length - 1 ? GATES[i + 1] : null;
    if (gThis !== null && s < gThis + 5) { a = i - 1; b = i; t = .5 + (s - gThis) / 10; }
    else if (gNext !== null && s > gNext - 5) { a = i; b = i + 1; t = (s - (gNext - 5)) / 10; }
    return { a: a, b: b, t: smooth(0, 1, t) };
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (!visible) return;
    var dt = Math.min(.05, clock.getDelta()), time = clock.elapsedTime;

    /* adaptive quality: cheaper if the device cannot hold ~30fps */
    if (!adaptDone && !window.__COAST_NOADAPT) {
      if (lastT) frameTimes.push(now - lastT);
      if (frameTimes.length > 90) {
        var avg = frameTimes.reduce(function (a, b) { return a + b; }, 0) / frameTimes.length;
        frameTimes = [];
        if (avg > 36) {
          if (quality.dpr > 1) { quality.dpr = 1; resize(); }
          else adaptDone = true;
        } else adaptDone = true;
      }
    }
    lastT = now;

    var s = pToS(state.p);
    var idx = chapterAt(s, 3);
    if (idx !== curChapter) {
      curChapter = idx; root.style.setProperty('--accent', ACCENT[idx]); root.setAttribute('data-active-chapter', idx);
      railEls.forEach(function (el, n) { el.classList.toggle('is-active', n === idx); });
    }

    /* ---- camera ---- */
    var cz = -s;
    camera.position.set(0, 0, cz);
    camera.lookAt(0, 0, -(s + 9));

    /* ---- chapter palette & light ---- */
    var pal = paletteAt(s);
    colA = colA || new THREE_.Color(); colB = colB || new THREE_.Color();
    bgMat.uniforms.uTop.value.set(PALETTE[pal.a][0]).lerp(colB.set(PALETTE[pal.b][0]), pal.t);
    bgMat.uniforms.uBottom.value.set(PALETTE[pal.a][1]).lerp(colB.set(PALETTE[pal.b][1]), pal.t);
    bgMat.uniforms.uGlowColor.value.set(GLOW[pal.a]).lerp(colB.set(GLOW[pal.b]), pal.t);
    bgMat.uniforms.uGlowAmt.value = .1 + .06 * Math.sin(time * .3);
    bgMat.uniforms.uTime.value = time;
    fogUniform.value.copy(bgMat.uniforms.uTop.value).lerp(bgMat.uniforms.uBottom.value, .55);

    /* ---- photographs ---- */
    var nextShot = null, nextDistance = Infinity;
    for (var n = 0; n < shots.length; n++) {
      var candidateDistance = shots[n].s - s;
      if (candidateDistance > 7.5 && candidateDistance < nextDistance) {
        nextShot = shots[n];
        nextDistance = candidateDistance;
      }
    }
    for (var i = 0; i < shots.length; i++) {
      var sh = shots[i], g = sh.group;
      g.visible = sh === nextShot && sh.status === 'ready';
      if (!g.visible) continue;
      var dz = nextDistance;
      var vis = 1 - smooth(20, 30, dz);
      var fade = 1 - smooth(7, 10, dz);
      var op = Math.min(1, (performance.now() - sh.born) / 900);
      g.position.set(0, 0, -sh.s);
      g.rotation.set(0, 0, 0);
      var backdropDistance = nextDistance + .08;
      var viewHeight = 2 * backdropDistance * Math.tan(camera.fov * Math.PI / 360);
      var coverScale = Math.max(viewHeight / sh.mesh.scale.y, viewHeight * camera.aspect / sh.mesh.scale.x) * 1.45;
      sh.backdrop.scale.set(sh.mesh.scale.x * coverScale, sh.mesh.scale.y * coverScale, 1);
      sh.u.uVis.value = vis;
      sh.u.uFade.value = fade;
      sh.u.uOpacity.value = op;
      sh.backdropUniforms.uOpacity.value = .72 * vis * (1 - fade) * op;
    }

    if (Math.floor(time * 4) !== Math.floor((time - dt) * 4)) streamTextures(s);
    renderer.render(scene, camera);
  }

  /* ---------- scroll choreography (GSAP + ScrollTrigger) ---------- */
  function buildTimeline() {
    var gsap = window.gsap;
    gsap.registerPlugin(window.ScrollTrigger);
    chapterEls = [].slice.call(root.querySelectorAll('.chapter'));
    railEls = [].slice.call(root.querySelectorAll('.journey-rail li'));

    tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: root, start: 'top top', end: 'bottom bottom', scrub: .8, invalidateOnRefresh: true,
        onUpdate: function (self) {
          if (progressEl) progressEl.style.transform = 'scaleX(' + self.progress.toFixed(4) + ')';
        }
      }
    });
    tl.to(state, { p: 1, duration: 1 }, 0);

    chapterEls.forEach(function (el, i) {
      var last = i === CHAPTERS.length - 1;
      var inA = sToP(TEXT_IN[i][0]), inB = sToP(TEXT_IN[i][1]);
      var parts = [].slice.call(el.querySelectorAll('.card-echo, .chapter-no, h2 > span, h2:not(.finale-title), .chapter-lead, .text-link, .finale-actions'));
      var dIn = Math.max(.004, inB - inA);
      gsap.set(el, { autoAlpha: 0 });
      tl.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: dIn * .6, ease: 'power1.out' }, inA);
      tl.fromTo(parts, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: dIn, stagger: dIn * .14, ease: 'power2.out' }, inA);
      if (!last) {
        var outA = sToP(TEXT_OUT[i][0]), outB = sToP(TEXT_OUT[i][1]);
        tl.to(el, { autoAlpha: 0, y: -22, duration: Math.max(.004, outB - outA), ease: 'power1.in' }, outA);
        tl.set(parts, { y: 0, opacity: 1 }, outB);
      }
    });

    /* hand-off: as the original hero scrolls away it dissolves into the journey's first colours
       and its video drifts slowly towards the camera. Layout is untouched at scroll 0. */
    var hero = document.querySelector('.home');
    if (hero) {
      var dis = hero.querySelector('.home-dissolve');
      if (!dis) { dis = document.createElement('i'); dis.className = 'home-dissolve'; dis.setAttribute('aria-hidden', 'true'); hero.insertBefore(dis, hero.firstChild); }
      handoff = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom 22%', scrub: true } });
      handoff.fromTo(dis, { opacity: 0 }, { opacity: .94 }, 0);
      var hv = hero.querySelector('.home-video');
      if (hv) handoff.fromTo(hv, { scale: 1 }, { scale: 1.14 }, 0);
    }

    /* chapter rail: jump to any chapter */
    railEls.forEach(function (li, n) {
      var btn = li.querySelector('button'); if (!btn || btn._bound) return; btn._bound = true;
      btn.addEventListener('click', function () {
        var scrollTrigger = tl.scrollTrigger;
        var target = n === 0 ? TEXT_IN[0][1] + 6 : TEXT_IN[n][1] + 6;
        window.scrollTo({ top: scrollTrigger.start + sToP(target) * (scrollTrigger.end - scrollTrigger.start), behavior: 'smooth' });
      });
    });
  }

  /* ---------- lifecycle ---------- */
  function homeVisible() { return root.offsetParent !== null; }

  var io = null, ro = null;
  function enable() {
    if (enabled) return;
    enabled = true;
    root.setAttribute('data-mode', 'immersive');
    root.setAttribute('data-ready', 'false');
    setupQuality();
    try {
      init();
      buildTimeline();
    } catch (err) {
      console.warn('[journey] WebGL setup failed, using static layout.', err);
      fallback(); return;
    }
    io = new IntersectionObserver(function (en) { visible = en[0].isIntersecting && homeVisible(); }, { rootMargin: '10% 0px' });
    io.observe(stage);
    ro = new ResizeObserver(function () { resize(); window.ScrollTrigger && window.ScrollTrigger.refresh(); });
    ro.observe(stage);
    streamTextures(0);
    setTimeout(markReady, 4500);
    running = true; lastT = 0; clock.getDelta();
    rafId = requestAnimationFrame(frame);
    window.addEventListener('resize', onResize);
    window.ScrollTrigger.refresh();
  }

  var resizeT = 0;
  function onResize() {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      var wasMobile = quality.mobile; setupQuality();
      if (wasMobile !== quality.mobile) { fallbackToReinit(); return; }
      resize(); window.ScrollTrigger.refresh();
    }, 150);
  }
  function fallbackToReinit() { disable(); setTimeout(enable, 60); }

  function disable() {
    enabled = false; running = false; visible = false;
    cancelAnimationFrame(rafId);
    if (io) { io.disconnect(); io = null; }
    if (ro) { ro.disconnect(); ro = null; }
    window.removeEventListener('resize', onResize);
    if (tl) { if (tl.scrollTrigger) tl.scrollTrigger.kill(); tl.kill(); tl = null; }
    if (handoff) { if (handoff.scrollTrigger) handoff.scrollTrigger.kill(); handoff.kill(); handoff = null; }
    if (window.gsap) window.gsap.set('.home-dissolve, .home-video', { clearProps: 'all' });
    if (window.gsap) window.gsap.set(root.querySelectorAll('.chapter, .chapter *'), { clearProps: 'all' });
    shots.forEach(function (sh) { if (sh.tex) sh.tex.dispose(); sh.group.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); });
    shots = [];
    if (renderer) { renderer.dispose(); renderer = null; }
    readyMarked = false; curChapter = -1;
  }

  function fallback() {
    disable();
    root.setAttribute('data-mode', 'static');
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  }

  /* ---------- start ---------- */
  document.getElementById('journeySkip').addEventListener('click', function () {
    var end = root.getBoundingClientRect().bottom + window.scrollY - window.innerHeight;
    window.scrollTo({ top: end, behavior: 'smooth' });
  });

  function boot() {
    if (query === 'immersive' || canRun()) { if (canRun()) enable(); else root.setAttribute('data-mode', 'static'); }
    else root.setAttribute('data-mode', 'static');
  }
  [].forEach.call(root.querySelectorAll('.chapter-figs'), function (group) {
    var image = group.querySelector('figure img');
    if (image) group.style.setProperty('--journey-photo-backdrop', 'url("' + image.src + '")');
  });
  var onMotionChange = function () { if (reduceMq.matches) fallback(); else boot(); };
  if (reduceMq.addEventListener) reduceMq.addEventListener('change', onMotionChange);

  // the original SPA router hides the home view when other pages are open
  new MutationObserver(function () {
    if (!enabled) return;
    var vis = homeVisible();
    if (!vis) visible = false;
    else window.ScrollTrigger.refresh();
  }).observe(document.getElementById('home'), { attributes: true, attributeFilter: ['hidden'] });

  window.__coastJourney = { state: state, pToS: pToS, sToP: sToP, END: END, GATES: GATES, TEXT_IN: TEXT_IN, HERO_S: HERO_S,
    yForS: function (sv) { var top = root.getBoundingClientRect().top + window.scrollY; return top + sToP(sv) * (root.offsetHeight - window.innerHeight); }, get mode() { return root.dataset.mode; }, get shots() { return shots; } };
  boot();
})();
