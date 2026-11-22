/* Karya home: the demo section plays once when it comes into view (about 12 seconds), with Pause and Replay.
   Sequence: heard → each sentence is highlighted and the fields it filled appear (with a thread on wide screens)
   → checks → waiting for you. It is never driven by scroll position.
   Until it starts (and with reduced motion or no JavaScript) the finished record is shown, as the server rendered
   it; the script only resets it at the moment the example begins. */
(function () {
  'use strict';
  var doc = document.documentElement;
  var section = document.getElementById('demo');
  var surface = document.querySelector('[data-surface]');
  var status = document.querySelector('[data-status]');
  var controls = document.querySelector('.demo-controls');
  if (!section || !surface) return;

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wideQuery = matchMedia('(min-width: 900px)');
  if (reduce) doc.classList.add('reduced');
  function wide() { return wideQuery.matches && !reduce; }
  doc.classList.toggle('wide-layout', wide());

  var who = 'Karthik', lang = 'Tamil';
  var stage = -1, current = -1;
  var timer = null, steps = [], at = 0, playing = false, started = false;
  var playBtn = controls && controls.querySelector('[data-play]');

  function $all(sel) { return Array.prototype.slice.call(surface.querySelectorAll(sel)); }
  function say(t) { if (status) status.textContent = t; }

  function setStage(s) {
    stage = s;
    surface.setAttribute('data-stage', String(s));
    $all('.progress li').forEach(function (li) {
      var n = Number(li.getAttribute('data-stage'));
      li.classList.toggle('done', n < s || (s === 4 && n === 4));
      li.classList.toggle('now', n === s && s !== 4);
    });
  }

  function setCurrent(k) {
    current = k;
    $all('.sentences li').forEach(function (li, i) {
      li.classList.toggle('flipped', i <= k);
      li.classList.toggle('current', i === k);
    });
    $all('.field').forEach(function (f) {
      var from = Number(f.getAttribute('data-from'));
      f.classList.toggle('lit', from >= 0 ? from <= k : stage >= 3);
      f.classList.toggle('fresh', from >= 0 && from === k);
    });
    drawThreads();
  }

  // A thread from each sentence to the field it filled (wide screens only).
  function drawThreads() {
    var svg = surface.querySelector('.threads');
    if (!svg || !wide()) return;
    var box = svg.getBoundingClientRect(), out = '';
    $all('.field.lit').forEach(function (f) {
      var from = Number(f.getAttribute('data-from'));
      var li = from >= 0 && surface.querySelector('.sentences li[data-i="' + from + '"]');
      if (!li) return;
      var a = li.getBoundingClientRect(), b = f.getBoundingClientRect();
      var x1 = a.right - box.left + 4, y1 = a.top + a.height / 2 - box.top;
      var x2 = b.left - box.left - 4, y2 = b.top + b.height / 2 - box.top, mx = (x1 + x2) / 2;
      out += '<path class="' + (from === current ? 'fresh' : '') + '" d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' C' + mx.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '"/>';
    });
    svg.innerHTML = out;
  }

  function plan() {
    var n = $all('.sentences li').length;
    steps = [
      [700, function () { setStage(1); setCurrent(-1); say('Heard: a ' + lang + ' voice note from ' + who + ', written down in its own script.'); }],
      [600, function () { setStage(2); say('Understood: translating each sentence and filling the CRM fields.'); }]
    ];
    for (var i = 0; i < n; i++) (function (k) { steps.push([1250, function () { setCurrent(k); }]); })(i);
    steps.push([1300, function () { setStage(3); setCurrent(n - 1); say('Checked: every phone number and amount was really said.'); }]);
    steps.push([1400, function () { setStage(4); setCurrent(n - 1); say('Waiting for you: nothing is saved until you approve.'); finish(); }]);
  }

  function tick() {
    if (!playing || at >= steps.length) return;
    var s = steps[at++];
    s[1]();
    timer = setTimeout(tick, s[0]);
  }
  function play() { if (at >= steps.length) return; playing = true; label(); tick(); }
  function pause() { playing = false; clearTimeout(timer); label(); }
  function finish() { playing = false; clearTimeout(timer); at = steps.length; label(); }
  // One control: Pause while it runs, Play when paused, Replay when it has finished.
  function label() { if (playBtn) playBtn.textContent = playing ? 'Pause' : started && at < steps.length ? 'Play' : 'Replay the example'; }
  function start() {
    clearTimeout(timer); at = 0; started = true;
    doc.classList.add('demo-js');
    setStage(0); setCurrent(-1); plan(); play();
  }
  function showAll() { setStage(4); setCurrent(999); say(''); }

  function load(key) {
    var tpl = document.getElementById('surface-' + key);
    if (!tpl) return;
    who = tpl.getAttribute('data-who'); lang = tpl.getAttribute('data-lang');
    surface.innerHTML = tpl.innerHTML;
    surface.setAttribute('data-sample', key);
    bindApprove();
    if (reduce) showAll(); else start();
  }

  function bindApprove() {
    $all('[data-approve]').forEach(function (b) {
      b.addEventListener('click', function () {
        var note = surface.querySelector('.approve-note');
        if (note) note.hidden = false;
        say('Sample: nothing was saved. Start free to connect your own CRM.');
      });
    });
  }

  // Tabs: click, and arrow keys between them (WAI-ARIA tabs pattern).
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.demo-tabs [role="tab"]'));
  function choose(t, focus) {
    tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
    surface.setAttribute('aria-labelledby', t.id);
    if (focus) t.focus();
    load(t.getAttribute('data-sample'));
  }
  tabs.forEach(function (t, i) {
    t.tabIndex = i === 0 ? 0 : -1;
    t.addEventListener('click', function () { choose(t, false); });
    t.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { e.preventDefault(); choose(tabs[(i + d + tabs.length) % tabs.length], true); }
    });
  });

  bindApprove();
  if (reduce) { showAll(); return; }
  if (controls) controls.hidden = false;
  if (playBtn) playBtn.addEventListener('click', function () { if (playing) pause(); else if (started && at < steps.length) play(); else start(); });
  setStage(4); setCurrent(999); label();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es, ob) {
      if (es[0].isIntersecting && !started) { ob.disconnect(); start(); }
    }, { threshold: 0.35 }).observe(surface);
  } else start();
  addEventListener('resize', drawThreads, { passive: true });
  wideQuery.addEventListener('change', function () { doc.classList.toggle('wide-layout', wide()); drawThreads(); });
})();

