/* Routing, the frame around every signed in page, and the event wiring. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = CQ.esc;

  /* Whether The Grove takes new members. While it is in pre-launch it does not: people who already have an account
     sign in as before, a line above every page says so, and nobody can make a new profile. The database keeps the
     same rule (private.joining_open in supabase/schema.sql). To open The Grove, set this to true and make that answer
     true; SETUP.md says how. */
  CQ.JOINING_OPEN = false;
  CQ.PRELAUNCH = 'The Grove is in pre-launch and is not taking new members yet. If you already have an account, sign in as usual.';

  var ROUTES = [
    [/^$/, 'home', []],
    [/^join\/(orcid|email)$/, 'join', ['method']],
    [/^feed(?:\/(following|all|institution|news))?$/, 'feed', ['scope']],
    [/^people$/, 'people', []],
    [/^u\/([^/]+)(?:\/(posts|experience|publications|data|about))?$/, 'profile', ['id', 'tab']],
    [/^institutions(?:\/(groups))?$/, 'institutions', ['section']],
    [/^i\/([^/]+)(?:\/(groups|people|communities|posts|publications|about)(?:\/([^/]+))?)?$/, 'institution', ['id', 'tab', 'dept']],
    [/^g\/([^/]+)(?:\/(posts|publications|about))?$/, 'lab', ['id', 'tab']],
    [/^communities$/, 'communities', []],
    [/^communities\/all(?:\/(.+))?$/, 'communitiesAll', ['theme']],
    [/^c\/([^/]+)(?:\/([^/]+))?$/, 'communities', ['id', 'channel']],
    [/^views(?:\/(waiting|yours))?(?:\/in\/([^/]+))?$/, 'questions', ['scope', 'topic']],
    [/^q\/([^/]+)$/, 'question', ['id']],
    [/^publications(?:\/(cited))?$/, 'publications', ['sort']],
    [/^conferences(?:\/(past))?(?:\/in\/([^/]+)(?:\/([^/]+))?)?$/, 'conferences', ['when', 'area', 'sub']],
    [/^opportunities(?:\/([a-z]+)(?:\/(closed))?(?:\/region\/([^/]+))?(?:\/in\/([^/]+)(?:\/([^/]+))?)?)?$/, 'opportunities', ['kind', 'when', 'region', 'area', 'sub']],
    [/^resources$/, 'events', []],
    [/^resources\/datasets(?:\/(used))?$/, 'resources', ['sort']],
    [/^resources\/events(?:\/(online))?(?:\/in\/([^/]+)(?:\/([^/]+))?)?$/, 'events', ['when', 'area', 'sub']],
    [/^analytics(?:\/(work|network))?$/, 'analytics', ['scope']],
    [/^messages(?:\/([^/]+))?$/, 'messages', ['id']],
    [/^nearby$/, 'nearby', []],
    [/^search\/(.+)$/, 'search', ['q']],
    [/^settings$/, 'settings', []],
    [/^terms$/, 'terms', []],
    [/^more$/, 'more', []]
  ];
  var TITLES = { feed: 'Feed', people: 'People', profile: 'Profile', institutions: 'Institutions', institution: 'Institution', lab: 'Groups and Labs', analytics: 'Analytics', communities: 'Communities', communitiesAll: 'Communities', questions: 'Views', question: 'Views', publications: 'Opportunities', conferences: 'Opportunities', opportunities: 'Opportunities', resources: 'Resources', events: 'Resources', messages: 'Messages', nearby: 'Nearby', search: 'Search', settings: 'Settings', more: 'More', join: 'Set up your profile', terms: 'Terms of service' };

  /* Addresses that have moved. The old address still leads to the page, and the address bar then shows the new one. */
  var MOVED = [[/^data(\/used)?$/, function (m) { return 'resources/datasets' + (m[1] || ''); }]];
  function moved() {
    var path = window.location.hash.replace(/^#\/?/, '').replace(/\/$/, '');
    for (var i = 0; i < MOVED.length; i++) {
      var m = path.match(MOVED[i][0]);
      if (m) { try { window.history.replaceState(window.history.state, '', '#/' + MOVED[i][1](m)); } catch (e) { window.location.replace('#/' + MOVED[i][1](m)); } return; }
    }
  }

  function parse() {
    var path = window.location.hash.replace(/^#\/?/, '').replace(/\/$/, '');
    for (var i = 0; i < ROUTES.length; i++) {
      var m = path.match(ROUTES[i][0]);
      if (m) {
        var params = {};
        ROUTES[i][2].forEach(function (k, n) { if (m[n + 1] !== undefined) { try { params[k] = decodeURIComponent(m[n + 1]); } catch (e) { params[k] = m[n + 1]; } } });
        return { name: ROUTES[i][1], params: params };
      }
    }
    return null;
  }

  /* The frame: a bar of plain links across the top on wide screens, a tab bar on phones. */
  function topLink(href, key, label, extra) { return '<a href="' + href + '" data-nav="' + key + '">' + label + (extra || '') + '</a>'; }
  function tabLink(href, key, icon, label, extra) { return '<a href="' + href + '" data-nav="' + key + '">' + CQ.icon(icon) + '<span>' + label + '</span>' + (extra || '') + '</a>'; }
  function meCard(me) {
    return '<a class="me" href="#/u/' + esc(me.id) + '"><span class="me__text"><b>' + esc(me.name) + '</b><small>' + esc(me.institution_name || 'Your profile') + '</small></span></a>';
  }
  function searchForm(id) {
    return '<form class="search" data-form="search" role="search"><label class="sr" for="' + id + '">Search The Grove</label>' + CQ.icon('search') + '<input id="' + id + '" name="q" type="search" placeholder="Search" autocomplete="off"></form>';
  }
  function shellHTML(me) {
    var preview = CQ.store.mode === 'local' ? '<button class="pill" type="button" data-act="preview-info">Preview</button>' : '';
    var unread = '<span class="count" data-unread hidden></span>', asks = '<span class="count" data-asks hidden></span>';
    var corner = me ? '<details class="menu"><summary aria-label="Your account" data-me-av>' + CQ.avatar(me, '', true) + '</summary>' +
      '<div class="menu__list"><div data-me>' + meCard(me) + '</div><a href="#/analytics/work">Your analytics</a><a href="#/settings">Settings</a><button type="button" data-act="signout">Sign out</button></div></details>' :
      '<button class="btn btn--small" type="button" data-act="sign-in">Sign in</button>';
    return '<div class="shell">' +
      '<header class="topnav"><div class="topnav__brand">' + CQ.brand(false, me ? '#/feed' : '#/') + preview + '</div>' +
        '<nav class="topnav__links" aria-label="Main">' + topLink('#/feed', 'feed', 'Feed') + topLink('#/people', 'people', 'People') + topLink('#/institutions', 'institutions', 'Institutions') +
          topLink('#/communities', 'communities', 'Communities', asks) + topLink('#/views', 'questions', 'Views') + topLink('#/opportunities', 'opportunities', 'Opportunities') + topLink('#/resources', 'resources', 'Resources') + topLink('#/analytics', 'analytics', 'Analytics') + topLink('#/messages', 'messages', 'Messages', unread) + topLink('#/nearby', 'nearby', 'Nearby', '<span class="soon">soon</span>') + '</nav>' +
        '<div class="topnav__side">' + searchForm('q-nav') + corner + '</div>' +
      '</header>' +
      '<div class="topbar">' + CQ.brand(false, me ? '#/feed' : '#/') + searchForm('q-top') + (me ? preview : '<button class="btn btn--small" type="button" data-act="sign-in">Sign in</button>') + '</div>' +
      '<div class="main"><main id="view" class="view" tabindex="-1"></main></div>' +
      '<nav class="tabbar" aria-label="Main">' + tabLink('#/feed', 'feed', 'feed', 'Feed') + tabLink('#/people', 'people', 'people', 'People') + tabLink('#/communities', 'communities', 'hash', 'Communities', asks) +
        tabLink('#/messages', 'messages', 'msg', 'Messages', unread) + tabLink('#/more', 'more', 'more', 'More') + '</nav>' +
    '</div>';
  }
  function syncMe(me) {
    var slot = document.querySelector('[data-me]'); if (slot) slot.innerHTML = meCard(me);
    var av = document.querySelector('[data-me-av]'); if (av) av.innerHTML = CQ.avatar(me, '', true);
  }
  function closeMenu() { var m = document.querySelector('.menu[open]'); if (m) m.removeAttribute('open'); }
  CQ.actions['preview-info'] = function () {
    CQ.modal('The Grove is in preview', '<p class="muted" style="margin-bottom:10px">Profiles, groups, labs, data and opportunities marked Sample are examples that show how the network looks. Anything you add is kept in this browser for now and goes nowhere else.</p>' +
      '<p class="muted">Profile and paper lookups go to OpenAlex, and institution lookups go to the Research Organization Registry.</p>' +
      '<div class="formactions"><button class="btn" type="button" data-act="modal-close">Carry on</button><button class="btn btn--line" type="button" data-act="start-again">Start again</button></div>');
  };
  /* What needs an account. Everything else can be read by anyone. */
  var ACCOUNT_ACTIONS = ['like', 'delete-post', 'follow', 'follow-hero', 'dm-open', 'dm-new', 'inst-add', 'inst-mine', 'lab-add', 'lab-join', 'lab-remove', 'conf-going', 'conf-remove',
    'community-new', 'community-join', 'community-leave', 'community-ask', 'community-unask', 'community-asks', 'ask-answer', 'member-remove', 'channel-new', 'nearby-notify', 'import-lookup', 'import-scholar', 'pub-remove', 'data-add', 'data-use', 'data-remove', 'cover-remove', 'opp-add', 'opp-interest', 'opp-remove',
    'event-add', 'event-remove', 'exp-add', 'exp-edit', 'exp-remove', 'q-edit', 'q-remove', 'a-edit', 'a-remove'];
  var ACCOUNT_FORMS = ['post', 'comment', 'channel-send', 'dm-send', 'community-new', 'channel-new', 'inst-create', 'lab-create', 'data-add', 'opp-add', 'event-add', 'settings-profile', 'exp-save', 'question', 'question-edit', 'answer', 'answer-edit'];
  /* Whether signing in through orcid.org is on offer: always in the preview, and on the hosted site once it is set up. */
  CQ.orcidOn = function () { return CQ.store.mode === 'local' || !!(window.COLLOQUY_CONFIG || {}).orcidProvider; };
  CQ.signInChoices = function () {
    var orcid = CQ.orcidOn();
    return '<div class="formactions">' + (orcid ? '<a class="btn" href="#/join/orcid">Sign in with ORCID</a>' : '') + '<a class="btn' + (orcid ? ' btn--line' : '') + '" href="#/join/email">' + (CQ.JOINING_OPEN ? 'Continue with email' : 'Sign in with email') + '</a>' +
      (CQ.store.mode === 'local' ? '<button class="linkbtn" type="button" data-act="sample-in">Try it as a sample member</button>' : '') + '</div>';
  };
  CQ.askSignIn = function () {
    CQ.modal('Sign in to take part', '<p class="muted">Everything on The Grove can be read without an account. To post, follow, message, join or add something, sign in first.</p>' +
      (CQ.JOINING_OPEN ? '' : '<p class="note" style="margin:14px 0 0">' + CQ.PRELAUNCH + '</p>') + CQ.signInChoices());
  };
  CQ.actions['sign-in'] = function () { CQ.askSignIn(); };
  CQ.actions['sample-in'] = function () {
    CQ.store.signInSample().then(function () { CQ.closeModal(); if (parse() && parse().name === 'home') return CQ.go('#/feed'); return CQ.render({ keepScroll: true }); });
  };
  function signInPage(name) {
    var what = { messages: ['Sign in to read and send messages', 'Messages are private, between you and one other researcher.'], settings: ['Sign in to change your settings', 'Your profile, your publications and your data are managed here.'] }[name] || ['Sign in to see this page', ''];
    return CQ.pageHead(TITLES[name] || 'The Grove') + '<div class="empty"><b>' + what[0] + '</b><p>' + what[1] + '</p>' + CQ.signInChoices() + '</div>';
  }
  CQ.actions.jump = function (el) {
    var to = document.getElementById(el.dataset.to); if (!to) return;
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    to.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  };
  function setNav(key) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (a) {
      if (a.dataset.nav === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  /* Unread messages beside Messages, and beside Communities the people waiting to be let into a private community
     that the member started. */
  CQ.updateUnread = function () {
    function show(sel, n, label) { Array.prototype.forEach.call(document.querySelectorAll(sel), function (el) { el.textContent = n; el.hidden = !n; if (label) el.setAttribute('aria-label', label(n)); }); }
    return Promise.all([CQ.store.unreadCount(), CQ.store.asksCount()]).then(function (r) {
      show('[data-unread]', r[0]);
      show('[data-asks]', r[1], function (n) { return CQ.plural(n, 'request', 'requests') + ' to join'; });
    });
  };
  CQ.reloadMe = function () {
    return CQ.store.me().then(function (me) {
      CQ.me = me;
      if (me) syncMe(me);
      return me;
    });
  };

  var seq = 0, shellFor = null, ready = false;
  CQ.render = function (opts) {
    opts = opts || {};
    if (!ready) return Promise.resolve();   /* the address can change while the hosted site is still starting */
    moved();
    var mine = ++seq, route = parse(), app = document.getElementById('app');
    closeMenu();
    return CQ.store.me().then(function (me) {
      if (mine !== seq) return;
      CQ.me = me;
      if (!route) return CQ.go(me ? '#/feed' : '#/');
      var view = CQ.views[route.name];
      /* The front page and the pages for setting up a profile are for visitors. Nothing else is closed to them. */
      if (view.public && me) return CQ.go('#/feed');
      /* Hosted: someone who has signed in but has no profile yet lands on the front page, and goes on to make one. */
      if (!me && route.name === 'home' && CQ.backend && CQ.backend.signedIn() && !opts.stay) return CQ.go('#/join/' + (CQ.backend.who().orcid ? 'orcid' : 'email'));
      document.title = TITLES[route.name] ? TITLES[route.name] + ' | The Grove' : 'The Grove: a community for academics, researchers and staff';

      if (view.bare) {
        shellFor = null;
        return Promise.resolve(view.render(route.params)).then(function (html) {
          if (mine !== seq) return;
          app.innerHTML = html;
          if (!opts.keepScroll) window.scrollTo(0, 0);
        });
      }
      var who = me ? me.id : 'visitor';
      if (shellFor !== who) { app.innerHTML = shellHTML(me); shellFor = who; CQ.updateUnread(); }
      else if (me) syncMe(me);
      var key = view.nav || '';
      if (route.name === 'institution' || route.name === 'lab') key = 'institutions';
      setNav(key);
      var root = document.getElementById('view'), wall = !!view.account && !me;
      return Promise.resolve(wall ? signInPage(route.name) : view.render(route.params)).then(function (html) {
        if (mine !== seq) return;
        root.className = 'view' + (view.flush && !wall ? ' view--flush' : '');
        root.parentNode.classList.toggle('main--fixed', !!view.fixed && !wall);
        root.innerHTML = html;
        if (!opts.keepScroll) { window.scrollTo(0, 0); if (opts.focus) { try { root.focus({ preventScroll: true }); } catch (e) { /* older browsers */ } } }
        if (view.mount && !wall) view.mount(root, route.params, opts);
      });
    }).catch(function (e) {
      if (window.console) console.error(e);
      CQ.toast('Something went wrong while loading this page');
    });
  };
  CQ.refresh = function () { return CQ.render({ keepScroll: true }); };
  CQ.go = function (hash) {
    if (window.location.hash === hash || (hash === '#/' && !window.location.hash)) return CQ.render();
    window.location.hash = hash;
  };

  /* One listener per kind of event; elements say what they do with data attributes. */
  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    var act = el.dataset.act;
    if (act === 'modal-close') return CQ.closeModal();
    if (act === 'modal-backdrop') { if (e.target === el) CQ.closeModal(); return; }
    if (!CQ.me && ACCOUNT_ACTIONS.indexOf(act) !== -1) { e.preventDefault(); return CQ.askSignIn(); }
    if (CQ.actions[act]) { if (el.tagName === 'A') e.preventDefault(); CQ.actions[act](el, e); }
  });
  document.addEventListener('submit', function (e) {
    var form = e.target.closest ? e.target.closest('form[data-form]') : null;
    if (!form) return;
    e.preventDefault();
    if (!CQ.me && ACCOUNT_FORMS.indexOf(form.dataset.form) !== -1) return CQ.askSignIn();
    if (CQ.forms[form.dataset.form]) CQ.forms[form.dataset.form](form, e);
  });
  document.addEventListener('input', function (e) {
    var el = e.target; if (el && el.dataset && el.dataset.input && CQ.inputs[el.dataset.input]) CQ.inputs[el.dataset.input](el, e);
  });
  document.addEventListener('change', function (e) {
    var el = e.target; if (el && el.dataset && el.dataset.change && CQ.changes[el.dataset.change]) CQ.changes[el.dataset.change](el, e);
  });
  document.addEventListener('dragover', function (e) {
    var d = e.target.closest ? e.target.closest('[data-drop]') : null; if (!d) return;
    e.preventDefault(); d.classList.add('is-over');
  });
  document.addEventListener('dragleave', function (e) {
    var d = e.target.closest ? e.target.closest('[data-drop]') : null; if (d) d.classList.remove('is-over');
  });
  document.addEventListener('drop', function (e) {
    var d = e.target.closest ? e.target.closest('[data-drop]') : null; if (!d) return;
    e.preventDefault(); d.classList.remove('is-over');
    var input = d.querySelector('input[type=file]');
    if (input && e.dataTransfer && e.dataTransfer.files.length) CQ.changes[input.dataset.change]({ files: e.dataTransfer.files, closest: function (s) { return input.closest(s); } });
  });

  document.addEventListener('click', function (e) { if (!(e.target.closest && e.target.closest('.menu'))) closeMenu(); });
  window.addEventListener('hashchange', function () { CQ.closeModal(); CQ.render({ focus: true }); if (ready && CQ.backend) CQ.backend.freshen(); });
  CQ.store.onChange(function (type) {
    if (type === 'dm' || type === 'unread' || type === 'asks') CQ.updateUnread();
    /* Hosted: something new arrived from the database. Show it, unless that would disturb someone who is writing. */
    if (type === 'remote') {
      CQ.updateUnread();
      var at = document.activeElement, typing = at && /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) && at.type !== 'search' && (at.value || at.tagName === 'SELECT');
      if (!typing && !document.querySelector('.modal') && !(CQ.movingPhoto && CQ.movingPhoto())) CQ.render({ keepScroll: true, stay: true });
    }
  });
  /* Hosted: a change the database refused, in a place that had no answer of its own for that. */
  window.addEventListener('unhandledrejection', function (e) {
    if (!(e.reason && e.reason.colloquy)) return;
    e.preventDefault(); CQ.toast(e.reason.message); CQ.render({ keepScroll: true, stay: true });
  });
  /* While The Grove is in pre-launch, a line above every page says so. */
  if (!CQ.JOINING_OPEN) {
    var notice = document.createElement('p');
    notice.className = 'prelaunch'; notice.setAttribute('role', 'note');
    notice.textContent = 'The Grove is in pre-launch and is not accepting sign-ups yet. Members who already have an account can still sign in.';
    document.body.insertBefore(notice, document.getElementById('app'));
  }
  /* Hosted: the first reading of the database can take a moment on a slow connection. Say so, but only if it does. */
  var opening = CQ.store.mode === 'supabase' ? window.setTimeout(function () {
    if (!ready) document.getElementById('app').innerHTML = '<p class="starting" role="status">Opening The Grove</p>';
  }, 700) : null;
  CQ.store.init().then(function () {
    window.clearTimeout(opening);
    ready = true;
    CQ.render();
    if (CQ.backend && CQ.backend.problem) CQ.toast('Signing in did not finish: ' + CQ.backend.problem);
  }, function (e) {
    window.clearTimeout(opening);
    if (window.console) console.error(e);
    document.getElementById('app').innerHTML = '<div class="view" style="padding-top:var(--pad)"><div class="empty"><b>The Grove could not be loaded</b><p>' + esc(e && e.message ? e.message : 'Check your connection and try again.') + '</p>' +
      '<button class="btn" type="button" onclick="window.location.reload()">Try again</button></div></div>';
  });
})();
