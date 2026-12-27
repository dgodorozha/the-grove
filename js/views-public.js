/* The front page, signing in and setting up a profile. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = CQ.esc;
  CQ.views = CQ.views || {}; CQ.actions = CQ.actions || {}; CQ.forms = CQ.forms || {}; CQ.inputs = CQ.inputs || {}; CQ.changes = CQ.changes || {};

  CQ.views.home = {
    public: true, flush: true,
    render: function () {
      return Promise.all([CQ.store.people({}), CQ.store.communities()]).then(function (r) {
        /* The preview shows its sample people. The hosted site shows its members. */
        var hosted = CQ.store.mode === 'supabase', orcid = CQ.orcidOn();
        var people = r[0].filter(function (p) { return hosted ? !p.sample : p.sample; }).sort(function (a, b) { return b.followers - a.followers; }).slice(0, 4);
        var comms = r[1].slice(0, 4);
        var inside = hosted && !people.length && !comms.length ? '' :
          '<section class="band" id="who"><h2 class="band__title">A look inside</h2><div><div class="duo">' +
            '<div><h3>' + (hosted ? 'People on The Grove' : 'Example profiles') + '</h3><ul class="list list--tight">' + people.map(function (p) {
              return '<li class="row">' + CQ.avatar(p, '', true) + '<div class="row__body"><div class="row__name">' + esc(p.name) + '</div><div class="row__sub">' + esc(p.title) + '</div><div class="row__inst">' + esc(p.institution_name) + '</div></div></li>';
            }).join('') + '</ul></div>' +
            '<div><h3>' + (hosted ? 'Communities' : 'Example communities') + '</h3><ul class="list list--tight">' + comms.map(function (c) {
              return '<li><div class="row__name">' + esc(c.name) + '</div><div class="row__sub">' + esc(c.description) + '</div><div class="row__meta">' + esc(c.theme) + ', ' + CQ.plural(c.memberCount, 'member', 'members') + '</div></li>';
            }).join('') + '</ul></div>' +
            '</div><p style="margin-top:32px"><a class="btn" href="#/feed">Look around first</a></p></div></section>';
        return '<div class="public">' +
          '<section class="intro"><h1 class="display">A community for academics, researchers and staff</h1></section>' +
          /* The picture is a grove in three dimensions, which js/grove.js draws on the canvas once the page is up. */
          '<section class="stage">' +
            '<div class="stage__text"><p>The Grove</p>' +
              (orcid ? '<a class="arrow" href="#/join/orcid">Sign in with ORCID' + CQ.orcidMark + '</a>' : '') +
              '<a class="arrow" href="#/join/email">' + (CQ.JOINING_OPEN ? 'Continue with email' : 'Sign in with email') + '</a>' +
              '<a class="arrow" href="#/feed">Look around first</a></div>' +
            '<div class="stage__scene"><canvas class="stage__grove" role="img" tabindex="0" aria-label="People reading and talking under a tree">People reading and talking under a tree</canvas>' +
              '<p class="stage__hint" aria-hidden="true"><span>Drag to turn</span><span>Turn with the left and right arrow keys</span></p></div>' +
          '</section>' +
          '<section class="band" id="what"><h2 class="band__title">What it does</h2><div>' +
            '<p class="band__lead">A profile on The Grove is your research record: where you work, what you have published and what you are working on now. Around it are the people you follow, the pages of institutions and the communities where a field talks.</p>' +
            '<div class="three">' +
              '<div><h3>Bring your record with you</h3><p>' + (orcid ? 'Sign in with ORCID or email.' : 'Sign in with your email address.') + ' Your affiliation, topics and publications are looked up from your ORCID iD or your name, or read from the file that Google Scholar lets you export.</p></div>' +
              '<div><h3>Talk by theme</h3><p>Communities are organised around a field or a method, with channels for papers, questions and data. Direct messages are private and one to one.</p></div>' +
              '<div><h3>Find your institution</h3><p>ETH Zurich, Oxford, Cambridge, Imperial, LSE, UCL, Queen Mary and King\u2019s have pages in their own colours, listing their people, posts and publications. Research groups and labs have pages of their own, and any other university, group or lab can be added.</p></div>' +
            '</div></div></section>' +
          inside +
          '<footer class="foot"><span>The Grove</span><span>Profile and paper lookups use OpenAlex. Institution lookups use the Research Organization Registry. <a href="#/terms">Terms of service</a></span></footer>' +
        '</div>';
      });
    },
    /* The grove is built and drawn a moment after the words are on the screen, so that it never holds them up. */
    mount: function (root) {
      var canvas = root.querySelector('.stage__grove');
      if (canvas && CQ.grove) window.setTimeout(function () { if (document.documentElement.contains(canvas)) CQ.grove.mount(canvas); }, 30);
    }
  };

  /* Signing in and setting up ---------------------------------------------------- */
  var J = null;
  function freshJoin(method) {
    return { method: method, step: 'account', name: '', email: '', orcid: '', sent: false, picked: null, pubs: [], source: '', scholar_url: '', mode: 'name', results: null, busy: false, error: '', notice: '',
      redraw: function () { redraw(J.step === 'import' && J.mode === 'name' ? 'input[name=q]' : null); } };
  }

  function sideHTML(step) {
    function s(n, label, line) { return '<li' + (n === step ? ' aria-current="step"' : '') + '><b>' + label + '</b><span>' + line + '</span></li>'; }
    /* In pre-launch the page is for signing in only. */
    if (!CQ.JOINING_OPEN) return '<aside class="welcome__side">' + CQ.brand(true, '#/') + '<h1>Sign in</h1><p>' + esc(CQ.PRELAUNCH) + '</p></aside>';
    return '<aside class="welcome__side">' + CQ.brand(true, '#/') +
      '<h1>Set up your profile</h1><p>Three short steps. You can change everything afterwards.</p>' +
      '<ol class="welcome__steps">' + s('account', 'Sign in', CQ.orcidOn() ? 'ORCID or email' : 'A code sent to your email') + s('import', 'Import', 'Papers and affiliation') + s('details', 'Check', 'Your details') + '</ol></aside>';
  }
  function errorHTML() { return J.error ? '<p class="note note--warn" role="alert">' + esc(J.error) + '</p>' : ''; }

  /* The hosted site: signing in proves who someone is, through orcid.org or a code sent to their email. */
  function hostedAccountHTML() {
    if (J.method === 'orcid' && CQ.orcidOn()) {
      return '<h2>Sign in with ORCID</h2>' +
        '<p class="note">You sign in at orcid.org and come straight back. The Grove receives your ORCID iD and your name, and nothing else.</p>' + errorHTML() +
        '<div class="formactions"><button class="btn" type="button" data-act="join-orcid-go"' + (J.busy ? ' disabled' : '') + '>' + (J.busy ? 'Going to orcid.org' : 'Continue to orcid.org') + '</button><a href="#/join/email">Use email instead</a></div>';
    }
    if (J.sent) {
      return '<h2>Check your email</h2>' +
        '<p class="note">A code is on its way to ' + esc(J.email) + '. Enter it here. The link in the same email works too.</p>' + errorHTML() +
        '<form data-form="join-code" novalidate><label class="field"><span>Code</span><input class="input input--code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required></label>' +
        '<div class="formactions"><button class="btn" type="submit"' + (J.busy ? ' disabled' : '') + '>' + (J.busy ? 'Checking' : 'Continue') + '</button>' +
        '<button class="linkbtn" type="button" data-act="join-resend">Send a new code</button><button class="linkbtn" type="button" data-act="join-other-email">Use a different address</button></div></form>';
    }
    var open = CQ.JOINING_OPEN;
    return '<h2>' + (open ? 'Continue with email' : 'Sign in with email') + '</h2>' +
      '<p class="note">' + (open ? 'A code is sent to your address to check that it is yours. There is no password, and your address is never shown to other members.' :
        'A code is sent to the address you joined with. There is no password, and your address is never shown to other members.') + '</p>' + errorHTML() +
      '<form data-form="join-email" novalidate><label class="field"><span>Email</span><input class="input" type="email" name="email" autocomplete="email" value="' + esc(J.email) + '" required>' + (open ? '<small>A university address is a good choice if you have one.</small>' : '') + '</label>' +
      '<div class="formactions"><button class="btn" type="submit"' + (J.busy ? ' disabled' : '') + '>' + (J.busy ? 'Sending the code' : 'Send me a code') + '</button>' + (CQ.orcidOn() ? '<a href="#/join/orcid">Sign in with ORCID instead</a>' : '') + '</div></form>';
  }
  function accountHTML() {
    if (CQ.store.mode === 'supabase') return hostedAccountHTML();
    if (J.method === 'orcid') {
      return '<h2>Sign in with ORCID</h2>' +
        '<p class="note">Enter your ORCID iD and The Grove looks up your public record. Signing in through orcid.org itself is not switched on yet.</p>' + errorHTML() +
        '<form data-form="join-orcid" novalidate><label class="field"><span>ORCID iD</span><input class="input" name="orcid" inputmode="numeric" autocomplete="off" placeholder="0000-0002-1825-0097" value="' + esc(J.orcid) + '" required><small>Sixteen digits in four groups. You will find it on your ORCID record.</small></label>' +
        '<div class="formactions"><button class="btn" type="submit"' + (J.busy ? ' disabled' : '') + '>' + (J.busy ? 'Looking you up' : 'Continue') + '</button><a href="#/join/email">I do not have an ORCID iD</a></div></form>';
    }
    return '<h2>' + (CQ.JOINING_OPEN ? 'Continue with email' : 'Sign in with email') + '</h2>' +
      '<p class="note">No email is sent and there is no password yet. For now your account is kept in this browser.</p>' + errorHTML() +
      '<form data-form="join-email" novalidate><label class="field"><span>Full name</span><input class="input" name="name" autocomplete="name" value="' + esc(J.name) + '" required></label>' +
      '<label class="field"><span>Email</span><input class="input" type="email" name="email" autocomplete="email" value="' + esc(J.email) + '" required><small>A university address makes it easier for colleagues to recognise you.</small></label>' +
      '<div class="formactions"><button class="btn" type="submit">Continue</button><a href="#/join/orcid">Sign in with ORCID instead</a></div></form>';
  }

  CQ.importUI = {
    resultsHTML: function (list, act) {
      if (!list) return '';
      if (!list.length) return '<div class="empty" style="margin-top:16px"><b>Nobody found under that name</b><p>Try the spelling used on your papers, or use your ORCID iD.</p></div>';
      return '<ul class="results">' + list.map(function (a, i) {
        var where = a.institution ? a.institution.name : 'No affiliation listed';
        return '<li><div class="row__body"><div class="row__name">' + esc(a.name) + '</div><div class="row__sub">' + esc(where) + (a.topics.length ? '. ' + esc(a.topics.slice(0, 2).join(', ')) : '') + '</div>' +
          '<div class="row__meta">' + CQ.plural(a.works, 'work', 'works') + ', h-index ' + CQ.num(a.h) + (a.orcid ? ', ORCID ' + esc(a.orcid) : '') + '</div></div>' +
          '<button class="btn btn--small" type="button" data-act="' + act + '" data-i="' + i + '">This is me</button></li>';
      }).join('') + '</ul>';
    },
    searchHTML: function (value, busy) {
      return '<form data-form="oa-search" novalidate><label class="field"><span>Your name or ORCID iD</span><input class="input" name="q" autocomplete="off" value="' + esc(value || '') + '" placeholder="As it appears on your papers" required></label>' +
        '<button class="btn" type="submit"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Searching' : 'Search') + '</button></form>';
    },
    scholarHTML: function (url) {
      return '<ol class="steps-ol"><li>Open your Google Scholar profile while signed in.</li><li>Tick the box above your list of articles to select them all.</li><li>Choose Export, then BibTeX or CSV, and save the file.</li><li>Add the file here.</li></ol>' +
        '<label class="drop" data-drop><input class="sr" type="file" accept=".bib,.csv,.ris,.enw,.txt,text/plain,text/csv" data-change="scholar-file"><b>Choose the exported file</b>or drop it here. BibTeX, CSV, RefMan and EndNote files all work.</label>' +
        '<label class="field" style="margin-top:16px"><span>Link to your Google Scholar profile (optional)</span><input class="input" name="scholar_url" data-input="scholar-url" placeholder="https://scholar.google.com/citations?user=" value="' + esc(url || '') + '"><small>Shown on your profile so that people can find your Scholar page.</small></label>';
    }
  };

  function importHTML() {
    function c(mode, label, line) { return '<button type="button" data-act="join-mode" data-mode="' + mode + '" aria-pressed="' + (J.mode === mode) + '"><b>' + label + '</b><span>' + line + '</span></button>'; }
    var body = '';
    if (J.mode === 'name') body = CQ.importUI.searchHTML(J.query !== undefined ? J.query : J.name, J.busy) + CQ.importUI.resultsHTML(J.results, 'join-pick');
    else if (J.mode === 'scholar') body = CQ.importUI.scholarHTML(J.scholar_url) + (J.source === 'scholar' && J.pubs.length ? '<p class="note">' + CQ.plural(J.pubs.length, 'publication', 'publications') + ' read from the file.</p><div class="formactions"><button class="btn" type="button" data-act="join-next">Continue</button></div>' : '');
    return '<h2>Bring in your publications</h2>' + (J.notice ? '<p class="note">' + esc(J.notice) + '</p>' : '') + errorHTML() +
      '<div class="choice">' + c('name', 'Look me up', 'by name or ORCID iD') + c('scholar', 'Google Scholar', 'from an export file') + c('skip', 'Skip for now', 'start with a blank profile') + '</div>' + body + leaveHTML();
  }

  /* In pre-launch, someone who has signed in but has no profile cannot make one yet. */
  function closedHTML() {
    return '<h2>The Grove is not taking new members yet</h2><p class="note">It is in pre-launch. Your profile can be made once it opens.</p>' + errorHTML() + leaveHTML();
  }
  function stepHTML() { return J.step === 'closed' ? closedHTML() : J.step === 'account' ? accountHTML() : J.step === 'import' ? importHTML() : detailsHTML(); }

  /* Hosted: someone who has signed in but not yet made a profile can change their mind. */
  function leaveHTML() {
    return CQ.store.mode === 'supabase' ? '<p class="faint" style="margin-top:22px">Signed in as ' + esc(J.email || (J.orcid ? 'ORCID ' + J.orcid : 'a new member')) + '. <button class="linkbtn" type="button" data-act="join-leave">Sign out</button></p>' : '';
  }
  /* The three questions at the end of joining, in this order: news by email, which is left unticked and is up to the
     member; the terms of service; and being 16 or over. The last two are needed for a profile. */
  function agreeHTML() {
    return '<fieldset class="agree"><legend class="sr">Before your profile is made</legend>' +
      '<label class="agree__row"><input type="checkbox" name="news_emails"><span>I agree to receive emails from The Grove about new features, events and news. I can stop them at any time in Settings.</span></label>' +
      '<label class="agree__row"><input type="checkbox" name="terms"><span>I agree to the <a href="#/terms" target="_blank" rel="noopener">terms of service</a>.</span></label>' +
      '<label class="agree__row"><input type="checkbox" name="over_16"><span>I am 16 or over.</span></label>' +
      '<p class="note note--warn" role="alert" data-agree-error hidden></p></fieldset>';
  }
  CQ.detailsFormHTML = function (d, formName, submitLabel, extra) {
    var instName = d.institution ? d.institution.name : '';
    return '<form data-form="' + formName + '" novalidate>' +
      '<div class="formrow"><label class="field"><span>Name</span><input class="input" name="name" value="' + esc(d.name || '') + '" required></label>' +
      '<label class="field"><span>Position</span><input class="input" name="title" value="' + esc(d.title || '') + '" placeholder="Research Fellow in Statistics"></label></div>' +
      '<div class="field suggest"><label class="label" for="f-inst">Institution</label><input class="input" id="f-inst" name="institution" autocomplete="off" data-input="inst-suggest" value="' + esc(instName) + '" data-inst="' + esc(d.institution ? JSON.stringify(d.institution) : '') + '" placeholder="Start typing the name"><div class="suggest__list" hidden></div></div>' +
      '<label class="field"><span>Research areas</span><input class="input" name="fields" value="' + esc((d.fields || []).join(', ')) + '" placeholder="Covariance estimation, Benchmarking"><small>Separate them with commas. Up to five.</small></label>' +
      '<label class="field"><span>About you</span><textarea class="textarea" name="bio" placeholder="What you work on, in a sentence or two">' + esc(d.bio || '') + '</textarea></label>' +
      '<div class="formrow"><label class="field"><span>ORCID iD</span><input class="input" name="orcid" value="' + esc(d.orcid || '') + '" placeholder="0000-0000-0000-0000"></label>' +
      '<label class="field"><span>Google Scholar profile</span><input class="input" name="scholar_url" value="' + esc(d.scholar_url || '') + '" placeholder="https://scholar.google.com/citations?user="></label></div>' +
      '<label class="field"><span>Website</span><input class="input" name="website" value="' + esc(d.website || '') + '" placeholder="https://"></label>' +
      (extra || '') + '<div class="formactions"><button class="btn" type="submit">' + submitLabel + '</button></div></form>';
  };
  CQ.readDetailsForm = function (form) {
    var f = form.elements, instEl = f.institution, picked = null;
    try { picked = instEl.dataset.inst ? JSON.parse(instEl.dataset.inst) : null; } catch (e) { picked = null; }
    var typed = instEl.value.trim();
    if (picked && picked.name !== typed) picked = null;
    var site = f.website.value.trim();
    if (site && !/^https?:\/\//i.test(site)) site = 'https://' + site;
    var orcid = (f.orcid.value.match(CQ.orcidPattern) || [])[1] || '';
    return {
      name: f.name.value.trim(), title: f.title.value.trim(), institution: picked || (typed ? { name: typed } : null),
      fields: f.fields.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 5),
      bio: f.bio.value.trim(), orcid: orcid.toUpperCase(), scholar_url: CQ.importers.scholar.profileUrl(f.scholar_url.value), website: site
    };
  };

  function detailsHTML() {
    var a = J.picked, d = {
      name: (a && a.name) || J.name, title: '', bio: '', website: '', orcid: (a && a.orcid) || J.orcid, scholar_url: J.scholar_url,
      fields: a ? a.topics : [], institution: a && a.institution ? { name: a.institution.name, ror: a.institution.ror } : null
    };
    var found = J.pubs.length ? CQ.plural(J.pubs.length, 'publication', 'publications') + ' will be added to your profile.' : 'No publications yet. You can import them later from Settings.';
    return '<h2>Check your details</h2><p class="note">' + found + '</p>' + errorHTML() + CQ.detailsFormHTML(d, 'join-details', 'Create my profile', agreeHTML()) +
      '<p style="margin-top:14px"><button class="linkbtn" type="button" data-act="join-back">Back to importing</button></p>' + leaveHTML();
  }

  CQ.views.join = {
    public: true, bare: true,
    render: function (p) {
      if (!J || J.method !== p.method) { var sent = J && J.sent && p.method === 'email' ? J.email : ''; J = freshJoin(p.method); if (sent) { J.email = sent; J.sent = true; } }
      return (CQ.store.mode === 'supabase' && J.step === 'account' ? CQ.store.session() : Promise.resolve(null)).then(function (who) {
        /* Hosted: back from orcid.org or from the link in the email, signed in but with no profile yet. Go on from there. */
        if (who && !CQ.JOINING_OPEN) { J.email = who.email; J.sent = false; J.step = 'closed'; }
        else if (who) {
          J.email = who.email; J.sent = false; J.step = 'import';
          if (who.orcid) { J.orcid = who.orcid; J.name = who.name; J.busy = true; J.notice = 'Looking up the public record for ORCID ' + who.orcid + '.'; window.setTimeout(lookupOrcid, 0); }
        }
        return '<div class="welcome">' + sideHTML(J.step) + '<main class="welcome__main" id="join-main">' + stepHTML() + '</main></div>';
      });
    }
  };
  function redraw(focusSel) {
    var main = document.getElementById('join-main'); if (!main) return;
    main.innerHTML = stepHTML();
    var side = document.querySelector('.welcome__side'); if (side) side.outerHTML = sideHTML(J.step);
    var el = focusSel ? main.querySelector(focusSel) : main.querySelector('h2');
    if (el) { if (!focusSel) el.setAttribute('tabindex', '-1'); el.focus(); }
    window.scrollTo(0, 0);
  }
  function lookupFailed(e) {
    return e && (e.status === 429 || e.status === 403) ? 'The lookup service is not taking more requests just now. Try again later, or skip this step and import from Settings.' : 'The lookup service could not be reached. Check your connection, or skip this step and import later.';
  }

  CQ.forms['join-orcid'] = function (form) {
    var m = form.elements.orcid.value.match(CQ.orcidPattern);
    J.orcid = form.elements.orcid.value.trim(); J.error = '';
    if (!m) { J.error = 'That does not look like an ORCID iD. It has sixteen digits in four groups, such as 0000-0002-1825-0097.'; return redraw('input[name=orcid]'); }
    J.orcid = m[1].toUpperCase();
    CQ.store.signInExisting({ orcid: J.orcid }).then(function (known) {
      if (known) { J = null; CQ.go('#/feed'); CQ.toast('Welcome back, ' + known.name.split(' ')[0]); return; }
      if (!CQ.JOINING_OPEN) { J.error = 'There is no account for that ORCID iD. The Grove is in pre-launch and is not taking new members yet.'; return redraw('input[name=orcid]'); }
      J.busy = true; redraw('button[type=submit]');
      return lookupOrcid();
    });
  };
  function lookupOrcid() {
    return CQ.importers.openalex.byOrcid(J.orcid).then(function (a) {
      J.busy = false;
      if (!a) { J.step = 'import'; J.mode = 'name'; J.notice = 'No public record was found for that ORCID iD. Search by name, use a Google Scholar export, or skip this step.'; return redraw(); }
      return pick(a);
    }).catch(function (e) { J.busy = false; J.step = 'import'; J.mode = 'name'; J.error = lookupFailed(e); redraw(); });
  }
  /* Hosted: the code goes out, comes back, and the person is either welcomed back or carries on to a profile. */
  function sendCode() {
    J.busy = true; J.error = ''; redraw('button[type=submit]');
    return CQ.store.sendCode(J.email).then(function () { J.busy = false; J.sent = true; redraw('input[name=code]'); })
      .catch(function (e) { J.busy = false; J.error = e.message; redraw(J.sent ? 'input[name=code]' : 'input[name=email]'); });
  }
  CQ.forms['join-code'] = function (form) {
    var code = form.elements.code.value.replace(/\s+/g, '');
    if (!/^\d{6,10}$/.test(code)) { J.error = 'Enter the code from the email. It is all digits.'; return redraw('input[name=code]'); }
    J.busy = true; J.error = ''; redraw('button[type=submit]');
    CQ.store.verifyCode(J.email, code).then(function (known) {
      if (known) { J = null; CQ.go('#/feed'); CQ.toast('Welcome back, ' + known.name.split(' ')[0]); return; }
      J.busy = false; J.sent = false; J.step = CQ.JOINING_OPEN ? 'import' : 'closed'; redraw();
    }).catch(function (e) { J.busy = false; J.error = e.message; redraw('input[name=code]'); });
  };
  CQ.actions['join-resend'] = function () { sendCode().then(function () { if (!J.error) CQ.toast('A new code is on its way'); }); };
  CQ.actions['join-other-email'] = function () { J.sent = false; J.error = ''; redraw('input[name=email]'); };
  CQ.actions['join-orcid-go'] = function () {
    J.busy = true; J.error = ''; redraw();
    CQ.store.signInWithOrcid().catch(function (e) { J.busy = false; J.error = e.message; redraw(); });
  };
  CQ.actions['join-leave'] = function () { CQ.store.signOut().then(function () { J = null; CQ.go('#/'); }); };
  CQ.forms['join-email'] = function (form) {
    if (CQ.store.mode === 'supabase') {
      J.email = form.elements.email.value.trim(); J.error = '';
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(J.email)) { J.error = 'Enter an email address, such as name@university.ac.uk.'; return redraw('input[name=email]'); }
      return sendCode();
    }
    J.name = form.elements.name.value.trim(); J.email = form.elements.email.value.trim(); J.error = '';
    if (!J.name) { J.error = 'Enter your name.'; return redraw('input[name=name]'); }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(J.email)) { J.error = 'Enter an email address, such as name@university.ac.uk.'; return redraw('input[name=email]'); }
    CQ.store.signInExisting({ email: J.email }).then(function (known) {
      if (known) { J = null; CQ.go('#/feed'); CQ.toast('Welcome back, ' + known.name.split(' ')[0]); return; }
      if (!CQ.JOINING_OPEN) { J.error = 'There is no account for that address. The Grove is in pre-launch and is not taking new members yet.'; return redraw('input[name=email]'); }
      J.step = 'import'; redraw();
    });
  };
  function pick(a) {
    J.picked = a; J.busy = true; J.error = '';
    return CQ.importers.openalex.works(a.openalex_id).then(function (w) { J.pubs = w; J.source = 'openalex'; }).catch(function () { J.pubs = []; })
      .then(function () { J.busy = false; J.step = 'details'; redraw(); });
  }
  CQ.forms['oa-search'] = function (form) {
    var q = form.elements.q.value.trim(); if (!q) return;
    var ctx = form.closest('.modal') ? S : J;
    ctx.query = q; ctx.busy = true; ctx.error = ''; ctx.results = null; ctx.redraw();
    var orcid = q.match(CQ.orcidPattern);
    var job = orcid ? CQ.importers.openalex.byOrcid(orcid[1]).then(function (a) { return a ? [a] : []; }) : CQ.importers.openalex.search(q);
    job.then(function (list) { ctx.busy = false; ctx.results = list; ctx.redraw(); })
      .catch(function (e) { ctx.busy = false; ctx.error = lookupFailed(e); ctx.redraw(); });
  };
  CQ.actions['join-mode'] = function (el) {
    J.mode = el.dataset.mode; J.error = ''; J.notice = '';
    if (J.mode === 'skip') { J.pubs = []; J.picked = null; J.source = ''; J.step = 'details'; }
    redraw('[data-mode="' + J.mode + '"]');
  };
  CQ.actions['join-pick'] = function (el) { var a = J.results[Number(el.dataset.i)]; if (a) { el.disabled = true; el.textContent = 'Fetching your papers'; pick(a); } };
  CQ.actions['join-next'] = function () { J.step = 'details'; redraw(); };
  CQ.actions['join-back'] = function () { J.step = 'import'; if (J.mode === 'skip') J.mode = 'name'; redraw(); };
  CQ.inputs['scholar-url'] = function (el) { (el.closest('.modal') ? S : J).scholar_url = el.value; };

  function readFile(file) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result)); }; r.onerror = function () { rej(new Error('The file could not be read.')); }; r.readAsText(file); });
  }
  CQ.changes['scholar-file'] = function (el) {
    var file = el.files && el.files[0]; if (!file) return;
    var ctx = el.closest('.modal') ? S : J;
    readFile(file).then(function (text) {
      var list = CQ.importers.scholar.parse(text);
      if (!list.length) { ctx.error = 'No publications could be read from ' + file.name + '. Export from Google Scholar as BibTeX or CSV and try again.'; ctx.pubs = []; return ctx.redraw(); }
      ctx.error = ''; ctx.pubs = list; ctx.source = 'scholar'; ctx.onScholar ? ctx.onScholar() : ctx.redraw();
    }).catch(function (e) { ctx.error = e.message; ctx.redraw(); });
  };

  CQ.forms['join-details'] = function (form) {
    if (!CQ.JOINING_OPEN) { J.step = 'closed'; return redraw(); }
    var d = CQ.readDetailsForm(form), f = form.elements, said = form.querySelector('[data-agree-error]');
    if (!d.name) { J.error = 'Enter your name.'; return redraw('input[name=name]'); }
    /* Said beside the boxes, so that nothing else typed on the page is lost. */
    var missing = !f.terms.checked ? [f.terms, 'Agree to the terms of service to create your profile.'] : !f.over_16.checked ? [f.over_16, 'You need to be 16 or over to join The Grove.'] : null;
    if (missing) { said.textContent = missing[1]; said.hidden = false; missing[0].focus(); return; }
    said.hidden = true;
    d.news_emails = f.news_emails.checked; d.terms_version = CQ.TERMS_VERSION; d.over_16 = true;
    var a = J.picked;
    d.email = J.email;
    d.openalex_id = a ? a.openalex_id : '';
    d.metrics = a ? { works: a.works, citations: a.citations, h: a.h } : { works: J.pubs.length, citations: 0, h: 0 };
    d.imported = J.source ? { source: J.source, at: new Date().toISOString() } : null;
    var pubs = J.pubs, source = J.source;
    CQ.store.createAccount(d).then(function () { return pubs.length ? CQ.store.importPublications(pubs, source) : 0; }).then(function (n) {
      J = null;
      CQ.go('#/feed');
      CQ.toast(n ? 'Profile created with ' + CQ.plural(n, 'publication', 'publications') : 'Profile created');
    }).catch(function (e) { J.error = e.message; redraw(); });
  };

  /* Importing again later, from Settings (a dialog) ------------------------------ */
  var S = { results: null, busy: false, error: '', query: '', pubs: [], scholar_url: '', redraw: function () {} };
  function importDone(n, source) {
    CQ.closeModal(); CQ.refresh();
    CQ.toast(n ? CQ.plural(n, 'publication', 'publications') + ' added from ' + source : 'Nothing new to add: those publications are already on your profile');
  }
  CQ.actions['import-lookup'] = function () {
    CQ.store.me().then(function (me) {
      S.results = null; S.busy = false; S.error = ''; S.query = me.orcid || me.name;
      S.redraw = function () {
        var box = document.querySelector('.modal [data-import]'); if (!box) return;
        box.innerHTML = (S.error ? '<p class="note note--warn" role="alert">' + esc(S.error) + '</p>' : '') + CQ.importUI.searchHTML(S.query, S.busy) + CQ.importUI.resultsHTML(S.results, 'import-pick');
      };
      CQ.modal('Import from your public record', '<p class="muted" style="margin-bottom:14px">The Grove looks you up on OpenAlex, which covers the same papers as your ORCID record and most of Google Scholar.</p><div data-import></div>');
      S.redraw();
    });
  };
  CQ.actions['import-pick'] = function (el) {
    var a = S.results[Number(el.dataset.i)]; if (!a) return;
    el.disabled = true; el.textContent = 'Fetching your papers';
    CQ.importers.openalex.works(a.openalex_id).then(function (w) {
      return CQ.store.updateProfile({ openalex_id: a.openalex_id, orcid: a.orcid || undefined, metrics: { works: a.works, citations: a.citations, h: a.h }, imported: { source: 'openalex', at: new Date().toISOString() } })
        .then(function () { return CQ.store.importPublications(w, 'openalex'); });
    }).then(function (n) { importDone(n, 'your public record'); }).catch(function (e) { S.error = lookupFailed(e); S.redraw(); });
  };
  CQ.actions['import-scholar'] = function () {
    CQ.store.me().then(function (me) {
      S.error = ''; S.pubs = []; S.scholar_url = me.scholar_url || '';
      S.redraw = function () {
        var box = document.querySelector('.modal [data-import]'); if (!box) return;
        box.innerHTML = (S.error ? '<p class="note note--warn" role="alert">' + esc(S.error) + '</p>' : '') + CQ.importUI.scholarHTML(S.scholar_url);
      };
      S.onScholar = function () {
        var patch = { imported: { source: 'scholar', at: new Date().toISOString() } };
        var url = CQ.importers.scholar.profileUrl(S.scholar_url); if (url) patch.scholar_url = url;
        CQ.store.updateProfile(patch).then(function () { return CQ.store.importPublications(S.pubs, 'scholar'); }).then(function (n) { importDone(n, 'Google Scholar'); });
      };
      CQ.modal('Import a Google Scholar export', '<div data-import></div>');
      S.redraw();
    });
  };

  /* Institution field with suggestions: the directory first, then the registry. */
  var suggestSeq = 0;
  function showSuggestions(input, list) {
    var box = input.parentNode.querySelector('.suggest__list'); if (!box) return;
    if (!list.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = list.map(function (o) {
      return '<button type="button" data-act="inst-pick" data-inst="' + esc(JSON.stringify(o)) + '"><b>' + esc(o.name) + '</b><span>' + esc([o.city, o.country].filter(Boolean).join(', ') || o.type || '') + '</span></button>';
    }).join('');
    box.hidden = false;
  }
  CQ.inputs['inst-suggest'] = CQ.debounce(function (el) {
    var q = el.value.trim(), seq = ++suggestSeq;
    el.dataset.inst = '';
    if (q.length < 3) return showSuggestions(el, []);
    CQ.store.institutions({ q: q }).then(function (local) {
      if (seq !== suggestSeq) return;
      var mine = local.slice(0, 4).map(function (i) { return { id: i.id, name: i.name, city: i.city, country: i.country, type: i.type, website: i.website, ror: i.ror }; });
      showSuggestions(el, mine);
      return CQ.importers.ror.search(q).then(function (remote) {
        if (seq !== suggestSeq) return;
        var names = mine.map(function (m) { return m.name.toLowerCase(); });
        showSuggestions(el, mine.concat(remote.filter(function (r) { return names.indexOf(r.name.toLowerCase()) === -1; })).slice(0, 8));
      }).catch(function () { /* registry unreachable: the directory matches stay */ });
    });
  }, 260);
  CQ.actions['inst-pick'] = function (el) {
    var wrap = el.closest('.suggest'), input = wrap.querySelector('input'), o = JSON.parse(el.dataset.inst);
    input.value = o.name; input.dataset.inst = JSON.stringify(o);
    var box = wrap.querySelector('.suggest__list'); box.hidden = true; box.innerHTML = '';
    input.focus();
  };
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('.suggest')) return;
    Array.prototype.forEach.call(document.querySelectorAll('.suggest__list'), function (b) { b.hidden = true; });
  });

  /* The terms of service ------------------------------------------------------------- */
  /* A member agrees to the version named here when they join, and the database keeps which version and when
     (member_settings in supabase/schema.sql). When the terms change, the version and the date change with them. */
  CQ.TERMS_VERSION = '2026-12-11';
  /* The Grove's own address, for questions, complaints and requests about members' information. */
  CQ.CONTACT = 'thegrovesocialnetwork@gmail.com';
  CQ.views.terms = {
    render: function () {
      var mail = '<a class="inlink" href="mailto:' + CQ.CONTACT + '">' + CQ.CONTACT + '</a>';
      function part(h, body) { return '<h2>' + h + '</h2>' + body; }
      function p(t) { return '<p>' + t + '</p>'; }
      function ul(items) { return '<ul>' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'; }
      return CQ.pageHead('Terms of service', 'Last changed on 11 December 2026') + '<div class="terms">' +
        p('The Grove is a community for academics, researchers and staff. These terms apply to everyone who has an account on it, and by creating a profile you agree to them. If you do not agree, do not create one. Most of The Grove can be read without an account, and the terms about how to use the site apply to visitors as well.') +
        part('Who can join', ul([
          'You must be 16 or over.',
          'Give your real name, and keep your position and institution accurate. A profile is for one person, and nobody may have more than one.',
          'You are responsible for what is done with your account. Keep access to the email address that you sign in with to yourself.'])) +
        part('What you post', ul([
          'What you post remains yours. By posting it, you allow The Grove to show it on the site for as long as it stays there: to everyone, unless it is in a private community or a message.',
          'Post only what you have the right to share. Do not post anyone else’s unpublished work, personal information or confidential material without their agreement.',
          'You can remove your posts and most of what you have added at any time. Removing your account in Settings removes your profile and everything you have posted, including your messages.'])) +
        part('How to behave', ul([
          'Do not harass, threaten or impersonate anyone.',
          'Do not post anything unlawful, defamatory or discriminatory, or anything that infringes someone else’s rights.',
          'Do not send advertising or other messages that nobody asked for, and do not collect other members’ details to contact them outside The Grove without their agreement.',
          'Do not try to read what you have not been let into, such as a private community or someone else’s messages, or to interfere with how the site works.',
          'What is said in a private community or in a message stays there. Do not pass it on without the agreement of the people who wrote it.'])) +
        part('What The Grove lists', p('Conferences, funding calls, events, news and the other entries that The Grove lists itself are taken from public sources and checked where that is possible. They can still be out of date or wrong, so check the details with the organiser before you rely on them. Links lead to other sites, for which The Grove is not responsible.')) +
        part('Emails from The Grove', p('The Grove sends you emails about your account, such as sign in codes and changes to these terms. It sends you news, such as new features and events, only if you have agreed to receive it, and you can stop it at any time in Settings.')) +
        part('Your information', p('Your email address is used to sign you in and to write to you as described above, and it is never shown to other members. Your profile, your publications and your posts can be read by anyone. A private community can be read only by its members, and a message only by the two people in it. The Grove’s database, with the photos that members add, is kept by Supabase in London. Looking up your publications, or a paper chosen on the research universe in Analytics, goes to OpenAlex, and signing in with ORCID goes through orcid.org. Removing your account removes your information from the site.') +
          p('You can ask for a copy of the information that The Grove holds about you, or for it to be corrected or removed, by writing to ' + mail + '. If you are unhappy with how your information is handled, you can also complain to the Information Commissioner’s Office.')) +
        part('If these terms are broken', p('The Grove may remove anything that breaks these terms, and may suspend or close an account that breaks them seriously or repeatedly.')) +
        part('The service', p('The Grove is free, and is provided as it is. It tries to stay available and accurate, but it cannot promise that it will always be available or free of mistakes, and any part of it may change or stop.')) +
        part('Liability', p('Nothing in these terms limits any liability that the law does not allow to be limited. Otherwise, The Grove is not liable for any loss that comes from using the site, or from relying on what it lists or on what members post.')) +
        part('Changes to these terms', p('These terms may change. When a change matters, members are told by email or on the site before it takes effect, and the date at the top of this page changes.')) +
        part('Law', p('These terms are governed by the law of England and Wales, and disputes go to the courts of England and Wales. If you live in Scotland or Northern Ireland, you may also bring proceedings in your own courts.')) +
        part('Contact', p('Questions about these terms, complaints and requests about your information go to ' + mail + '.')) +
        '</div>';
    }
  };
})();
