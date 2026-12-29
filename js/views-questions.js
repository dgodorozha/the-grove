/* Views: a member asks a question, and researchers give their view on it. Anyone can read both. A view comes from a
   member with at least one publication on their profile, once on each question and never on their own; js/store.js
   and the database (supabase/schema.sql, where views are kept as answers) hold that rule, and this file only shows it. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = CQ.esc;

  var RULE = 'Any member can ask a question. Members with at least one publication on their profile can give their view, once on each question.';
  var NOT_ADVICE = 'Views are those of the researchers who give them, not professional advice.';
  var SCOPES = [['', 'All questions'], ['waiting', 'Waiting for a view'], ['yours', 'Asked by you']];

  function base(scope, topic) { return '#/views' + (scope ? '/' + scope : '') + (topic ? '/in/' + encodeURIComponent(topic) : ''); }
  /* The start of a long text, cut at a word. */
  function excerpt(t, n) {
    t = String(t || '').replace(/\s+/g, ' ').trim();
    if (t.length <= n) return t;
    var at = t.lastIndexOf(' ', n);
    return t.slice(0, at > n * 0.6 ? at : n) + '…';
  }
  function names(list) {
    var n = list.map(function (p) { return esc(p.name); });
    return n.length <= 2 ? n.join(' and ') : n.slice(0, 2).join(', ') + ' and ' + CQ.plural(n.length - 2, 'other', 'others');
  }
  /* How many views a question has, in words that cannot be taken for how often it was read. */
  function given(n) { return n === 1 ? 'A view from one researcher' : 'Views from ' + CQ.num(n) + ' researchers'; }
  function when(iso, edited) { return '<time datetime="' + esc(iso) + '">' + CQ.timeAgo(iso) + '</time>' + (edited ? '<span class="qa-edited">, edited</span>' : ''); }
  /* Who wrote something, as posts on the Feed show it: name, role and institution, with the time beside them. */
  function meta(a, iso, edited, label, extra) {
    return '<header class="post__meta"><a class="name" href="#/u/' + esc(a.id) + '">' + esc(a.name) + '</a>' +
      (a.title ? '<span class="sub">' + esc(a.title) + '</span>' : '') +
      (a.institution_id ? '<a class="inst" href="#/i/' + esc(a.institution_id) + '">' + esc(a.institution_name) + '</a>' : '') + (extra || '') +
      '<span class="post__when">' + (label ? '<span class="post__kind">' + label + '</span>' : '') + when(iso, edited) + '</span></header>';
  }
  function topicPill(q, scope) { return q.topic ? '<a class="pill qa-topic" href="' + base(scope || '', q.topicSlug) + '">' + esc(q.topic) + '</a>' : ''; }
  function rule() {
    return '<section><h2>How it works</h2><p class="qa-rule">' + RULE + '</p><p class="faint">' + NOT_ADVICE + '</p></section>';
  }

  /* The list of questions ----------------------------------------------------------- */
  function card(q, scope) {
    var status = q.count ? CQ.plural(q.count, 'view', 'views') + ', from ' + names(q.by) : 'Waiting for a view';
    return '<article class="post qa-q">' + meta(q.author, q.created_at, !!q.edited_at) +
      '<div class="post__main"><h2 class="qa-q__title"><a href="#/q/' + esc(q.id) + '">' + esc(q.title) + '</a></h2>' +
        (q.details ? '<p class="qa-q__details">' + esc(excerpt(q.details, 240)) + '</p>' : '') +
        '<p class="qa-q__foot">' + topicPill(q, scope) + '<span class="' + (q.count ? 'qa-count' : 'qa-wait') + '">' + status + '</span></p></div></article>';
  }
  function composer(topics) {
    if (!CQ.me) return '<div class="composer"><button class="composer__ask" type="button" data-act="sign-in">Sign in to ask a question</button></div>';
    return '<form class="composer qa-ask" data-form="question" novalidate><label class="sr" for="q-title">Your question</label>' +
      '<textarea id="q-title" name="title" rows="1" maxlength="300" data-input="grow" placeholder="Ask a question"></textarea>' +
      '<label class="sr" for="q-details">Details (optional)</label><textarea class="qa-ask__details" id="q-details" name="details" rows="2" maxlength="5000" data-input="grow" placeholder="Add what a researcher would need to know (optional)"></textarea>' +
      '<div class="composer__row"><span class="qa-ask__topic"><label class="sr" for="q-topic">Topic (optional)</label><input class="input" id="q-topic" name="topic" list="q-topics" maxlength="80" placeholder="Topic, such as Causal inference" autocomplete="off">' +
        '<datalist id="q-topics">' + topics.map(function (t) { return '<option value="' + esc(t) + '">'; }).join('') + '</datalist></span>' +
        '<button class="textbtn arrow" type="submit">Ask</button></div></form>';
  }
  function topicsSide(topics, scope, current) {
    if (!topics.used.length) return '';
    return '<section><h2>Topics</h2><ul class="list list--tight qa-topics">' + topics.used.map(function (t) {
      return '<li><a href="' + base(scope, t.slug) + '"' + (t.slug === current ? ' aria-current="true"' : '') + '>' + esc(t.name) + '</a><span class="row__meta">' + CQ.plural(t.n, 'question', 'questions') + '</span></li>';
    }).join('') + '</ul></section>';
  }
  CQ.views.questions = {
    nav: 'questions',
    render: function (p) {
      var scope = p.scope === 'yours' && !CQ.me ? '' : p.scope || '', topic = p.topic || '';
      return Promise.all([CQ.store.questions({ scope: scope, topic: topic }), CQ.store.questionTopics()]).then(function (r) {
        var list = r[0], topics = r[1], named = topic ? (topics.used.filter(function (t) { return t.slug === topic; })[0] || { name: topic }).name : '';
        function tab(s, label) { return '<a href="' + base(s, topic) + '" aria-current="' + (scope === s) + '">' + label + '</a>'; }
        var scopes = SCOPES.filter(function (s) { return s[0] !== 'yours' || CQ.me; }).map(function (s) { return tab(s[0], s[1]); }).join('');
        var empty = scope === 'waiting' ? ['Every question has a view', 'A new question that is still waiting for one will appear here.'] :
          scope === 'yours' ? ['You have not asked anything yet', 'Ask a question above, and researchers who work on it can give their view.'] :
          named ? ['No questions in ' + named + ' yet', 'Ask one above, and give it this topic.'] : ['No questions yet', CQ.me ? 'Ask the first one above.' : 'Sign in to ask the first one.'];
        var filter = named ? '<p class="qa-filter">Questions in ' + esc(named) + '. <a class="inlink" href="' + base(scope, '') + '">Show every topic</a></p>' : '';
        return CQ.pageHead('Views', 'Ask a question, and researchers who work on it give their view.') +
          '<div class="cols cols--feed qa"><div class="feed">' +
            '<div class="feed__top"><nav class="sidenav" aria-label="Questions">' + scopes + '</nav>' + composer(topics.all) + '</div>' +
            '<nav class="tabs only-narrow" aria-label="Questions">' + scopes + '</nav>' +
            '<div class="feed__list">' + filter + (list.length ? list.map(function (q) { return card(q, scope); }).join('') : '<div class="empty"><b>' + esc(empty[0]) + '</b><p>' + esc(empty[1]) + '</p></div>') + '</div>' +
          '</div><aside class="side">' + rule() + topicsSide(topics, scope, topic) + '</aside></div>';
      });
    }
  };
  CQ.forms.question = function (form) {
    var f = form.elements;
    if (!f.title.value.trim()) { CQ.toast('Write your question first'); f.title.focus(); return; }
    CQ.store.askQuestion({ title: f.title.value, details: f.details.value, topic: f.topic.value }).then(function (id) { CQ.go('#/q/' + id); CQ.toast('Your question is up'); })
      .catch(function (e) { CQ.toast(e.message); f.title.focus(); });
  };

  /* One question and the views on it ------------------------------------------------- */
  var shown = null;
  function answer(x) {
    var a = x.author, extra = (a.worksOn ? '<span class="qa-works">Works on this topic</span>' : '') + (a.pubCount ? '<span class="sub">' + CQ.plural(a.pubCount, 'publication', 'publications') + ' on The Grove</span>' : '');
    return '<article class="post qa-a" id="view-' + esc(x.id) + '">' + meta(a, x.created_at, !!x.edited_at, '', extra) +
      '<div class="post__main"><div class="post__body">' + CQ.rich(x.body) + '</div>' +
        (x.mine ? '<div class="post__actions"><button class="act" type="button" data-act="a-edit" data-id="' + esc(x.id) + '">Edit</button><button class="act" type="button" data-act="a-remove" data-id="' + esc(x.id) + '">Remove</button></div>' : '') +
      '</div></article>';
  }
  /* What the member can do below the views: give theirs, or why they cannot. */
  function giveHTML(q) {
    if (q.reason === 'visitor') return '<div class="qa-note"><p>Researchers on The Grove give their view here.</p><button class="btn btn--line" type="button" data-act="sign-in">Sign in to give yours</button></div>';
    if (q.reason === 'asker') return '<div class="qa-note"><p>This is your question. Researchers give their view here, and you can edit or remove the question above.</p></div>';
    if (q.reason === 'unpublished') return '<div class="qa-note"><p>Views come from members with at least one publication on their profile. <a class="inlink" href="#/settings">Add your publications in Settings</a> to give yours.</p></div>';
    if (q.reason === 'given') return '';
    return '<form class="qa-give" data-form="answer" novalidate><input type="hidden" name="q" value="' + esc(q.id) + '">' +
      '<h2 class="sect">Your view</h2><label class="sr" for="answer-body">Your view</label>' +
      '<textarea class="textarea" id="answer-body" name="body" rows="5" maxlength="8000" data-input="grow" placeholder="What would you tell a colleague from another field who asked you this?"></textarea>' +
      '<div class="qa-give__row"><p class="faint">Anyone can read it, and you can edit or remove it later.</p><button class="btn" type="submit">Give your view</button></div></form>';
  }
  function workersSide(q) {
    if (!q.workers.length) return '';
    return '<section><h2>Researchers who work on ' + esc(q.topic) + '</h2><ul class="list list--tight">' + q.workers.map(function (p) {
      return CQ.personRow(p, p.gave ? '<span class="row__meta">Gave a view</span>' : '');
    }).join('') + '</ul></section>';
  }
  CQ.views.question = {
    nav: 'questions',
    render: function (p) {
      return CQ.store.question(p.id).then(function (q) {
        shown = q;
        if (!q) return CQ.pageHead('Views') + '<div class="empty"><b>This question is no longer here</b><p>Whoever asked it may have removed it.</p><a class="btn" href="#/views">See every question</a></div>';
        return '<header class="page-head qa-head"><div><p class="qa-crumb"><a href="#/views">Views</a></p><h1>' + esc(q.title) + '</h1></div></header>' +
          '<div class="cols cols--feed qa"><div class="feed"><div class="feed__list">' +
            '<article class="post qa-main">' + meta(q.author, q.created_at, !!q.edited_at, 'Asked') +
              '<div class="post__main">' + (q.details ? '<div class="post__body">' + CQ.rich(q.details) + '</div>' : '') +
                '<p class="qa-q__foot">' + topicPill(q) + (q.mine ? '<button class="act" type="button" data-act="q-edit" data-id="' + esc(q.id) + '">Edit</button><button class="act" type="button" data-act="q-remove" data-id="' + esc(q.id) + '">Remove</button>' : '') + '</p>' +
              '</div></article>' +
            '<h2 class="sect qa-heading">' + (q.count ? given(q.count) : 'No views yet') + '</h2>' +
            (q.answers.length ? q.answers.map(answer).join('') : '<p class="qa-none">' + (q.reason === 'asker' ? 'None yet. Researchers who work on it can give theirs.' : 'Nobody has given a view on this question yet.') + '</p>') +
            giveHTML(q) +
          '</div></div><aside class="side">' + workersSide(q) + rule() + '</aside></div>';
      });
    },
    mount: function () { if (shown) document.title = shown.title + ' | The Grove'; }
  };
  CQ.forms.answer = function (form) {
    var f = form.elements, id = f.q.value;
    if (!f.body.value.trim()) { CQ.toast('Write your view first'); f.body.focus(); return; }
    CQ.store.giveAnswer(id, f.body.value).then(function () { return CQ.refresh(); }).then(function () { CQ.toast('Your view is up'); })
      .catch(function (e) { CQ.toast(e.message); f.body.focus(); });
  };

  /* Changing and removing what one wrote ---------------------------------------------- */
  CQ.actions['q-edit'] = function (el) {
    Promise.all([CQ.store.question(el.dataset.id), CQ.store.questionTopics()]).then(function (r) {
      var q = r[0]; if (!q || !q.mine) return;
      CQ.modal('Edit your question', '<form data-form="question-edit" novalidate><input type="hidden" name="id" value="' + esc(q.id) + '">' +
        '<label class="field"><span>Question</span><textarea class="textarea" name="title" rows="2" maxlength="300" required>' + esc(q.title) + '</textarea></label>' +
        '<label class="field"><span>Details (optional)</span><textarea class="textarea" name="details" rows="5" maxlength="5000">' + esc(q.details) + '</textarea></label>' +
        '<label class="field"><span>Topic (optional)</span><input class="input" name="topic" list="qe-topics" maxlength="80" value="' + esc(q.topic) + '" autocomplete="off"></label>' +
        '<datalist id="qe-topics">' + r[1].all.map(function (t) { return '<option value="' + esc(t) + '">'; }).join('') + '</datalist>' +
        (q.count ? '<p class="faint" style="margin-bottom:16px">' + CQ.plural(q.count, 'researcher has', 'researchers have') + ' given a view on it, and the page will say that the question was edited.</p>' : '') +
        '<div class="formactions"><button class="btn" type="submit">Save changes</button><button class="btn btn--line" type="button" data-act="modal-close">Cancel</button></div></form>');
    });
  };
  CQ.forms['question-edit'] = function (form) {
    var f = form.elements;
    CQ.store.editQuestion(f.id.value, { title: f.title.value, details: f.details.value, topic: f.topic.value }).then(function () { CQ.closeModal(); CQ.refresh(); CQ.toast('Changes saved'); })
      .catch(function (e) { CQ.toast(e.message); });
  };
  CQ.actions['q-remove'] = function (el) {
    var q = shown && shown.id === el.dataset.id ? shown : null;
    if (!window.confirm(q && q.count ? 'Remove this question? The ' + CQ.plural(q.count, 'view', 'views') + ' given on it will be removed too.' : 'Remove this question?')) return;
    CQ.store.removeQuestion(el.dataset.id).then(function () { CQ.go('#/views'); CQ.toast('Question removed'); }).catch(function (e) { CQ.toast(e.message); });
  };
  CQ.actions['a-edit'] = function (el) {
    var x = shown && shown.answers.filter(function (y) { return y.id === el.dataset.id && y.mine; })[0];
    if (!x) return;
    CQ.modal('Edit your view', '<form data-form="answer-edit" novalidate><input type="hidden" name="id" value="' + esc(x.id) + '">' +
      '<label class="field"><span>Your view</span><textarea class="textarea" name="body" rows="9" maxlength="8000" required>' + esc(x.body) + '</textarea></label>' +
      '<div class="formactions"><button class="btn" type="submit">Save changes</button><button class="btn btn--line" type="button" data-act="modal-close">Cancel</button></div></form>');
  };
  CQ.forms['answer-edit'] = function (form) {
    var f = form.elements;
    CQ.store.editAnswer(f.id.value, f.body.value).then(function () { CQ.closeModal(); CQ.refresh(); CQ.toast('Changes saved'); }).catch(function (e) { CQ.toast(e.message); });
  };
  CQ.actions['a-remove'] = function (el) {
    if (!window.confirm('Remove your view?')) return;
    CQ.store.removeAnswer(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('View removed'); }).catch(function (e) { CQ.toast(e.message); });
  };
})();
