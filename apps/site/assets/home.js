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
