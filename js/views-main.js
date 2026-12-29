/* Feed, people, profiles, institutions, search and settings. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = CQ.esc;

  var KIND = { paper: 'Paper', question: 'Question', opportunity: 'Opportunity' };

  /* Shared pieces ---------------------------------------------------------------- */
  CQ.pageHead = function (title, sub, actions) {
    return '<header class="page-head"><div><h1>' + esc(title) + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (actions ? '<div class="page-head__actions">' + actions + '</div>' : '') + '</header>';
  };
  CQ.followBtn = function (p, small) {
    if (p.isMe) return '';
    return '<button class="btn btn--follow' + (small ? ' btn--small' : '') + '" type="button" data-act="follow" data-id="' + esc(p.id) + '" aria-pressed="' + !!p.isFollowing + '">' + (p.isFollowing ? 'Following' : 'Follow') + '</button>';
  };
  function instLink(p) { return p.institution_id ? '<a href="#/i/' + esc(p.institution_id) + '">' + esc(p.institution_name) + '</a>' : ''; }
  CQ.personRow = function (p, right) {
    return '<li class="row">' + CQ.avatar(p) + '<div class="row__body"><a class="row__name" href="#/u/' + esc(p.id) + '">' + esc(p.name) + '</a><div class="row__sub">' + esc(p.title || '') + '</div>' +
      (p.institution_name ? '<a class="row__inst" href="#/i/' + esc(p.institution_id) + '">' + esc(p.institution_name) + '</a>' : '') + '</div>' + (right || '') + '</li>';
  };
  CQ.postHTML = function (p) {
    var a = p.author, paper = '';
    if (p.paper) {
      var title = p.paper.url ? '<a class="arrow" href="' + esc(p.paper.url) + '" target="_blank" rel="noopener">' + esc(p.paper.title) + '</a>' : '<span class="arrow">' + esc(p.paper.title) + '</span>';
      var where = [p.paper.venue, p.paper.year].filter(Boolean).join(', ');
      paper = '<div class="post__paper">' + title + (where ? '<small>' + esc(where) + '</small>' : '') + '</div>';
    }
    return '<article class="post" data-post="' + esc(p.id) + '">' +
      '<header class="post__meta"><a class="name" href="#/u/' + esc(a.id) + '">' + esc(a.name) + '</a>' +
        (a.title ? '<span class="sub">' + esc(a.title) + '</span>' : '') +
        (a.institution_id ? '<a class="inst" href="#/i/' + esc(a.institution_id) + '">' + esc(a.institution_name) + '</a>' : '') +
        '<span class="post__when">' + (KIND[p.kind] ? '<span class="post__kind">' + KIND[p.kind] + '</span>' : '') + '<time datetime="' + esc(p.created_at) + '">' + CQ.timeAgo(p.created_at) + '</time></span></header>' +
      '<div class="post__main"><div class="post__body">' + CQ.rich(p.body) + '</div>' + paper +
        '<div class="post__actions">' +
          '<button class="act" type="button" data-act="like" data-id="' + esc(p.id) + '" aria-pressed="' + p.liked + '" aria-label="Like">' + CQ.icon('heart') + '<span data-n>' + p.likeCount + '</span></button>' +
          '<button class="act" type="button" data-act="comments" data-id="' + esc(p.id) + '" aria-expanded="false" aria-label="Comments">' + CQ.icon('msg') + '<span data-n>' + p.commentCount + '</span></button>' +
          (p.mine ? '<button class="act" type="button" data-act="delete-post" data-id="' + esc(p.id) + '">Delete</button>' : '') +
        '</div><div class="comments" data-comments="' + esc(p.id) + '" hidden></div></div></article>';
  };
  CQ.postsHTML = function (list, emptyTitle, emptyText) {
    if (!list.length) return '<div class="empty"><b>' + esc(emptyTitle) + '</b><p>' + esc(emptyText) + '</p></div>';
    return list.map(CQ.postHTML).join('');
  };
  function commentsHTML(postId, list) {
    return list.map(function (c) {
      return '<div class="comment"><a class="name" href="#/u/' + esc(c.author.id) + '">' + esc(c.author.name) + '</a><span class="t">' + CQ.timeAgo(c.created_at) + '</span><p>' + CQ.rich(c.body) + '</p></div>';
    }).join('') + (CQ.me ? '<form class="commentform" data-form="comment"><input type="hidden" name="post" value="' + esc(postId) + '"><label class="sr" for="c-' + esc(postId) + '">Write a comment</label><input class="input" id="c-' + esc(postId) + '" name="body" placeholder="Write a comment" autocomplete="off"><button class="textbtn arrow" type="submit">Reply</button></form>' :
      '<p class="commentform"><button class="textbtn arrow" type="button" data-act="sign-in">Sign in to comment</button></p>');
  }
  function loadComments(postId, focus) {
    var box = document.querySelector('[data-comments="' + postId + '"]'); if (!box) return Promise.resolve();
    return CQ.store.comments(postId).then(function (list) {
      box.innerHTML = commentsHTML(postId, list); box.hidden = false;
      var n = document.querySelector('[data-post="' + postId + '"] [data-act="comments"] [data-n]'); if (n) n.textContent = list.length;
      var field = box.querySelector('input[name=body]'); if (focus && field) field.focus();
    });
  }

  CQ.actions.like = function (el) {
    CQ.store.toggleLike(el.dataset.id).then(function (p) { if (!p) return; el.setAttribute('aria-pressed', p.liked); el.querySelector('[data-n]').textContent = p.likeCount; });
  };
  CQ.actions.comments = function (el) {
    var box = document.querySelector('[data-comments="' + el.dataset.id + '"]');
    if (!box.hidden) { box.hidden = true; el.setAttribute('aria-expanded', 'false'); return; }
    el.setAttribute('aria-expanded', 'true'); loadComments(el.dataset.id, true);
  };
  CQ.forms.comment = function (form) {
    var id = form.elements.post.value;
    CQ.store.addComment(id, form.elements.body.value).then(function () { return loadComments(id, true); }).catch(function (e) { CQ.toast(e.message); });
  };
  CQ.actions['delete-post'] = function (el) {
    if (!window.confirm('Delete this post?')) return;
    CQ.store.deletePost(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Post deleted'); });
  };
  CQ.actions.follow = function (el) {
    var on = el.getAttribute('aria-pressed') === 'true';
    (on ? CQ.store.unfollow(el.dataset.id) : CQ.store.follow(el.dataset.id)).then(function () {
      el.setAttribute('aria-pressed', !on); el.textContent = on ? 'Follow' : 'Following';
      var n = document.querySelector('[data-followers="' + el.dataset.id + '"]'); if (n) n.textContent = CQ.num(Number(n.textContent.replace(/\D/g, '')) + (on ? -1 : 1));
    });
  };
  CQ.forms.search = function (form) {
    var q = form.elements.q.value.trim(); if (q) CQ.go('#/search/' + encodeURIComponent(q));
  };

  /* Feed ---------------------------------------------------------------------------- */
  /* New preprints, from arXiv: the subject a visitor chose last is the one shown next time. */
  function preSubject() { try { return window.localStorage.getItem('colloquy.preprints') || ''; } catch (e) { return ''; } }
  function preprintRow(x) {
    return '<li><a class="row__name" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' + (x.authors ? '<div class="row__sub">' + esc(x.authors) + '</div>' : '') +
      '<div class="row__meta">' + esc([x.category, x.posted ? CQ.dateRange(x.posted) : ''].filter(Boolean).join(', ')) + '</div></li>';
  }
  CQ.changes['pre-subject'] = function (el) {
    try { window.localStorage.setItem('colloquy.preprints', el.value); } catch (e) { /* it is only a convenience */ }
    CQ.store.preprints({ subject: el.value }).then(function (pre) { var box = document.querySelector('[data-preprints]'); if (box) box.innerHTML = pre.list.map(preprintRow).join(''); });
  };
  /* News on the Feed: headlines from the newsrooms of universities and research councils, and articles by academics
     from The Conversation (SETUP.md, News on the Feed). They come a card to a day. Everyone has a few from each day
     among the posts, below that day's posts; My institution has its own university's; News has every one, with the
     summary where the publisher's licence allows one. */
  var NEWS_A_DAY = 5;
  function newsDays(list) {
    var days = [], at = {};
    list.forEach(function (x) { var k = x.posted || ''; if (!(k in at)) { at[k] = days.length; days.push({ day: k, items: [] }); } days[at[k]].items.push(x); });
    return days;
  }
  /* One headline from each publisher before a second from any, so that no one newsroom fills a day. */
  function spread(items) {
    var by = {}, order = [], out = [], i;
    items.forEach(function (x) { if (!by[x.source]) { by[x.source] = []; order.push(x.source); } by[x.source].push(x); });
    for (i = 0; out.length < items.length; i++) order.forEach(function (k) { if (by[k][i]) out.push(by[k][i]); });
    return out;
  }
  function newsItem(x, whole) {
    var who = x.institution_name ? '<a href="#/i/' + esc(x.institution_id) + '">' + esc(x.institution_name) + '</a>' : esc(x.publisher);
    if (!/^https?:\/\//i.test(x.url || '')) return '';   /* a headline leads somewhere on the web or is not shown */
    return '<li><a class="arrow" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' +
      (whole && x.summary ? '<p>' + esc(x.summary) + '</p>' : '') + '<small>' + who + '</small></li>';
  }
  function newsCard(d, cap) {
    var items = cap ? spread(d.items).slice(0, cap) : d.items, more = d.items.length - items.length;
    return '<article class="post post--news">' +
      '<header class="post__meta"><span class="name">News</span><span class="post__when">' + (d.day ? '<time datetime="' + esc(d.day) + '">' + esc(CQ.dayLabel(d.day + 'T12:00:00')) + '</time>' : '') + '</span></header>' +
      '<div class="post__main"><ul class="news">' + items.map(function (x) { return newsItem(x, !cap); }).join('') + '</ul>' +
        (more ? '<p class="news__more"><a class="arrow" href="#/feed/news">' + CQ.plural(more, 'more headline', 'more headlines') + ' from this day in News</a></p>' : '') +
      '</div></article>';
  }
  /* Posts and news together, newest first: the news of a day goes below the posts of that day. */
  function withNews(posts, days, cap) {
    var out = [], i = 0;
    days.forEach(function (d) {
      var start = d.day ? d.day + 'T00:00:00.000Z' : '';
      while (i < posts.length && String(posts[i].created_at) >= start) out.push(CQ.postHTML(posts[i++]));
      out.push(newsCard(d, cap));
    });
    while (i < posts.length) out.push(CQ.postHTML(posts[i++]));
    return out.join('');
  }
  function newsCredits(sources) {
    if (!sources.length) return '';
    return '<details class="sources"><summary>Where the news comes from</summary><ul>' + sources.map(function (s) {
      return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a><span>' + esc(s.credit) + '</span></li>';
    }).join('') + '</ul><p>The Grove reads these feeds twice a day. It shows the headline, the day and a link to the article on its publisher’s site, a summary only where the publisher’s licence allows one, and never an image or the text of an article. ' +
      'A publisher that would rather not be listed can say so by writing to <a href="mailto:' + CQ.CONTACT + '">' + CQ.CONTACT + '</a> or in an <a href="https://github.com/dgodorozha/the-grove/issues" target="_blank" rel="noopener">issue on The Grove’s repository</a>, and its feed will be switched off.</p></details>';
  }
  CQ.views.feed = {
    nav: 'feed',
    render: function (p) {
      var me = CQ.me, scope = me ? p.scope || (me.following ? 'following' : 'all') : (p.scope === 'news' ? 'news' : 'all');
      var newsFor = scope === 'all' || scope === 'news' ? CQ.store.news() : scope === 'institution' && me && me.institution_id ? CQ.store.news({ institutionId: me.institution_id }) : Promise.resolve([]);
      return Promise.all([scope === 'news' ? [] : CQ.store.feed({ scope: scope }), CQ.store.suggestions(4), CQ.store.communities(), CQ.store.preprints({ subject: preSubject() }), newsFor, scope === 'news' ? CQ.store.sources('news') : []]).then(function (r) {
        var posts = r[0], sugg = r[1], comms = r[2].filter(function (c) { return !c.joined; }).slice(0, 3), pre = r[3], days = newsDays(r[4]);
        function tab(s, label) { return '<a href="#/feed/' + s + '" aria-current="' + (scope === s) + '">' + label + '</a>'; }
        var scopes = me ? tab('following', 'Following') + tab('all', 'Everyone') + tab('institution', 'My institution') + tab('news', 'News') : tab('all', 'Everyone') + tab('news', 'News');
        var empty = scope === 'following' ? ['Nothing from the people you follow yet', 'Follow a few researchers, or switch to Everyone to see what is being posted.'] :
          scope === 'institution' ? ['Nothing from your institution yet', 'Be the first to post, or add your institution in Settings.'] : ['Nothing has been posted yet', 'Write the first post above.'];
        var list = scope === 'news' ? '<p class="news__intro">Headlines from the newsrooms of universities and research councils, and articles by academics from The Conversation. Each leads to the article on its publisher’s site.</p>' +
            (days.length ? days.map(function (d) { return newsCard(d, 0); }).join('') : '<div class="empty"><b>No news yet</b><p>The Grove reads the feeds of universities and research councils twice a day, and their headlines appear here.</p></div>') + newsCredits(r[5]) :
          posts.length || days.length ? withNews(posts, days, scope === 'all' ? NEWS_A_DAY : 0) : CQ.postsHTML(posts, empty[0], empty[1]);
        return CQ.pageHead('Feed') +
          '<div class="cols cols--feed"><div class="feed">' +
            '<div class="feed__top"><nav class="sidenav" aria-label="Feed">' + scopes + '</nav>' + (!me ? '<div class="composer"><button class="composer__ask" type="button" data-act="sign-in">Sign in to share an update, a paper or a question</button></div></div>' :
              '<form class="composer" data-form="post"><label class="sr" for="post-body">Write a post</label><textarea id="post-body" name="body" rows="1" data-input="grow" placeholder="Share an update, a paper or a question"></textarea>' +
                '<div class="composer__paper" data-paper hidden><input class="input" name="paper_title" placeholder="Title of the paper" aria-label="Title of the paper"><input class="input" name="paper_url" placeholder="Link or DOI" aria-label="Link or DOI"></div>' +
                '<p class="composer__hint" data-opp-hint hidden>A grant, conference, journal, hackathon, fellowship or position? <button class="textbtn" type="button" data-act="opp-add" data-kind="grants">Post it under Opportunities</button> and it is listed with its dates.</p>' +
                '<div class="composer__row"><div class="kinds" role="radiogroup" aria-label="Kind of post">' +
                  ['update', 'paper', 'question', 'opportunity'].map(function (k, i) { return '<label><input type="radio" name="kind" value="' + k + '"' + (i === 0 ? ' checked' : '') + ' data-change="post-kind"><span>' + (KIND[k] || 'Update') + '</span></label>'; }).join('') +
                '</div><button class="textbtn arrow" type="submit">Post</button></div></form></div>') +
            '<nav class="tabs only-narrow" aria-label="Feed">' + scopes + '</nav>' +
            '<div id="posts" class="feed__list">' + list + '</div>' +
          '</div><aside class="side">' +
            (sugg.length ? '<section><h2>People to follow</h2><ul class="list list--tight">' + sugg.map(function (s) { return CQ.personRow(s, CQ.followBtn(s, true)); }).join('') + '</ul></section>' : '') +
            (comms.length ? '<section><h2>Communities to join</h2><ul class="list list--tight">' + comms.map(function (c) {
              return '<li><a class="row__name" href="#/c/' + esc(c.id) + '">' + esc(c.name) + '</a><div class="row__sub">' + esc(c.description) + '</div><div class="row__meta">' + CQ.plural(c.memberCount, 'member', 'members') + '</div></li>';
            }).join('') + '</ul></section>' : '') +
            (pre.list.length ? '<section class="preprints"><h2>New on arXiv</h2><label class="sr" for="pre-subject">Subject</label><select class="select select--quiet" id="pre-subject" data-change="pre-subject">' +
              pre.subjects.map(function (x) { return '<option' + (x === pre.subject ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
              '<ul class="list list--tight" data-preprints>' + pre.list.map(preprintRow).join('') + '</ul>' +
              '<p class="row__meta">Read from <a href="https://arxiv.org/" target="_blank" rel="noopener">arXiv</a> every night. The Grove is not endorsed by arXiv.</p></section>' : '') +
          '</aside></div>';
      });
    }
  };
  CQ.inputs.grow = function (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
  CQ.changes['post-kind'] = function (el) {
    var box = el.form.querySelector('[data-paper]'); box.hidden = el.value !== 'paper';
    el.form.querySelector('[data-opp-hint]').hidden = el.value !== 'opportunity';
  };
  CQ.forms.post = function (form) {
    var f = form.elements, kind = f.kind.value, url = f.paper_url.value.trim();
    if (url && /^10\.\d{4,}\//.test(url)) url = 'https://doi.org/' + url;
    else if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    var paper = kind === 'paper' && f.paper_title.value.trim() ? { title: f.paper_title.value.trim(), venue: '', year: new Date().getFullYear(), url: url } : null;
    /* A post made from News is shown where posts are. */
    CQ.store.createPost({ kind: kind, body: f.body.value, paper: paper }).then(function () { if (/^#\/feed\/news/.test(window.location.hash)) CQ.go('#/feed/all'); else CQ.refresh(); CQ.toast('Posted'); }).catch(function (e) { CQ.toast(e.message); f.body.focus(); });
  };

  /* People ---------------------------------------------------------------------------- */
  var PF = { q: '', field: '', inst: '' };
  function personCard(p) {
    return '<li class="card"><div class="card__top">' + CQ.avatar(p) + '<div style="min-width:0"><h3><a href="#/u/' + esc(p.id) + '">' + esc(p.name) + '</a></h3><div class="row__sub">' + esc(p.title) + '</div>' +
      (p.institution_name ? '<a class="row__inst" href="#/i/' + esc(p.institution_id) + '">' + esc(p.institution_name) + '</a>' : '') + '</div></div>' +
      '<div class="tags">' + (p.fields || []).slice(0, 3).map(function (f) { return '<span class="tag">' + esc(f) + '</span>'; }).join('') + '</div>' +
      '<div class="card__foot"><span class="row__meta">' + (p.sample ? 'Sample profile' : CQ.plural(p.pubCount, 'publication', 'publications')) + '</span><span style="display:flex;gap:8px">' +
      (p.isMe ? '<a class="btn btn--small btn--line" href="#/settings">Edit</a>' : '<button class="btn btn--small btn--line" type="button" data-act="dm-open" data-id="' + esc(p.id) + '">Message</button>' + CQ.followBtn(p, true)) + '</span></div></li>';
  }
  CQ.personCardHTML = personCard;
  function peopleList() {
    return CQ.store.people({ q: PF.q, field: PF.field, institutionId: PF.inst }).then(function (list) {
      if (!list.length) return '<div class="empty"><b>Nobody matches that</b><p>Try a different name, research area or institution.</p></div>';
      return '<ul class="grid">' + list.map(personCard).join('') + '</ul>';
    });
  }
  CQ.views.people = {
    nav: 'people',
    render: function () {
      return Promise.all([peopleList(), CQ.store.fields(), CQ.store.institutions({})]).then(function (r) {
        return CQ.pageHead('People', 'Researchers on The Grove') +
          '<div class="filterbar"><label class="sr" for="pq">Search people</label><input class="input" id="pq" type="search" placeholder="Name, research area or institution" value="' + esc(PF.q) + '" data-input="people-q">' +
          '<label class="sr" for="pf">Research area</label><select class="select" id="pf" data-change="people-field"><option value="">All research areas</option>' + r[1].map(function (f) { return '<option' + (PF.field === f ? ' selected' : '') + '>' + esc(f) + '</option>'; }).join('') + '</select>' +
          '<label class="sr" for="pi">Institution</label><select class="select" id="pi" data-change="people-inst"><option value="">All institutions</option>' + r[2].map(function (i) { return '<option value="' + esc(i.id) + '"' + (PF.inst === i.id ? ' selected' : '') + '>' + esc(i.name) + '</option>'; }).join('') + '</select></div>' +
          '<div id="people-list">' + r[0] + '</div>';
      });
    }
  };
  function redrawPeople() { peopleList().then(function (html) { var el = document.getElementById('people-list'); if (el) el.innerHTML = html; }); }
  CQ.inputs['people-q'] = CQ.debounce(function (el) { PF.q = el.value; redrawPeople(); }, 160);
  CQ.changes['people-field'] = function (el) { PF.field = el.value; redrawPeople(); };
  CQ.changes['people-inst'] = function (el) { PF.inst = el.value; redrawPeople(); };

  /* Profile ---------------------------------------------------------------------------- */
  function pubHTML(x, mine) {
    var title = x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' : esc(x.title);
    return '<li class="pub"><b>' + title + '</b>' + (x.authors ? '<div class="authors">' + esc(x.authors) + '</div>' : '') +
      '<div class="where">' + (x.retracted ? '<span class="flag">Retracted</span> ' : '') + esc([x.venue, x.year].filter(Boolean).join(', ')) + (x.cited_by ? (x.venue || x.year ? ', ' : '') + 'cited ' + CQ.num(x.cited_by) + ' times' : '') +
      (mine ? ' <button class="linkbtn" type="button" data-act="pub-remove" data-id="' + esc(x.id) + '" style="font-size:var(--t-2);margin-left:8px">Remove</button>' : '') + '</div></li>';
  }
  var SOURCE = { openalex: 'your public record', scholar: 'Google Scholar' };

  /* Work experience: the roles a member has held, before their publications. Each shows when it began and ended and
     how long it lasted, counting the first and the last month, as a CV does. */
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function monthYear(d) { var x = /^(\d{4})-(\d{2})/.exec(d || ''); return x ? MONTHS[Number(x[2]) - 1] + ' ' + x[1] : ''; }
  function tenure(x) {
    var a = /^(\d{4})-(\d{2})/.exec(x.start || ''), b = /^(\d{4})-(\d{2})/.exec(x.end || ''), now = new Date();
    if (!a) return '';
    var months = ((b ? Number(b[1]) : now.getFullYear()) - Number(a[1])) * 12 + ((b ? Number(b[2]) : now.getMonth() + 1) - Number(a[2])) + 1;
    if (months < 1) return '';
    var y = Math.floor(months / 12), m = months % 12;
    return [y ? CQ.plural(y, 'year', 'years') : '', m ? CQ.plural(m, 'month', 'months') : ''].filter(Boolean).join(' ');
  }
  function jobHTML(x, mine) {
    var org = x.institution ? '<a href="#/i/' + esc(x.institution.id) + '">' + esc(x.organisation) + '</a>' : esc(x.organisation), len = tenure(x);
    return '<li class="job"><div class="job__head"><h2>' + esc(x.role) + '</h2>' +
      (mine ? '<span class="job__tools"><button class="linkbtn" type="button" data-act="exp-edit" data-id="' + esc(x.id) + '">Change</button>' +
        '<button class="linkbtn" type="button" data-act="exp-remove" data-id="' + esc(x.id) + '">Remove</button></span>' : '') + '</div>' +
      '<p class="job__org">' + org + (x.place ? '<span>, ' + esc(x.place) + '</span>' : '') + '</p>' +
      '<p class="job__when">' + monthYear(x.start) + ' - ' + (x.end ? monthYear(x.end) : 'present') + (len ? ' (' + len + ')' : '') + '</p>' +
      (x.about ? '<div class="job__about">' + CQ.rich(x.about) + '</div>' : '') + '</li>';
  }
  function experienceHTML(u, list) {
    if (!list.length) return '<div style="max-width:760px"><div class="empty"><b>' + (u.isMe ? 'Add your work experience' : 'No experience listed') + '</b><p>' +
      (u.isMe ? 'The roles you have held, with the most recent first. They show here, before your publications.' : esc(u.name) + ' has not added any yet.') + '</p>' +
      (u.isMe ? '<button class="btn" type="button" data-act="exp-add" style="margin-top:16px">Add experience</button>' : '') + '</div></div>';
    return '<div style="max-width:760px">' + (u.isMe ? '<div class="formactions" style="margin:0 0 22px"><button class="btn btn--small" type="button" data-act="exp-add">Add experience</button></div>' : '') +
      '<ul class="jobs">' + list.map(function (x) { return jobHTML(x, u.isMe); }).join('') + '</ul></div>';
  }
  /* The form for a role: a month and a year for each end, so that it works the same in every browser. */
  function monthOptions(sel) {
    return '<option value="">Month</option>' + MONTHS.map(function (name, i) { var v = (i < 9 ? '0' : '') + (i + 1); return '<option value="' + v + '"' + (v === sel ? ' selected' : '') + '>' + name + '</option>'; }).join('');
  }
  function yearOptions(sel, top) {
    var out = '<option value="">Year</option>';
    for (var y = top; y >= 1940; y--) out += '<option value="' + y + '"' + (String(y) === sel ? ' selected' : '') + '>' + y + '</option>';
    return out;
  }
  function experienceForm(x) {
    x = x || {};
    var s = /^(\d{4})-(\d{2})/.exec(x.start || '') || [], e = /^(\d{4})-(\d{2})/.exec(x.end || '') || [], year = new Date().getFullYear(), now = !!x.id && !x.end;
    return CQ.store.institutions({}).then(function (insts) {
      CQ.modal(x.id ? 'Change this role' : 'Add experience',
        '<form data-form="exp-save" novalidate' + (x.id ? ' data-id="' + esc(x.id) + '"' : '') + '>' +
        '<label class="field"><span>Role</span><input class="input" name="role" maxlength="160" required autocomplete="organization-title" placeholder="Research Fellow in Statistics" value="' + esc(x.role || '') + '"></label>' +
        '<div class="formrow"><label class="field"><span>Organisation</span><input class="input" name="organisation" maxlength="200" required autocomplete="organization" list="exp-orgs" value="' + esc(x.organisation || '') + '"></label>' +
        '<label class="field"><span>Place (optional)</span><input class="input" name="place" maxlength="120" placeholder="London, United Kingdom" value="' + esc(x.place || '') + '"></label></div>' +
        '<fieldset class="monthpick"><legend>From</legend><div class="monthpick__row"><select class="select" name="startMonth" aria-label="Month the role began">' + monthOptions(s[2]) + '</select>' +
        '<select class="select" name="startYear" aria-label="Year the role began">' + yearOptions(s[1], year + 1) + '</select></div></fieldset>' +
        '<fieldset class="monthpick"><legend>To</legend><label class="agree__row"><input type="checkbox" name="current" data-change="exp-current"' + (now ? ' checked' : '') + '><span>I hold this role now</span></label>' +
        '<div class="monthpick__row" data-end' + (now ? ' hidden' : '') + '><select class="select" name="endMonth" aria-label="Month the role ended">' + monthOptions(e[2]) + '</select>' +
        '<select class="select" name="endYear" aria-label="Year the role ended">' + yearOptions(e[1], year + 6) + '</select></div></fieldset>' +
        '<label class="field"><span>What the role involved (optional)</span><textarea class="textarea" name="about" rows="4" maxlength="2000">' + esc(x.about || '') + '</textarea></label>' +
        '<datalist id="exp-orgs">' + insts.map(function (i) { return '<option value="' + esc(i.name) + '">'; }).join('') + '</datalist>' +
        '<div class="formactions"><button class="btn" type="submit">' + (x.id ? 'Save the changes' : 'Add the role') + '</button></div></form>');
    });
  }
  CQ.actions['exp-add'] = function () { experienceForm(null); };
  CQ.actions['exp-edit'] = function (el) {
    if (!CQ.me) return;
    CQ.store.experience(CQ.me.id).then(function (list) { var x = list.filter(function (r) { return r.id === el.dataset.id; })[0]; if (x) experienceForm(x); });
  };
  CQ.changes['exp-current'] = function (el) { var row = el.form && el.form.querySelector('[data-end]'); if (row) row.hidden = el.checked; };
  CQ.forms['exp-save'] = function (form) {
    var f = form.elements, id = form.dataset.id || '';
    function month(y, m) { return y.value && m.value ? y.value + '-' + m.value : ''; }
    CQ.store.saveExperience(id, { role: f.role.value, organisation: f.organisation.value, place: f.place.value, about: f.about.value,
      start: month(f.startYear, f.startMonth), end: month(f.endYear, f.endMonth), current: f.current.checked })
      .then(function () {
        CQ.closeModal();
        var here = '#/u/' + CQ.me.id + '/experience';
        if (window.location.hash === here) CQ.refresh(); else CQ.go(here);
        CQ.toast(id ? 'Role updated' : 'Role added to your profile');
      })
      .catch(function (e) { CQ.toast(e.message); });
  };
  CQ.actions['exp-remove'] = function (el) {
    if (!window.confirm('Remove this role from your profile?')) return;
    CQ.store.removeExperience(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Role removed'); });
  };

  CQ.views.profile = {
    flush: true,
    render: function (p) {
      /* A profile opens on About, the first of its tabs. */
      var tab = p.tab || 'about';
      return CQ.store.profile(p.id).then(function (u) {
        if (!u) return '<div class="view">' + CQ.pageHead('Profile not found') + '<div class="empty"><b>There is nobody at this address</b><p>The profile may have been removed.</p><a class="btn" href="#/people">Browse people</a></div></div>';
        return Promise.all([tab === 'posts' ? CQ.store.feed({ authorId: u.id }) : null, tab === 'publications' ? CQ.store.publications(u.id) : null, CQ.store.datasets({ ownerId: u.id }), CQ.store.experience(u.id)]).then(function (r) {
          var links = [];
          if (u.orcid) links.push('<a href="https://orcid.org/' + esc(u.orcid) + '" target="_blank" rel="noopener"' + (u.orcid_verified ? ' title="Signed in through orcid.org with this iD"' : '') + '>ORCID ' + esc(u.orcid) + (u.orcid_verified ? ', verified' : '') + '</a>');
          if (u.scholar_url) links.push('<a href="' + esc(u.scholar_url) + '" target="_blank" rel="noopener">Google Scholar</a>');
          if (u.website) links.push('<a href="' + esc(u.website) + '" target="_blank" rel="noopener">' + esc(u.website.replace(/^https?:\/\//, '').replace(/\/$/, '')) + '</a>');
          var where = u.institution ? '<a href="#/i/' + esc(u.institution.id) + '">' + esc(u.institution.name) + '</a>' + (u.institution.city ? ', ' + esc(u.institution.city) : '') : 'No institution listed';
          function chip(n, label, attr) { return '<li><b' + (attr || '') + '>' + CQ.num(n) + '</b><span>' + label + '</span></li>'; }
          function t(k, label, n) { return '<a href="#/u/' + esc(u.id) + (k === 'about' ? '' : '/' + k) + '" aria-current="' + (tab === k) + '">' + label + (n !== undefined ? '<span class="n">' + n + '</span>' : '') + '</a>'; }
          var body = '';
          if (tab === 'posts') body = '<div style="max-width:760px">' + CQ.postsHTML(r[0], u.isMe ? 'You have not posted yet' : 'No posts yet', u.isMe ? 'Share what you are working on from the feed.' : u.name + ' has not posted anything yet.') + '</div>';
          else if (tab === 'experience') body = experienceHTML(u, r[3]);
          else if (tab === 'publications') {
            var pubs = r[1];
            body = '<div style="max-width:820px">' + (u.isMe ? '<div class="formactions" style="margin:0 0 22px"><button class="btn btn--small" type="button" data-act="import-lookup">Import from ORCID or by name</button><button class="btn btn--small btn--line" type="button" data-act="import-scholar">Import a Google Scholar export</button></div>' : '') +
              (pubs.length ? '<ul>' + pubs.map(function (x) { return pubHTML(x, u.isMe); }).join('') + '</ul>' : '<div class="empty"><b>No publications listed</b><p>' + (u.isMe ? 'Import them from your public record or from a Google Scholar export.' : 'Nothing has been added to this profile yet.') + '</p></div>') +
              (u.imported && SOURCE[u.imported.source] ? '<p class="faint" style="margin-top:18px">Imported from ' + SOURCE[u.imported.source] + ' on ' + new Date(u.imported.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '</p>' : '') + '</div>';
          } else if (tab === 'data') {
            body = r[2].length ? '<div class="lib__list">' + r[2].map(CQ.dataItemHTML).join('') + '</div>' :
              '<div class="empty"><b>No data shared</b><p>' + (u.isMe ? 'Share a dataset from Resources and it will be listed here.' : 'Nothing has been shared from this profile yet.') + '</p>' + (u.isMe ? '<a class="btn" href="#/resources/datasets">Go to Resources</a>' : '') + '</div>';
          } else {
            body = '<dl class="about">' + (u.bio ? '<dt>About</dt><dd>' + CQ.rich(u.bio) + '</dd>' : '') +
              ((u.fields || []).length ? '<dt>Research areas</dt><dd><div class="tags" style="margin-top:6px">' + u.fields.map(function (f) { return '<span class="tag tag--green">' + esc(f) + '</span>'; }).join('') + '</div></dd>' : '') +
              '<dt>Institution</dt><dd>' + where + '</dd>' +
              ((u.labs || []).length ? '<dt>Groups and Labs</dt><dd>' + u.labs.map(function (g) { return '<a href="#/g/' + esc(g.id) + '">' + esc(g.name) + '</a>'; }).join(', ') + '</dd>' : '') +
              '<dt>Joined</dt><dd>' + new Date(u.joined).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) + '</dd>' +
              (!u.bio && !(u.fields || []).length && u.isMe ? '<dt>Tell people what you work on</dt><dd><a class="btn btn--small" href="#/settings" style="margin-top:6px">Edit profile</a></dd>' : '') + '</dl>';
          }
          /* A photo is shown only if it is one the member put there: a picture held in the browser, or on the hosted site a file in The Grove's own storage. */
          var at = coverAt(u);
          var photo = u.cover && (COVER.test(u.cover) || (CQ.backend && CQ.backend.isCover(u.cover))) ? '<img class="hero__photo" src="' + esc(u.cover) + '" alt="" style="object-position:' + at.x + '% ' + at.y + '%" data-x="' + at.x + '" data-y="' + at.y + '"><div class="hero__scrim"></div>' : '';
          var photoTools = '<label class="btn btn--ghost filebtn">' + CQ.icon('photo') + (photo ? 'Change the photo' : 'Add a photo') + '<input type="file" accept="image/jpeg,image/png,image/webp" data-change="cover-pick"></label>' +
            (photo ? '<button class="btn btn--ghost" type="button" data-act="cover-move">Reposition the photo</button><button class="btn btn--ghost" type="button" data-act="cover-remove">Remove the photo</button>' : '');
          /* For moving the photo: a surface over the whole box to drag, and a bar to save or cancel. Both are hidden until then. */
          var mover = u.isMe && photo;
          var grip = mover ? '<div class="hero__grip" data-grip tabindex="-1" role="application" aria-label="The photo across the top of your profile" aria-describedby="grip-how"></div>' : '';
          var moveBar = mover ? '<div class="hero__movebar"><p class="hero__hint" id="grip-how">Drag the photo into place<span class="sr">, or move it with the arrow keys. Enter saves and Escape cancels</span></p>' +
            '<button class="btn btn--white" type="button" data-act="cover-move-save">Save the position</button><button class="btn btn--ghost" type="button" data-act="cover-move-cancel" data-leave>Cancel</button></div>' : '';
          /* The box takes the colour of the member's institution, unless they have put a photo there. */
          var colour = !photo && u.institution && CQ.brandOf(u.institution) ? CQ.brandStyle(u.institution) : '';
          return '<section class="hero' + (photo ? ' hero--photo' : colour ? ' hero--brand' : '') + '"' + colour + '>' + photo + grip + '<div class="hero__top"><p class="hero__context">' + where + (u.sample ? '<span class="pill">Sample profile</span>' : '') + '</p>' +
            '<div class="hero__actions">' + (u.isMe ? photoTools + '<a class="btn btn--white" href="#/settings">Edit profile</a>' :
              '<button class="btn btn--white" type="button" data-act="follow-hero" data-id="' + esc(u.id) + '" aria-pressed="' + u.isFollowing + '">' + (u.isFollowing ? 'Following' : 'Follow') + '</button><button class="btn btn--ghost" type="button" data-act="dm-open" data-id="' + esc(u.id) + '">Message</button>') + '</div>' + moveBar + '</div>' +
            '<div class="hero__id"><h1>' + esc(u.name) + '</h1>' + (u.title ? '<p class="hero__sub">' + esc(u.title) + '</p>' : '') + (links.length ? '<div class="hero__links">' + links.join('') + '</div>' : '') + '</div></section>' +
            '<ul class="stats">' + chip(u.pubCount, 'publications') + chip(u.metrics.citations, 'citations') + chip(u.metrics.h, 'h-index') + chip(u.followers, 'followers', ' data-followers="' + esc(u.id) + '"') + chip(u.following, 'following') + '</ul>' +
            '<div class="under-hero"><nav class="tabs" aria-label="Profile sections">' + t('about', 'About') + t('posts', 'Posts', u.postCount) + t('experience', 'Experience', r[3].length) + t('publications', 'Publications', u.pubCount) + t('data', 'Data', r[2].length) + '</nav>' + body + '</div>';
        });
      });
    }
  };
  /* A photo across the top of your own profile. It is scaled down before it is kept, so that it fits in the browser. */
  var COVER = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  function readPhoto(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Choose a JPEG, PNG or WebP photo.'));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var scale = Math.min(1, 1600 / img.naturalWidth, 1000 / img.naturalHeight), w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var ctx = c.getContext('2d'); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
        var q = 0.84, out = c.toDataURL('image/jpeg', q);
        while (out.length > 520000 && q > 0.5) { q -= 0.08; out = c.toDataURL('image/jpeg', q); }
        resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('That file could not be read as a photo.')); };
      img.src = url;
    });
  }
  /* A new photo starts in the middle, and the member is asked straight away which part of it should show. */
  CQ.changes['cover-pick'] = function (el) {
    var file = el.files && el.files[0]; if (!file) return;
    readPhoto(file).then(function (data) { return CQ.store.setCover(data); }).then(function () { return CQ.refresh(); })
      .then(function () { CQ.toast('Photo added to your profile'); startMoving(true); })
      .catch(function (e) { CQ.toast(e.message); if ('value' in el) el.value = ''; });
  };
  CQ.actions['cover-remove'] = function () { CQ.store.removeCover().then(function () { CQ.refresh(); CQ.toast('Photo removed'); }); };

  /* Which part of the photo shows. It is kept as the point of the photo, in percentages across and down it, that sits at
     the same point of the box, so the same part shows on a phone and on a wide screen although the box is a different
     shape on each. A photo nobody has moved sits in the middle. */
  function coverAt(u) {
    function pc(v) { var n = Number(v); return v === null || v === undefined || v === '' || !isFinite(n) ? 50 : Math.round(Math.min(100, Math.max(0, n)) * 10) / 10; }
    return { x: pc(u.cover_x), y: pc(u.cover_y) };
  }
  var moving = null;
  /* How far the photo can travel, in pixels, beyond the box it fills. A photo can move only the way it overflows. */
  function room(img) {
    var bw = img.clientWidth, bh = img.clientHeight, nw = img.naturalWidth, nh = img.naturalHeight;
    if (!bw || !bh || !nw || !nh) return { x: 0, y: 0 };
    var s = Math.max(bw / nw, bh / nh);
    return { x: Math.max(0, nw * s - bw), y: Math.max(0, nh * s - bh) };
  }
  function place(x, y) {
    moving.x = Math.round(Math.min(100, Math.max(0, x)) * 10) / 10;
    moving.y = Math.round(Math.min(100, Math.max(0, y)) * 10) / 10;
    moving.img.style.objectPosition = moving.x + '% ' + moving.y + '%';
  }
  function stillMoving() { if (moving && !document.body.contains(moving.hero)) moving = null; return moving; }
  function startMoving(fresh) {
    var hero = document.querySelector('.hero--photo'), img = hero && hero.querySelector('.hero__photo'), grip = hero && hero.querySelector('[data-grip]');
    if (!img || !grip) return;
    var x = Number(img.dataset.x), y = Number(img.dataset.y), leave = hero.querySelector('[data-leave]');
    moving = { hero: hero, img: img, x: x, y: y, from: { x: x, y: y }, drag: null };
    if (leave) leave.textContent = fresh ? 'Leave it in the middle' : 'Cancel';
    hero.classList.add('hero--moving');
    grip.tabIndex = 0;
    /* The photo follows the pointer: dragging it down shows more of its top. */
    grip.onpointerdown = function (e) {
      if (!stillMoving() || e.button > 0) return;
      e.preventDefault();
      try { grip.setPointerCapture(e.pointerId); } catch (err) { /* the drag still works while the pointer stays over the photo */ }
      moving.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: moving.x, y: moving.y, room: room(img) };
      hero.classList.add('is-dragging');
      grip.focus({ preventScroll: true });
    };
    grip.onpointermove = function (e) {
      var d = stillMoving() && moving.drag; if (!d || e.pointerId !== d.id) return;
      place(d.room.x ? d.x - (e.clientX - d.sx) / d.room.x * 100 : d.x, d.room.y ? d.y - (e.clientY - d.sy) / d.room.y * 100 : d.y);
    };
    grip.onpointerup = grip.onpointercancel = function (e) {
      if (!stillMoving() || !moving.drag || e.pointerId !== moving.drag.id) return;
      moving.drag = null; hero.classList.remove('is-dragging');
    };
    /* The arrow keys move it the same way, a little at a time, or further with Shift. */
    grip.onkeydown = function (e) {
      if (!stillMoving()) return;
      if (e.key === 'Enter') { e.preventDefault(); return CQ.actions['cover-move-save'](); }
      if (e.key === 'Escape') { e.preventDefault(); return CQ.actions['cover-move-cancel'](); }
      var step = e.shiftKey ? 10 : 2, r = room(img);
      var dx = e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0, dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
      if (!dx && !dy) return;
      e.preventDefault();
      place(moving.x + (r.x ? dx : 0), moving.y + (r.y ? dy : 0));
    };
    grip.focus({ preventScroll: true });
  }
  function moveButton() { var b = document.querySelector('[data-act="cover-move"]'); if (b) b.focus({ preventScroll: true }); }
  CQ.actions['cover-move'] = function () { startMoving(false); };
  CQ.actions['cover-move-cancel'] = function () {
    if (!stillMoving()) return;
    var m = moving; moving = null;
    m.img.style.objectPosition = m.from.x + '% ' + m.from.y + '%';
    m.hero.classList.remove('hero--moving', 'is-dragging');
    var grip = m.hero.querySelector('[data-grip]'); if (grip) grip.tabIndex = -1;
    moveButton();
  };
  CQ.actions['cover-move-save'] = function () {
    if (!stillMoving()) return;
    var m = moving;
    CQ.store.setCoverPosition(m.x, m.y).then(function () { moving = null; return CQ.refresh(); })
      .then(function () { CQ.toast('Photo position saved'); moveButton(); }, function (e) { CQ.toast(e.message); });
  };
  /* Hosted: a page that is being redrawn because something new arrived must not throw the photo back while it is moved. */
  CQ.movingPhoto = function () { return !!stillMoving(); };

  CQ.actions['follow-hero'] = function (el) {
    var on = el.getAttribute('aria-pressed') === 'true';
    (on ? CQ.store.unfollow(el.dataset.id) : CQ.store.follow(el.dataset.id)).then(function () {
      el.setAttribute('aria-pressed', !on); el.textContent = on ? 'Follow' : 'Following';
      var n = document.querySelector('[data-followers="' + el.dataset.id + '"]'); if (n) n.textContent = CQ.num(Number(n.textContent.replace(/\D/g, '')) + (on ? -1 : 1));
    });
  };
  CQ.actions['pub-remove'] = function (el) { CQ.store.removePublication(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Publication removed'); }); };

  /* Institutions ------------------------------------------------------------------------ */
  var IQ = '', IG = '';
  function instTiles() {
    return CQ.store.institutions({ q: IQ, group: IG }).then(function (list) {
      if (!list.length) return '<div class="empty"><b>No university matches that</b><p>If yours is missing, you can add it now.</p><button class="btn" type="button" data-act="inst-add">Add a university</button></div>';
      return '<ul class="brandgrid">' + list.map(function (i) {
        return '<li><a class="brandtile"' + CQ.brandStyle(i) + ' href="#/i/' + esc(i.id) + '"><span class="brandtile__top"><span>' + esc([i.city, i.country].filter(Boolean).join(', ')) + '</span><span>' + CQ.plural(i.memberCount, 'member', 'members') + '</span></span>' +
          '<span class="brandtile__name">' + esc(i.name) + '</span></a></li>';
      }).join('') + '<li><button class="brandtile brandtile--add" type="button" data-act="inst-add"><span class="brandtile__top"><span>Is yours missing?</span></span><span class="brandtile__name">Add a university</span></button></li></ul>';
    });
  }
  CQ.views.institutions = {
    nav: 'institutions',
    render: function (p) {
      return Promise.all([instTiles(), CQ.labsSectionHTML()]).then(function (r) {
        return CQ.pageHead('Institutions', 'Universities on The Grove, each in its own colours', '<button class="btn" type="button" data-act="inst-add">Add a university</button>') +
          '<div class="toolbar toolbar--bare"><div class="toolbar__search"><label class="sr" for="iq">Search institutions</label><input class="input input--line" id="iq" type="search" placeholder="Search by name, city or country" value="' + esc(IQ) + '" data-input="inst-q"></div></div>' +
          '<div id="inst-list">' + r[0] + '</div>' + r[1];
      });
    },
    /* #/institutions/groups opens the page at Groups and Labs */
    mount: function (root, p, opts) {
      if (p.section !== 'groups' || (opts && opts.keepScroll)) return;
      var el = document.getElementById('groups-and-labs'); if (el) el.scrollIntoView({ block: 'start' });
    }
  };
  CQ.inputs['inst-q'] = CQ.debounce(function (el) { IQ = el.value; instTiles().then(function (html) { var b = document.getElementById('inst-list'); if (b) b.innerHTML = html; }); }, 160);

  /* Any university, institute or lab can be added: from the registry, or by hand. */
  var ADD = { results: [], pick: null };
  function addSearchHTML() {
    return '<p class="muted" style="margin-bottom:16px">Any university or research institute can have a page. Find it in the Research Organization Registry, then choose the colour for its page.</p>' +
      '<form data-form="ror-search"><label class="field"><span>Name of the university</span><input class="input" name="q" autocomplete="off" required></label><button class="btn" type="submit">Search</button></form><div data-ror></div>' +
      '<p style="margin-top:18px"><button class="linkbtn" type="button" data-act="inst-manual">It is not in the registry: add it by hand</button></p>';
  }
  function addDetailsHTML(o, manual) {
    return '<form data-form="inst-create" novalidate>' +
      '<label class="field"><span>Name</span><input class="input" name="name" required value="' + esc(o.name || '') + '"' + (manual ? '' : ' readonly') + '></label>' +
      '<div class="formrow"><label class="field"><span>City</span><input class="input" name="city" value="' + esc(o.city || '') + '"></label>' +
      '<label class="field"><span>Country</span><input class="input" name="country" value="' + esc(o.country || '') + '"></label></div>' +
      '<label class="field"><span>Website</span><input class="input" name="website" value="' + esc(o.website || '') + '" placeholder="https://"></label>' +
      '<label class="field"><span>Colour of the page</span><span class="colourpick"><input type="color" name="brand" value="#008A1E" aria-label="Colour of the page"><small>Use the institution’s own main colour.</small></span></label>' +
      '<div class="formactions"><button class="btn" type="submit">Add the page</button><button class="linkbtn" type="button" data-act="inst-add">Back to the search</button></div></form>';
  }
  CQ.actions['inst-add'] = function () {
    ADD = { results: [], pick: null };
    CQ.modal('Add a university', '<div data-instadd>' + addSearchHTML() + '</div>');
  };
  CQ.forms['ror-search'] = function (form) {
    var q = form.elements.q.value.trim(), box = form.parentNode.querySelector('[data-ror]'); if (!q) return;
    box.innerHTML = '<p class="muted" style="margin-top:14px">Searching</p>';
    CQ.importers.ror.search(q).then(function (list) {
      ADD.results = list;
      box.innerHTML = list.length ? '<ul class="results">' + list.map(function (o, i) {
        return '<li><div class="row__body"><div class="row__name">' + esc(o.name) + '</div><div class="row__meta">' + esc([o.city, o.country].filter(Boolean).join(', ')) + '</div></div><button class="btn btn--small" type="button" data-act="inst-choose" data-i="' + i + '">Choose</button></li>';
      }).join('') + '</ul>' : '<div class="empty" style="margin-top:16px"><b>Nothing found</b><p>Try the full official name, or add it by hand.</p></div>';
    }).catch(function () { box.innerHTML = '<p class="note note--warn" role="alert" style="margin-top:16px">The registry could not be reached. Check your connection, or add the institution by hand.</p>'; });
  };
  function showAddDetails(o, manual) {
    ADD.pick = o;
    var box = document.querySelector('.modal [data-instadd]'); if (!box) return;
    box.innerHTML = addDetailsHTML(o, manual);
    var first = box.querySelector(manual ? 'input[name=name]' : 'input[name=brand]'); if (first) first.focus();
  }
  CQ.actions['inst-choose'] = function (el) { var o = ADD.results[Number(el.dataset.i)]; if (o) showAddDetails(o, false); };
  CQ.actions['inst-manual'] = function () { showAddDetails({ name: '', city: '', country: '', website: '', ror: '', type: 'Institution' }, true); };
  CQ.forms['inst-create'] = function (form) {
    var f = form.elements, o = ADD.pick || {}, site = f.website.value.trim();
    if (!f.name.value.trim()) { CQ.toast('Enter the name of the institution'); f.name.focus(); return; }
    if (site && !/^https?:\/\//i.test(site)) site = 'https://' + site;
    CQ.store.addInstitution({ name: f.name.value.trim(), city: f.city.value.trim(), country: f.country.value.trim(), website: site, ror: o.ror || '', type: o.type || 'Institution', brand: f.brand.value })
      .then(function (id) { CQ.closeModal(); CQ.go('#/i/' + id); CQ.toast('University added'); });
  };

  /* Projects that UKRI funds at an institution, looked up in Gateway to Research when a visitor asks. Not kept. */
  CQ.actions['projects-show'] = function (el) {
    var box = el.closest('[data-projects]');
    box.innerHTML = '<span class="muted">Looking them up.</span>';
    CQ.store.find('gtr', el.dataset.name).then(function (d) {
      var list = (d && d.results) || [];
      box.innerHTML = !list.length ? '<span class="muted">Gateway to Research lists none under this name.</span>' :
        '<ul class="projects">' + list.map(function (x) {
          return '<li><a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a><span>' + esc([x.funder, x.kind, x.start ? CQ.dateRange(x.start, x.end) : '', x.status].filter(Boolean).join(', ')) + '</span></li>';
        }).join('') + '</ul><p class="muted">' + list.length + (d.total > list.length ? ' of ' + CQ.num(d.total) : '') + ', from <a href="' + esc(d.more || 'https://gtr.ukri.org/') + '" target="_blank" rel="noopener">UKRI Gateway to Research</a>.</p>';
    }).catch(function (e) { box.innerHTML = '<span class="muted">' + esc(e.message) + '</span>'; });
  };
  /* An institution's page opens on its groups and labs, then its people, then the communities where they talk. */
  var INST_TABS = ['groups', 'people', 'communities', 'posts', 'publications', 'about'];
  CQ.views.institution = {
    flush: true,
    render: function (p) {
      var tab = INST_TABS.indexOf(p.tab) !== -1 ? p.tab : 'groups';
      return CQ.store.institution(p.id).then(function (i) {
        if (!i) return '<div class="view">' + CQ.pageHead('Institution not found') + '<div class="empty"><b>There is no page at this address</b><a class="btn" href="#/institutions">Browse institutions</a></div></div>';
        return (tab === 'posts' ? CQ.store.feed({ institutionId: i.id }) : tab === 'publications' ? CQ.store.allPublications({ institutionId: i.id }) : tab === 'communities' ? CQ.store.communities({ institutionId: i.id }) : Promise.resolve(null)).then(function (posts) {
          var links = [];
          if (i.website) links.push('<a href="' + esc(i.website) + '" target="_blank" rel="noopener">' + esc(i.website.replace(/^https?:\/\//, '').replace(/\/$/, '')) + '</a>');
          if (i.ror) links.push('<a href="https://ror.org/' + esc(i.ror) + '" target="_blank" rel="noopener">ROR ' + esc(i.ror) + '</a>');
          function chip(n, label) { return '<li><b>' + CQ.num(n) + '</b><span>' + label + '</span></li>'; }
          function t(k, label, n) { return '<a href="#/i/' + esc(i.id) + (k === 'groups' ? '' : '/' + k) + '" aria-current="' + (tab === k) + '">' + label + (n !== undefined ? '<span class="n">' + n + '</span>' : '') + '</a>'; }
          var body = tab === 'groups' ? '<ul class="brandgrid">' + i.labs.map(CQ.labTileHTML).join('') + CQ.labAddTileHTML(i.id) + '</ul>' :
            tab === 'communities' ? CQ.instCommunitiesHTML(i, posts, p.dept || '') :
            tab === 'people' ? (i.members.length ? '<ul class="grid">' + i.members.map(personCard).join('') + '</ul>' : '<div class="empty"><b>Nobody from here has joined yet</b><p>If you work or study here, make it your institution and you will be the first.</p></div>') :
            tab === 'posts' ? '<div style="max-width:760px">' + CQ.postsHTML(posts, 'No posts from this institution yet', 'Posts by its members will appear here.') + '</div>' :
            tab === 'publications' ? (posts.length ? '<div class="lib__list">' + posts.map(CQ.pubItemHTML).join('') + '</div>' : '<div class="empty"><b>No publications listed yet</b><p>Papers on the profiles of its members will appear here.</p></div>') :
            '<dl class="about"><dt>Type</dt><dd>' + esc(i.type || 'Institution') + '</dd><dt>Location</dt><dd>' + esc([i.city, i.country].filter(Boolean).join(', ') || 'Not listed') + '</dd>' +
              (i.website ? '<dt>Website</dt><dd><a href="' + esc(i.website) + '" target="_blank" rel="noopener">' + esc(i.website) + '</a></dd>' : '') +
              (/^(United Kingdom|UK|England|Scotland|Wales|Northern Ireland)$/i.test(i.country || '') ? '<dt>Funded projects</dt><dd data-projects><button class="textbtn" type="button" data-act="projects-show" data-name="' + esc(i.name) + '">Show projects funded by UKRI</button></dd>' : '') +
              '<dt>About this page</dt><dd>This is not an official page of the institution. It is built from the people who list the institution on their profile, and nobody at the institution manages it yet. The colour is the institution’s own; its name and marks belong to it.</dd></dl>';
          return '<section class="hero hero--brand"' + CQ.brandStyle(i) + '><div class="hero__top"><p class="hero__context">' + esc(i.type || 'Institution') + (i.city ? ' in ' + esc(i.city) + (i.country ? ', ' + esc(i.country) : '') : '') + ((i.groups || []).length ? '<span class="pill">' + esc(i.groups[0]) + '</span>' : '') + '</p>' +
            '<div class="hero__actions">' + (i.isMine ? '<span class="btn btn--ghost" aria-disabled="true" style="cursor:default">' + CQ.icon('check') + 'Your institution</span>' : '<button class="btn btn--white" type="button" data-act="inst-mine" data-id="' + esc(i.id) + '">Make this my institution</button>') + '</div></div>' +
            '<div class="hero__id"><h1 style="max-width:22ch">' + esc(i.name) + '</h1>' + (links.length ? '<div class="hero__links">' + links.join('') + '</div>' : '') + '</div></section>' +
            '<ul class="stats">' + chip(i.labs.length, i.labs.length === 1 ? 'group or lab' : 'groups and labs') + chip(i.memberCount, 'members') + chip(i.postCount, 'posts') + chip(i.pubCount, 'publications') + '</ul>' +
            '<div class="under-hero"><nav class="tabs" aria-label="Institution sections">' + t('groups', 'Groups and Labs', i.labs.length) + t('people', 'People', i.memberCount) + t('communities', 'Communities', i.communityCount) +
              t('posts', 'Posts', i.postCount) + t('publications', 'Publications', i.pubCount) + t('about', 'About') + '</nav>' + body + '</div>';
        });
      });
    }
  };
  CQ.actions['inst-mine'] = function (el) { CQ.store.setMyInstitution(el.dataset.id).then(function () { return CQ.reloadMe(); }).then(function () { CQ.refresh(); CQ.toast('Institution updated'); }); };

  /* Search ------------------------------------------------------------------------------ */
  CQ.views.search = {
    render: function (p) {
      return CQ.store.search(p.q).then(function (r) {
        var total = r.people.length + r.institutions.length + r.labs.length + r.communities.length + r.posts.length + r.questions.length;
        var out = CQ.pageHead('Search', CQ.plural(total, 'result', 'results') + ' for “' + esc(p.q) + '”');
        if (!total) return out + '<div class="empty"><b>Nothing found</b><p>Try a name, an institution, a group or lab, a research area, or a word from a post or a question.</p></div>';
        if (r.people.length) out += '<h2 class="sect" style="margin-bottom:18px">People</h2><ul class="grid" style="margin-bottom:32px">' + r.people.map(personCard).join('') + '</ul>';
        if (r.institutions.length) out += '<h2 class="sect" style="margin-bottom:18px">Institutions</h2><ul class="list" style="margin-bottom:32px;max-width:760px">' + r.institutions.map(function (i) {
          return '<li class="row">' + CQ.instAvatar(i) + '<div class="row__body"><a class="row__name" href="#/i/' + esc(i.id) + '">' + esc(i.name) + '</a><div class="row__sub">' + esc([i.city, i.country].filter(Boolean).join(', ')) + '</div><div class="row__meta">' + CQ.plural(i.memberCount, 'member', 'members') + '</div></div></li>'; }).join('') + '</ul>';
        if (r.labs.length) out += '<h2 class="sect" style="margin-bottom:18px">Groups and Labs</h2><ul class="list" style="margin-bottom:32px;max-width:760px">' + r.labs.map(function (g) {
          return '<li class="row">' + CQ.instAvatar(g, '', '#/g/' + esc(g.id)) + '<div class="row__body"><a class="row__name" href="#/g/' + esc(g.id) + '">' + esc(g.name) + '</a><div class="row__sub">' + esc(g.focus || '') + '</div><div class="row__meta">' +
            esc((g.sample ? 'Sample ' + g.kind.toLowerCase() : g.kind) + (g.institution_short ? ' at ' + g.institution_short : '')) + ', ' + CQ.plural(g.memberCount, 'member', 'members') + '</div></div></li>'; }).join('') + '</ul>';
        if (r.communities.length) out += '<h2 class="sect" style="margin-bottom:18px">Communities</h2><ul class="list" style="margin-bottom:32px;max-width:760px">' + r.communities.map(function (c) {
          return '<li><a class="row__name" href="#/c/' + esc(c.id) + '">' + esc(c.name) + '</a><div class="row__sub">' + esc(c.description) + '</div><div class="row__meta">' + CQ.plural(c.memberCount, 'member', 'members') + '</div></li>'; }).join('') + '</ul>';
        if (r.questions.length) out += '<h2 class="sect" style="margin-bottom:18px">Views</h2><ul class="list" style="margin-bottom:32px;max-width:760px">' + r.questions.map(function (q) {
          return '<li><a class="row__name" href="#/q/' + esc(q.id) + '">' + esc(q.title) + '</a>' + (q.topic ? '<div class="row__sub">' + esc(q.topic) + '</div>' : '') +
            '<div class="row__meta">' + (q.count ? (q.count === 1 ? 'A view from one researcher' : 'Views from ' + CQ.num(q.count) + ' researchers') : 'Waiting for a view') + '</div></li>'; }).join('') + '</ul>';
        if (r.posts.length) out += '<h2 class="sect" style="margin-bottom:18px">Posts</h2><div style="max-width:760px">' + r.posts.map(CQ.postHTML).join('') + '</div>';
        return out;
      });
    },
    mount: function (root, p) { Array.prototype.forEach.call(document.querySelectorAll('form[data-form=search] input'), function (i) { i.value = p.q; }); }
  };

  /* Settings and the short menu used on phones ---------------------------------------------- */
  CQ.views.settings = {
    account: true,
    render: function () {
      var u = CQ.me;
      return Promise.all([CQ.store.newsEmails(), CQ.store.agreed()]).then(function (r) { return CQ.pageHead('Settings') + '<div style="max-width:760px">' +
        '<h2 class="sect" style="margin-bottom:18px">Your profile</h2>' + CQ.detailsFormHTML(u, 'settings-profile', 'Save changes') +
        '<h2 class="sect">Publications</h2><p class="muted" style="margin-bottom:14px">' + CQ.plural(u.pubCount, 'publication is', 'publications are') + ' on your profile.</p>' +
        '<div class="formactions" style="margin-top:0"><button class="btn btn--line" type="button" data-act="import-lookup">Import from ORCID or by name</button><button class="btn btn--line" type="button" data-act="import-scholar">Import a Google Scholar export</button></div>' +
        /* News by email is asked for, never assumed, and can be stopped here at any time. */
        '<h2 class="sect">Emails from The Grove</h2><p class="muted" style="margin-bottom:14px">Emails about your account, such as sign in codes and changes to the terms, are always sent. News is sent only if you ask for it.</p>' +
        '<label class="agree__row"><input type="checkbox" data-change="news-emails"' + (r[0] ? ' checked' : '') + '><span>Send me emails from The Grove about new features, events and news.</span></label>' +
        '<p class="faint" style="margin-top:12px">' + (r[1].terms_version ? 'You agreed to the <a class="inlink" href="#/terms">terms of service</a> when you joined.' : 'The <a class="inlink" href="#/terms">terms of service</a> say how The Grove is to be used.') + '</p>' +
        (CQ.store.mode === 'local' ?
          '<h2 class="sect">Your data</h2><p class="muted" style="margin-bottom:14px">For now, everything you add is kept in this browser. Starting again removes your account and anything you posted, and restores the sample profiles.</p>' +
          '<div class="formactions" style="margin-top:0"><button class="btn btn--quiet" type="button" data-act="start-again">Start again</button><button class="btn btn--quiet" type="button" data-act="signout">Sign out</button></div>' :
          '<h2 class="sect">Your account</h2><p class="muted" style="margin-bottom:14px">' + (u.email ? 'You sign in as ' + esc(u.email) + '. Your address is never shown to other members. ' : u.orcid_verified ? 'You sign in through orcid.org. ' : '') +
            'Your profile, your publications and what you post can be read by anyone. Messages can be read only by you and the person you are writing to. Removing your account removes all of it, and cannot be undone.</p>' +
          '<div class="formactions" style="margin-top:0"><button class="btn btn--quiet" type="button" data-act="signout">Sign out</button><button class="btn btn--quiet" type="button" data-act="account-delete">Remove my account</button></div>') + '</div>';
      });
    }
  };
  CQ.changes['news-emails'] = function (el) {
    var on = el.checked;
    CQ.store.newsEmails(on).then(function () { CQ.toast(on ? 'You will receive news by email' : 'You will no longer receive news by email'); })
      .catch(function (e) { el.checked = !on; CQ.toast(e.message); });
  };
  CQ.forms['settings-profile'] = function (form) {
    var d = CQ.readDetailsForm(form);
    if (!d.name) { CQ.toast('Enter your name'); form.elements.name.focus(); return; }
    CQ.store.updateProfile(d).then(function () { return CQ.reloadMe(); }).then(function () { CQ.refresh(); CQ.toast('Changes saved'); });
  };
  CQ.actions['start-again'] = function () {
    if (!window.confirm('Start again? Your account and everything you added in this browser will be removed.')) return;
    CQ.store.reset().then(function () { CQ.me = null; CQ.go('#/'); CQ.toast('Everything you added was removed'); });
  };
  CQ.actions.signout = function () { CQ.store.signOut().then(function () { CQ.me = null; CQ.go('#/'); }); };
  CQ.actions['account-delete'] = function () {
    if (!window.confirm('Remove your account? Your profile, publications, posts and messages will be removed from The Grove. This cannot be undone.')) return;
    CQ.store.deleteAccount().then(function () { CQ.me = null; CQ.go('#/'); CQ.toast('Your account was removed'); }).catch(function (e) { CQ.toast(e.message); });
  };

  CQ.views.more = {
    nav: 'more',
    render: function () {
      var u = CQ.me;
      function item(href, icon, label, line) { return '<li><a class="row" href="' + href + '" style="color:inherit;align-items:center"><span class="av av--s av--5" aria-hidden="true">' + CQ.icon(icon) + '</span><span class="row__body"><span class="row__name">' + label + '</span>' + (line ? '<div class="row__meta">' + line + '</div>' : '') + '</span></a></li>'; }
      return CQ.pageHead('More') + '<ul class="list">' + (u ? item('#/u/' + esc(u.id), 'user', 'Your profile', esc(u.name)) : '') + item('#/institutions', 'inst', 'Institutions') + item('#/institutions/groups', 'lab', 'Groups and Labs') + item('#/views', 'ask', 'Views', 'questions answered by researchers') +
        item('#/opportunities', 'book', 'Opportunities', 'conferences, publications, grants, hackathons and more') + item('#/resources', 'data', 'Resources', 'events, datasets, benchmarks and corpora') + item('#/analytics', 'chart', 'Analytics') + item('#/nearby', 'pin', 'Nearby', 'coming soon') + (u ? item('#/settings', 'set', 'Settings') : '') + '</ul>' +
        '<p style="margin-top:22px">' + (u ? '<button class="btn btn--quiet" type="button" data-act="signout">Sign out</button>' : '<button class="btn" type="button" data-act="sign-in">Sign in</button>') + '</p>';
    }
  };
})();
