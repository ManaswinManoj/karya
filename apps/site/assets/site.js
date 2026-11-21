// Website behaviour shared by every page. Small, no dependencies, and the page works fully without it.
(function () {
  var root = document.documentElement;
  root.classList.add('js');

  // Signed-in visitors see "Open Karya" instead of "Sign in / Start free". The flag cookie holds no secret.
  var signedIn = /(?:^|;\s*)karya_signed_in=1/.test(document.cookie);
  if (signedIn) {
    document.querySelectorAll('[data-guest]').forEach(function (el) { el.hidden = true; });
    document.querySelectorAll('[data-member]').forEach(function (el) { el.hidden = false; });
  }

  // After sign-out the app sends people to /?signed_out=1: confirm it once, then tidy the address.
  if (/[?&]signed_out=1/.test(location.search)) {
    var n = document.querySelector('[data-signed-out]');
    if (n) n.hidden = false;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  }

  // Mobile menu: close on Escape or when a link inside it is chosen.
  var menu = document.querySelector('details.menu');
  if (menu) {
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) menu.open = false; });
  }

  // Phone: a sticky "Start free" bar once the first call to action has scrolled away.
  var bar = document.querySelector('.sticky-cta');
  var first = document.querySelector('.hero-cta, .cta-line');
  if (bar && first && !signedIn && 'IntersectionObserver' in window) {
    bar.hidden = false;
    new IntersectionObserver(function (es) {
      var gone = !es[0].isIntersecting && es[0].boundingClientRect.top < 0;
      bar.classList.toggle('show', gone);
    }).observe(first);
    // Hide it while typing, so it never covers a field or the keyboard.
    document.addEventListener('focusin', function (e) { if (e.target.matches('input, textarea')) bar.classList.remove('show'); });
  }
})();