/* Job gallery: vertical tabs on desktop, a chip row on phones. Server-rendered with every job visible;
   this script turns it into tabs, keeps ?job= in the address, and points every "Start free" at the chosen job. */
(function () {
  'use strict';
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.job-tabs [role="tab"]'));
  if (!tabs.length) return;
  var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function setIntent(job) {
    document.querySelectorAll('[data-intent-cta]').forEach(function (a) {
      try { var u = new URL(a.href, location.href); u.searchParams.set('job', job); u.searchParams.delete('automation'); a.href = u.pathname + u.search; } catch (e) {}
    });
    document.querySelectorAll('[data-intent-job]').forEach(function (i) { i.value = job; });
    try { sessionStorage.setItem('karya_intent', JSON.stringify({ job: job, src: 'home' })); } catch (e) {}
  }
  function select(i, opts) {
    tabs.forEach(function (t, k) {
      var on = k === i;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      panels[k].classList.toggle('on', on); panels[k].hidden = !on;
    });
    var job = tabs[i].getAttribute('data-job');
    document.documentElement.setAttribute('data-job', job);
    setIntent(job);
    if (opts && opts.url) { try { history.replaceState(null, '', location.pathname + '?job=' + job + '#jobs'); } catch (e) {} }
    if (opts && opts.focus) tabs[i].focus();

  }
  var start = Math.max(0, tabs.findIndex(function (t) { return t.getAttribute('data-job') === document.documentElement.getAttribute('data-job'); }));
  select(start, {});
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function (e) { e.preventDefault(); select(i, { url: true }); });
    t.addEventListener('keydown', function (e) {
      var k = e.key, n = tabs.length, to = -1;
      if (k === 'ArrowDown' || k === 'ArrowRight') to = (i + 1) % n;
      else if (k === 'ArrowUp' || k === 'ArrowLeft') to = (i - 1 + n) % n;
      else if (k === 'Home') to = 0; else if (k === 'End') to = n - 1;
      if (to >= 0) { e.preventDefault(); select(to, { url: true, focus: true }); }
    });
  });
})();

/* Hero "approval desk": one real sample per job. Approve shows what would happen (nothing is sent), Edit makes the
   draft editable, Skip moves on. Autoplay: once through, only while visible, paused by any touch; never with
   reduced motion. */
