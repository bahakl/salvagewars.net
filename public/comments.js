(function () {
  // The page's own language (i18n/build.py puts the words into the translated pages); English is the key.
  function t(s) { return (window.SW_T && window.SW_T[s]) || s; }

  document.querySelectorAll('[data-lang]').forEach(function (a) {
    a.addEventListener('click', function () { try { localStorage.setItem('lang', a.dataset.lang); } catch (e) {} });
  });

  var form = document.getElementById('comment-form');
  var list = document.getElementById('comment-list');
  var replyTo = null;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text; // never innerHTML: comments are plain text
    return e;
  }

  function when(iso) {
    try { return new Date(iso).toLocaleDateString(window.SW_T ? document.documentElement.lang : undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
    catch (e) { return ''; }
  }

  function post(url, data) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) { return { ok: res.ok, body: body }; });
      });
  }

  function card(c, isReply) {
    var li = el('li', isReply ? 'comment reply' : 'comment');
    var head = el('p', 'comment-head');
    head.appendChild(el('strong', null, c.nickname));
    head.appendChild(el('span', 'comment-date', ' · ' + when(c.created_at)));
    li.appendChild(head);
    li.appendChild(el('p', 'comment-body', c.message));
    var actions = el('p', 'comment-actions');
    if (!isReply) {
      var r = el('button', 'link-btn', t('Reply'));
      r.type = 'button';
      r.addEventListener('click', function () { startReply(c); });
      actions.appendChild(r);
    }
    var rep = el('button', 'link-btn', t('Report'));
    rep.type = 'button';
    rep.addEventListener('click', function () {
      if (!confirmReport(rep)) return;
      post('/api/comments/report', { id: c.id }).then(function (res) {
        rep.textContent = t(res.ok ? 'Reported' : 'Could not report');
        rep.disabled = true;
      });
    });
    actions.appendChild(rep);
    li.appendChild(actions);
    return li;
  }

  // Two taps instead of a browser dialog: the first arms it.
  function confirmReport(btn) {
    if (btn.dataset.armed === '1') return true;
    btn.dataset.armed = '1';
    btn.textContent = t('Tap again to report');
    setTimeout(function () { if (!btn.disabled) { btn.dataset.armed = ''; btn.textContent = t('Report'); } }, 4000);
    return false;
  }

  function load() {
    fetch('/api/comments').then(function (res) { return res.json(); }).then(function (body) {
      list.textContent = '';
      var all = (body && body.comments) || [];
      var roots = all.filter(function (c) { return c.parent_id == null; });
      if (!roots.length) { list.appendChild(el('li', 'empty', t('No comments yet. Be the first!'))); return; }
      roots.forEach(function (c) {
        var li = card(c, false);
        var replies = all.filter(function (r) { return r.parent_id === c.id; }).reverse(); // oldest reply first
        if (replies.length) {
          var ol = el('ol', 'replies');
          replies.forEach(function (r) { ol.appendChild(card(r, true)); });
          li.appendChild(ol);
        }
        list.appendChild(li);
      });
    }).catch(function () {
      list.textContent = '';
      list.appendChild(el('li', 'empty', t('Could not load comments. Try again later.')));
    });
  }

  function startReply(c) {
    replyTo = c.id;
    form.querySelector('.replying').hidden = false;
    form.querySelector('.replying-to').textContent = c.nickname;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.getElementById('c-msg').focus();
  }

  form.querySelector('.cancel-reply').addEventListener('click', function () {
    replyTo = null;
    form.querySelector('.replying').hidden = true;
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var status = form.querySelector('.status');
    var button = form.querySelector('button[type="submit"]');
    if (!form.checkValidity()) {
      form.reportValidity();
      status.dataset.state = 'error';
      status.textContent = t('Fill in your nickname and comment, and tick the box.');
      return;
    }
    var data = {
      nickname: form.elements.nickname.value,
      message: form.elements.message.value,
      website: form.elements.website.value,
      consent: form.elements.consent.checked
    };
    if (replyTo != null) data.parent_id = replyTo;
    button.disabled = true;
    button.textContent = t('Posting…');
    post(form.dataset.endpoint, data).then(function (res) {
      status.dataset.state = res.ok ? 'ok' : 'error';
      status.textContent = t(res.ok ? (res.body.message || 'Posted.') : (res.body.error || 'Something went wrong. Try again in a minute.'));
      if (res.ok) {
        var nick = form.elements.nickname.value;
        form.reset();
        form.elements.nickname.value = nick;
        replyTo = null;
        form.querySelector('.replying').hidden = true;
        load();
      }
    }).catch(function () {
      status.dataset.state = 'error';
      status.textContent = t('Could not reach the server. Check your connection and try again.');
    }).then(function () {
      button.disabled = false;
      button.textContent = t('Post comment');
    });
  });

  load();
})();
