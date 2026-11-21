// Runs before first paint (tiny, not deferred): marks JavaScript as on and picks the job from ?job= or #job-…,
// so the homepage gallery opens on the right job without a flash. Without JavaScript all jobs stay visible.
(function () {
  var d = document.documentElement;
  d.classList.add('js');
  try {
    var j = new URLSearchParams(location.search).get('job') || (location.hash.match(/^#job-([\w-]+)$/) || [])[1];
    if (j && /^[\w-]{2,30}$/.test(j)) d.setAttribute('data-job', j);
  } catch (e) {}
})();