(function () {
  'use strict';
  var desk = document.querySelector('.desk');
  if (!desk) return;
  var chips = Array.prototype.slice.call(desk.querySelectorAll('[role="tab"]'));
  var panels = chips.map(function (c) { return document.getElementById(c.getAttribute('aria-controls')); });
  var status = desk.querySelector('[data-desk-status]');
  var bar = desk.querySelector('.desk-bar span');
  var pauseBtn = desk.querySelector('[data-pause]');
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cur = 0, timer = null, started = 0, playing = false, stopped = false, seen = 0, DWELL = 7000, raf = 0;

  function setIntent(job) {
    document.querySelectorAll('.hero [data-intent-cta]').forEach(function (a) {
      try { var u = new URL(a.href, location.href); u.searchParams.set('job', job); u.searchParams.delete('automation'); a.href = u.pathname + u.search; } catch (e) {}
    });
  }
  function show(i, opts) {
    cur = (i + chips.length) % chips.length;
    chips.forEach(function (c, k) { var on = k === cur; c.setAttribute('aria-selected', String(on)); c.tabIndex = on ? 0 : -1; panels[k].hidden = !on; });
    var p = panels[cur];
    p.querySelector('.desk-done').hidden = true;
    p.querySelector('.desk-actions').hidden = false;
    desk.classList.remove('approved');
    var pre = p.querySelector('pre.draft'); if (pre) pre.removeAttribute('contenteditable');
    var row = chips[cur].parentElement; row.scrollTo({ left: Math.max(0, chips[cur].offsetLeft - row.offsetLeft - 16), behavior: reduce ? 'auto' : 'smooth' });
    setIntent(chips[cur].getAttribute('data-job'));
    if (opts && opts.focus) chips[cur].focus();
    if (opts && opts.announce) status.textContent = 'Showing: ' + chips[cur].textContent.trim();
  }
  function stop() {
    stopped = true; playing = false; clearTimeout(timer); cancelAnimationFrame(raf);
    if (bar) bar.style.width = '0';
    if (pauseBtn) { pauseBtn.hidden = true; }
  }
  function tick() {
    if (!playing) return;
    var p = Math.min(1, (Date.now() - started) / DWELL);
    if (bar) bar.style.width = (p * 100) + '%';
    if (p < 1) { raf = requestAnimationFrame(tick); return; }
    seen++;
    if (seen >= chips.length) { stop(); return; }
    show(cur + 1, {}); started = Date.now(); raf = requestAnimationFrame(tick);
  }
  function play() { if (stopped || reduce) return; playing = true; started = Date.now(); if (pauseBtn) { pauseBtn.hidden = false; } tick(); }

  chips.forEach(function (c, i) {
    c.addEventListener('click', function () { stop(); show(i, { announce: true }); });
    c.addEventListener('keydown', function (e) {
      var to = e.key === 'ArrowRight' ? cur + 1 : e.key === 'ArrowLeft' ? cur - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? chips.length - 1 : null;
      if (to !== null) { e.preventDefault(); stop(); show(to, { focus: true, announce: true }); }
    });
  });
  panels.forEach(function (p, i) {
    p.querySelector('[data-approve]').addEventListener('click', function () {
      stop();
      var pre = p.querySelector('pre.draft'); if (pre) pre.removeAttribute('contenteditable');
      desk.classList.add('approved');
      p.querySelector('.desk-actions').hidden = true;
      var done = p.querySelector('.desk-done'); done.hidden = false;
      status.textContent = 'Sample approved. Nothing was sent. Showing the next job in a moment.';
      setTimeout(function () { if (cur === i) show(i + 1, { announce: true }); }, reduce ? 1600 : 1400);
    });
    p.querySelector('[data-edit]').addEventListener('click', function () {
      stop();
      var pre = p.querySelector('pre.draft');
      if (pre) { pre.setAttribute('contenteditable', 'true'); pre.setAttribute('role', 'textbox'); pre.setAttribute('aria-multiline', 'true'); pre.setAttribute('aria-label', 'Edit the draft'); pre.focus(); }
      status.textContent = 'You can edit the draft. Tap Approve when it looks right.';
    });
    p.querySelector('[data-skip]').addEventListener('click', function () { stop(); show(i + 1, { announce: true }); });
  });
  ['pointerdown', 'focusin', 'keydown'].forEach(function (ev) { desk.addEventListener(ev, function (e) { if (e.target !== pauseBtn) stop(); }, { passive: true }); });
  if (pauseBtn) pauseBtn.addEventListener('click', stop);
  if (!reduce && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting && !playing && !stopped) play();
      else if (!es[0].isIntersecting && playing) { playing = false; cancelAnimationFrame(raf); }
    }, { threshold: 0.5 });
    io.observe(desk);
  }
})();

/* 3D hero: load the live key only when it will help (WebGL2, motion allowed, not saving data), after the page is idle.
   Without it the poster image and every word of the story are already in the HTML. */
(function () {
  'use strict';
  var c = document.getElementById('k3d');
  if (!c) return;
  var rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var sd = navigator.connection && navigator.connection.saveData;
  var gl = false;
  try { var t = document.createElement('canvas'); gl = !!t.getContext('webgl2'); } catch (e) {}
  if (rm || sd || !gl) return;
  var go = function () { import(c.getAttribute('data-src')).catch(function () {}); };
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
})();

/* Hold to approve: the product's own action. Works with mouse, touch, keyboard (hold Space or Enter) and
   screen readers (a plain activation approves at once). The 3D key listens to the same events. */
