(function () {
  // The page's own language (i18n/build.py puts the words into the translated pages); English is the key.
  function t(s) { return (window.SW_T && window.SW_T[s]) || s; }

  // The film behind the title: only where motion is welcome and data isn't being saved, the upright cut on
  // phones, paused while it is scrolled away. Everyone else keeps the still picture.
  var film = document.getElementById('hero-video'), pause = document.getElementById('hero-pause');
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (film && pause && !calm && !(navigator.connection && navigator.connection.saveData)) {
    var stopped = false; // by the visitor
    var play = function () { var p = film.play(); if (p) p.catch(function () {}); };
    film.muted = true;
    film.src = matchMedia('(max-width: 699px)').matches ? film.dataset.phone : film.dataset.wide;
    film.addEventListener('playing', function () { film.classList.add('is-playing'); pause.hidden = false; });
    pause.addEventListener('click', function () {
      stopped = !stopped;
      if (stopped) film.pause(); else play();
      pause.textContent = t(stopped ? 'Play video' : 'Pause video');
    });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (seen) {
      if (seen[seen.length - 1].isIntersecting) { if (!stopped) play(); } else film.pause();
    }).observe(film);
    else play();
  }

  var labels = {
    'feedback-form': { idle: t('Send feedback'), busy: t('Sending…') }
  };

  function setStatus(form, state, text) {
    var el = form.querySelector('.status');
    el.dataset.state = state;
    el.textContent = text;
  }

  function handle(form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var button = form.querySelector('button[type="submit"]');
      var label = labels[form.id] || { idle: button.textContent, busy: t('Sending…') };

      if (!form.checkValidity()) {
        form.reportValidity();
        setStatus(form, 'error', t('Fill in the required fields and tick the box to continue.'));
        return;
      }

      var data = {};
      new FormData(form).forEach(function (value, key) { data[key] = value; });
      data.consent = form.elements.consent.checked;

      button.disabled = true;
      button.textContent = label.busy;
      setStatus(form, '', '');

      fetch(form.dataset.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (body) {
            return { ok: res.ok, body: body };
          });
        })
        .then(function (result) {
          if (result.ok) {
            form.reset();
            setStatus(form, 'ok', t(result.body.message || 'Sent. Thank you.'));
          } else {
            setStatus(form, 'error', t(result.body.error || 'Something went wrong. Try again in a minute.'));
          }
        })
        .catch(function () {
          setStatus(form, 'error', t('Could not reach the server. Check your connection and try again.'));
        })
        .then(function () {
          button.disabled = false;
          button.textContent = label.idle;
        });
    });
  }

  document.querySelectorAll('form[data-endpoint]').forEach(handle);

  // The game's "Send feedback" button opens /?build=N#feedback: fill in the version for the player.
  var build = new URLSearchParams(location.search).get('build');
  var buildField = document.getElementById('f-build');
  if (build && buildField && !buildField.value) buildField.value = 'Build ' + build.replace(/[^0-9a-zA-Z.\- ]/g, '').slice(0, 30);

  // The language menu: what was picked stays picked (the English page looks at it first).
  document.querySelectorAll('[data-lang]').forEach(function (a) {
    a.addEventListener('click', function () { try { localStorage.setItem('lang', a.dataset.lang); } catch (e) {} });
  });

  // Share: the phone's share sheet where there is one, otherwise copy the link.
  var share = document.getElementById('share-site');
  if (share) share.addEventListener('click', function () {
    var data = { title: 'Salvage Wars', text: 'Salvage Wars - ' + t('a mobile RTS where every wreck is worth something.'), url: 'https://salvagewars.net' + (window.SW_T ? location.pathname : '') };
    var out = document.getElementById('share-status');
    if (navigator.share) { navigator.share(data).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(data.url).then(function () { if (out) out.textContent = t('Link copied.'); });
  });
})();
