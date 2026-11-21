/* Karya home: the live surface.
   Desktop: the surface is pinned by the scroll-craft engine, which publishes --sc-p (0..1) on the act. This script
   reads it and advances the surface: heard → each sentence flips to English and threads to the fields it filled →
   checks → waiting for you. Phone: no pin; each sentence flips as it passes the middle of the screen.
   Reduced motion: everything is shown at once. No JavaScript: the server-rendered page already shows everything. */
(function () {
  'use strict';
  var doc = document.documentElement;
  var act = document.querySelector('.live');
  var surface = document.querySelector('[data-surface]');
  var status = document.querySelector('[data-status]');
  if (!act || !surface) return;

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wideQuery = matchMedia('(min-width: 900px)');
  var wide = wideQuery.matches;
  doc.classList.add('js');
  if (reduce) doc.classList.add('reduced');
  if (wide && !reduce) doc.classList.add('wide-layout');
  // Separate phone composition: a tall stacked surface must not be pinned.
  if (!wide || reduce) act.setAttribute('data-sc-act', 'flow');
  if (window.ScrollCraft && !reduce) window.ScrollCraft.mount(document.body);

  var sample = 'ta', who = 'Karthik', lang = 'Tamil';
  var stage = -1, flipped = -2, lastP = -1;

  function $all(sel) { return Array.prototype.slice.call(surface.querySelectorAll(sel)); }

  var STATUS = [
    function () { return 'A ' + lang + ' voice note from ' + who + ' is waiting.'; },
    function () { return 'Heard: transcribed in ' + lang + ', in its own script.'; },
    function () { return 'Understood: translating sentence by sentence and filling the record.'; },
    function () { return 'Checked: every phone number and amount was really said.'; },
    function () { return 'Waiting for you: nothing is saved until you approve.'; }
  ];

  function setStage(s) {
    if (s === stage) return;
    stage = s;
    surface.setAttribute('data-stage', String(s));
    $all('.progress li').forEach(function (li) {
      var n = Number(li.getAttribute('data-stage'));
      li.classList.toggle('done', n < s || (s === 4 && n === 4));
      li.classList.toggle('now', n === s && s !== 4);
    });
    if (status) status.textContent = STATUS[Math.max(0, Math.min(4, s))]();
  }

  function setFlipped(k) {
    if (k === flipped) return;
    flipped = k;
    $all('.sentences li').forEach(function (li, i) {
      li.classList.toggle('flipped', i <= k);
      li.classList.toggle('current', i === k);
    });
    $all('.field').forEach(function (f) {
      var from = Number(f.getAttribute('data-from'));
      var lit = from >= 0 ? from <= k : stage >= 3;
      f.classList.toggle('lit', lit);
      f.classList.toggle('fresh', from >= 0 && from === k);
    });
    drawThreads();
  }

  // The signature move: a thread from each translated sentence to the field it filled.
  function drawThreads() {
    var svg = surface.querySelector('.threads');
    if (!svg || !doc.classList.contains('wide-layout')) return;
    var box = svg.getBoundingClientRect();
    var out = '';
    $all('.field.lit').forEach(function (f) {
      var from = Number(f.getAttribute('data-from'));
      if (from < 0) return;
      var li = surface.querySelector('.sentences li[data-i="' + from + '"]');
      if (!li) return;
      var a = li.getBoundingClientRect(), b = f.getBoundingClientRect();
      var x1 = a.right - box.left + 4, y1 = a.top + a.height / 2 - box.top;
      var x2 = b.left - box.left - 4, y2 = b.top + b.height / 2 - box.top;
      var mx = (x1 + x2) / 2;
      out += '<path class="' + (from === flipped ? 'fresh' : '') + '" d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' C' + mx.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '"/>';
    });
    svg.innerHTML = out;
  }

  // Desktop: progress p of the pinned act → state.
  function fromProgress(p) {
    var n = $all('.sentences li').length;
    var s = p < 0.05 ? 0 : p < 0.14 ? 1 : p < 0.64 ? 2 : p < 0.8 ? 3 : 4;
    var k = p < 0.14 ? -1 : Math.min(n - 1, Math.floor(((p - 0.14) / 0.48) * n));
    if (s >= 3) k = n - 1;
    setStage(s);
    flipped = -2;   // force the field pass to see the new stage
    setFlipped(k);
  }

  function readP() {
    var v = parseFloat(act.style.getPropertyValue('--sc-p'));
    return isNaN(v) ? 0 : v;
  }

  // Phone: each sentence flips when it reaches 60% of the screen height.
  function fromViewport() {
    var line = innerHeight * 0.6, k = -1;
    $all('.sentences li').forEach(function (li, i) { if (li.getBoundingClientRect().top < line) k = i; });
    var rec = surface.querySelector('.checks'), ap = surface.querySelector('.approve');
    var s = k < 0 ? 1 : 2;
    if (rec && rec.getBoundingClientRect().top < line) s = 3;
    if (ap && ap.getBoundingClientRect().top < line) s = 4;
    if (s >= 3) k = $all('.sentences li').length - 1;
    setStage(s);
    flipped = -2;
    setFlipped(k);
  }

  function frame() {
    if (doc.classList.contains('wide-layout')) {
      var p = readP();
      if (Math.abs(p - lastP) > 0.001) { lastP = p; fromProgress(p); }
    }
    requestAnimationFrame(frame);
  }

  function showAll() { setStage(4); flipped = -2; setFlipped(999); }

  function load(key) {
    var tpl = document.getElementById('surface-' + key);
    if (!tpl) return;
    sample = key; who = tpl.getAttribute('data-who'); lang = tpl.getAttribute('data-lang');
    surface.innerHTML = tpl.innerHTML;
    surface.setAttribute('data-sample', key);
    stage = -1; flipped = -2; lastP = -1;
    bindApprove();
    if (reduce) showAll(); else if (doc.classList.contains('wide-layout')) fromProgress(readP()); else fromViewport();
  }

  function bindApprove() {
    $all('[data-approve]').forEach(function (b) {
      b.addEventListener('click', function () {
        var note = surface.querySelector('.approve-note');
        if (note) note.hidden = false;
        if (status) status.textContent = 'Sample: nothing was saved. Start free to connect your own CRM.';
      });
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('.msg[data-sample]'), function (b) {
    b.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.msg[data-sample]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      load(b.getAttribute('data-sample'));
    });
  });

  bindApprove();
  if (reduce) { showAll(); return; }
  if (doc.classList.contains('wide-layout')) {
    fromProgress(readP());
    requestAnimationFrame(frame);
    addEventListener('resize', function () { drawThreads(); }, { passive: true });
  } else {
    fromViewport();
    addEventListener('scroll', function () { requestAnimationFrame(fromViewport); }, { passive: true });
  }
  // Crossing the breakpoint changes the composition; reload keeps it simple and correct.
  wideQuery.addEventListener('change', function () { location.reload(); });
})();