(function () {
  'use strict';
  var btn = document.querySelector('[data-hold]');
  if (!btn) return;
  var card = document.querySelector('[data-hold-card]');
  var sent = card && card.querySelector('.gsent');
  var label = btn.querySelector('.hold-label');
  var ring = btn.querySelector('.prog');
  var status = document.querySelector('[data-hold-status]');
  var soundBtn = document.querySelector('[data-sound]');
  var DUR = 1100, C = 2 * Math.PI * 26, t0 = 0, raf = 0, p = 0, holding = false, done = false, justHeld = false, lastBeat = -1;
  ring.style.strokeDasharray = C; ring.style.strokeDashoffset = C;

  var soundOn = true;
  try { soundOn = localStorage.getItem('karya_sound') !== 'off'; } catch (e) {}
  var ac = null;
  function syncSound() { if (!soundBtn) return; soundBtn.setAttribute('aria-pressed', String(soundOn)); soundBtn.textContent = soundOn ? 'Sound on' : 'Sound off'; }
  syncSound();
  if (soundBtn) soundBtn.addEventListener('click', function () { soundOn = !soundOn; try { localStorage.setItem('karya_sound', soundOn ? 'on' : 'off'); } catch (e) {} syncSound(); });
  function unlock() { if (!soundOn) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; } }
  /* every sound is filtered noise made here: no audio files */
  function burst(dur, freq, q, gain, delay) {
    if (!ac || !soundOn) return;
    var n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
    var s = ac.createBufferSource(); s.buffer = b;
    var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    var g = ac.createGain(); g.gain.value = gain;
    s.connect(f); f.connect(g); g.connect(ac.destination); s.start(ac.currentTime + (delay || 0));
  }

  function emit(name, detail) { window.dispatchEvent(new CustomEvent(name, { detail: detail })); }
  function set(v) { p = v; ring.style.strokeDashoffset = C * (1 - v); emit('k3d:hold', { p: v }); }
  function loop() {
    if (!holding) return;
    var v = Math.min(1, (performance.now() - t0) / DUR);
    var beat = Math.floor(v * 8);
    if (beat !== lastBeat) { lastBeat = beat; burst(0.025, 2000 + v * 2000, 7, 0.22); }
    set(v);
    if (v >= 1) { finish(); return; }
    raf = requestAnimationFrame(loop);
  }
  var wait = card && card.querySelector('.label.wait'), waitText = wait ? wait.lastChild.textContent : '';
  function reset() { done = false; btn.classList.remove('done'); if (card) card.classList.remove('sent'); if (sent) sent.hidden = true; if (wait) wait.lastChild.textContent = waitText; label.textContent = 'Hold to approve'; }
  function startHold() {
    if (holding) return;
    if (done) reset();
    holding = true; t0 = performance.now(); lastBeat = -1; unlock(); btn.classList.add('holding'); loop();
  }
  function stopHold() {
    if (!holding) return;
    holding = false; cancelAnimationFrame(raf); btn.classList.remove('holding');
    if (done) return;
    var from = p, s0 = performance.now();
    (function back() { var k = Math.min(1, (performance.now() - s0) / 220); set(from * (1 - k)); if (k < 1 && !holding) requestAnimationFrame(back); })();
    if (from > 0.08 && from < 1) { label.textContent = 'Keep holding'; setTimeout(function () { if (!done && !holding) label.textContent = 'Hold to approve'; }, 1400); }
  }
  function finish() {
    holding = false; done = true; justHeld = true; btn.classList.remove('holding'); btn.classList.add('done');
    burst(0.06, 900, 2, 0.6); burst(0.12, 3200, 8, 0.25, 0.04);
    emit('k3d:approved'); set(0);
    if (card) card.classList.add('sent'); if (sent) sent.hidden = false; if (wait) wait.lastChild.textContent = "Karya's draft · approved by you";
    label.textContent = 'Approved · hold again';
    if (status) status.textContent = 'Sample approved. Nothing was sent.';
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
  }
  btn.addEventListener('pointerdown', function (e) { if (e.button > 0) return; e.preventDefault(); startHold(); });
  window.addEventListener('pointerup', stopHold);
  window.addEventListener('pointercancel', stopHold);
  btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  btn.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); startHold(); } });
  btn.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); stopHold(); } });
  btn.addEventListener('click', function (e) {
    if (e.detail === 0 && !justHeld && !holding) { if (done) reset(); else { set(1); finish(); } }
    justHeld = false;
  });

  var bp = document.querySelector('[data-blueprint]');
  if (bp) bp.addEventListener('click', function () {
    var on = bp.getAttribute('aria-pressed') !== 'true';
    bp.setAttribute('aria-pressed', String(on)); bp.textContent = on ? 'Back to the finished key' : 'See the blueprint';
    emit('k3d:blueprint', { on: on });
  });
})();
