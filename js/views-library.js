/* Opportunities (conferences, journals, publications, grants, hackathons, fellowships and positions, in one tab)
   and the data that members share. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = CQ.esc;

  /* The sections of the Opportunities tab. Conferences and Publications keep their own lists;
     the others share one. To add a kind (prizes, summer schools), add a line here: kind is the word
     it is stored under, by is what the form calls whoever offers it, and event: true is for a kind
     that happens on given days, so the form asks for them. detail and hint are what the form calls
     the short line under an entry, where "Amount or length" would not suit. */
  var SECTIONS = [
    { key: 'conferences', label: 'Conferences', one: 'conference', href: '#/conferences', line: 'Where the field meets, when papers are due, and who from The Grove will be there' },
    { key: 'journals', kind: 'journal', label: 'Journals', one: 'journal', by: 'Publisher', href: '#/opportunities/journals', line: 'Journals to send work to, and how each takes papers', detail: 'How it takes papers', hint: 'Rolling submissions, or a special issue' },
    { key: 'publications', label: 'Publications', one: 'publication', href: '#/publications', line: 'Papers from the profiles of people on The Grove' },
    { key: 'grants', kind: 'grant', label: 'Grants', one: 'grant', by: 'Funder', href: '#/opportunities/grants', line: 'Funding to apply for, soonest deadline first' },
    { key: 'hackathons', kind: 'hackathon', label: 'Hackathons', one: 'hackathon', by: 'Organiser', href: '#/opportunities/hackathons', line: 'Sprints and challenges to take part in', event: true },
    { key: 'fellowships', kind: 'fellowship', label: 'Fellowships', one: 'fellowship', by: 'Funder or host', href: '#/opportunities/fellowships', line: 'Fellowships and visiting posts' },
    { key: 'positions', kind: 'position', label: 'Positions', one: 'position', by: 'Employer', href: '#/opportunities/positions', line: 'Jobs, studentships and research posts' }
  ];
  function section(key) { return SECTIONS.filter(function (x) { return x.key === key; })[0]; }
  function postBtn(key, label, cls) { return '<button class="btn' + (cls || '') + '" type="button" data-act="opp-add" data-kind="' + key + '">' + label + '</button>'; }
  /* The heading, the button for posting, and the row of kinds, each with how many there are at the moment. */
  function libraryHead(key, counts) {
    var cur = section(key);
    return CQ.pageHead('Opportunities', cur.line, postBtn(key, 'Post an opportunity')) +
      '<nav class="tabs tabs--sections" aria-label="Kinds of opportunity">' + SECTIONS.map(function (x) {
        return '<a href="' + x.href + '" aria-current="' + (x.key === key) + '">' + x.label + '<span class="n">' + CQ.num(counts[x.kind || x.key] || 0) + '</span></a>';
      }).join('') + '</nav>';
  }
  /* A list together with the counts for the row of kinds. */
  function withCounts(list) { return Promise.all([list, CQ.store.opportunityCounts()]); }
  /* On a narrow screen the row of kinds slides sideways: bring the current one into view. */
  function showCurrent() {
    var row = document.querySelector('.tabs--sections'), cur = row && row.querySelector('[aria-current="true"]');
    if (!row || row.scrollWidth <= row.clientWidth + 1) return;
    row.classList.add('tabs--slides');
    if (cur) row.scrollLeft += cur.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - cur.offsetWidth) / 2;
    function edge() { row.classList.toggle('is-scrolled', row.scrollLeft > 4); }
    row.addEventListener('scroll', edge, { passive: true }); edge();
  }

  /* Publications ------------------------------------------------------------------- */
  CQ.pubItemHTML = function (x) {
    var title = x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' : esc(x.title);
    var o = x.owner;
    return '<article class="item"><div class="item__meta"><b>' + (x.year ? esc(x.year) : 'Undated') + '</b>' + (x.venue ? '<span>' + esc(x.venue) + '</span>' : '') + '</div>' +
      '<div class="item__main"><h2>' + title + '</h2>' + (x.authors ? '<p class="item__sub">' + esc(x.authors) + '</p>' : '') +
      '<p class="item__foot"><span>On the profile of <a class="inst" href="#/u/' + esc(o.id) + '">' + esc(o.name) + '</a>' + (x.ownerSample ? ' (sample)' : '') + '</span>' +
      (x.cited_by ? '<span>Cited ' + CQ.num(x.cited_by) + (Number(x.cited_by) === 1 ? ' time' : ' times') + '</span>' : '') + '</p></div></article>';
  };
  var PQ = '', PSORT = 'new';
  function pubList() {
    return CQ.store.allPublications({ q: PQ, sort: PSORT }).then(function (list) {
      if (!list.length) return '<div class="empty lib__empty"><b>' + (PQ ? 'No publication matches that' : 'No publications yet') + '</b><p>' + (PQ ? 'Try a word from the title, an author or a journal.' : 'Papers appear here when members add them to their profiles.') + '</p>' + (PQ ? '' : postBtn('publications', 'Post a publication')) + '</div>';
      return list.map(CQ.pubItemHTML).join('');
    });
  }
  CQ.views.publications = {
    nav: 'opportunities',
    mount: showCurrent,
    render: function (p) {
      PSORT = p.sort === 'cited' ? 'cited' : 'new';
      return withCounts(pubList()).then(function (r) {
        var html = r[0];
        function link(k, label) { return '<a href="#/publications' + (k === 'cited' ? '/cited' : '') + '" aria-current="' + (PSORT === k) + '">' + label + '</a>'; }
        var order = link('new', 'Newest') + link('cited', 'Most cited');
        return libraryHead('publications', r[1]) +
          '<div class="lib"><div class="lib__top"><nav class="sidenav" aria-label="Order">' + order + '</nav>' +
            '<div><label class="sr" for="pubq">Search publications</label><input class="input input--line input--big" id="pubq" type="search" placeholder="Search by title, author or journal" value="' + esc(PQ) + '" data-input="pub-q"></div></div>' +
          '<nav class="tabs only-narrow" aria-label="Order">' + order + '</nav>' +
          '<div id="pub-list" class="lib__list">' + html + '</div></div>';
      });
    }
  };
  CQ.inputs['pub-q'] = CQ.debounce(function (el) { PQ = el.value; pubList().then(function (html) { var b = document.getElementById('pub-list'); if (b) b.innerHTML = html; }); }, 160);

  /* Conferences ---------------------------------------------------------------------- */
  function confItem(c) {
    var going = c.going ? CQ.num(c.going) + ' going from The Grove' : 'Nobody from The Grove yet';
    /* What the conference says about sending in papers. Where a member gave only a day, the day is shown. */
    var due = c.deadline || (c.due ? CQ.dateRange(c.due) : '');
    var subs = due ? '<p class="item__due' + (c.closed ? ' is-closed' : '') + '"><b>' + (c.closed ? 'Submissions closed' : 'Submissions') + '</b> ' + esc(due) + '</p>' : '';
    /* One with no member's name on it was entered by The Grove from the conference's own site, on the day it says. */
    var from = c.added_by ? '' : '<span>Listed by The Grove' + (c.checked ? ', checked ' + esc(CQ.dateRange(c.checked)) : '') + '</span>';
    return '<article class="item" data-conf="' + esc(c.id) + '"><div class="item__meta"><b>' + esc(CQ.dateRange(c.start, c.end)) + '</b><span>' + esc(c.place || 'Place to be announced') + '</span></div>' +
      '<div class="item__main"><h2>' + esc(c.name) + '</h2>' + (c.full ? '<p class="item__sub">' + esc(c.full) + '</p>' : '') + subs +
      '<p class="item__foot">' + (c.field ? '<span>' + esc(c.field) + '</span>' : '') + from +
        (c.url ? '<a class="arrow" href="' + esc(c.url) + '" target="_blank" rel="noopener">Conference website</a>' : '') +
        '<span data-going>' + going + '</span>' +
        (c.past ? '' : '<button class="textbtn" type="button" data-act="conf-going" data-id="' + esc(c.id) + '" aria-pressed="' + c.amGoing + '">' + (c.amGoing ? 'You are going' : 'I am going') + '</button>') +
        (c.mine ? '<button class="textbtn textbtn--quiet" type="button" data-act="conf-remove" data-id="' + esc(c.id) + '">Remove</button>' : '') +
      '</p></div></article>';
  }
  CQ.views.conferences = {
    nav: 'opportunities',
    mount: showCurrent,
    render: function (p) {
      var when = p.when === 'past' ? 'past' : 'upcoming';
      return withCounts(CQ.store.conferences({ when: when })).then(function (r) {
        var list = r[0];
        function link(k, label) { return '<a href="#/conferences' + (k === 'past' ? '/past' : '') + '" aria-current="' + (when === k) + '">' + label + '</a>'; }
        var tabs = link('upcoming', 'Upcoming') + link('past', 'Past');
        var body = list.length ? list.map(confItem).join('') :
          '<div class="empty lib__empty"><b>' + (when === 'past' ? 'No past conferences listed' : 'No upcoming conferences listed') + '</b><p>Post one so that others can see who is going.</p>' + postBtn('conferences', 'Post a conference') + '</div>';
        return libraryHead('conferences', r[1]) +
          '<div class="lib"><div class="lib__top lib__top--bare"><nav class="sidenav" aria-label="When">' + tabs + '</nav><div></div></div>' +
          '<nav class="tabs only-narrow" aria-label="When">' + tabs + '</nav>' +
          '<div class="lib__list">' + body + '</div></div>';
      });
    }
  };
  CQ.actions['conf-going'] = function (el) { CQ.store.toggleGoing(el.dataset.id).then(function () { CQ.refresh(); }); };
  CQ.actions['conf-remove'] = function (el) {
    if (!window.confirm('Remove this conference?')) return;
    CQ.store.removeConference(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Conference removed'); });
  };
  /* Grants, hackathons, fellowships and positions ------------------------------------------ */
  function oppItem(x, base, area) {
    var o = x.owner, title = x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' : esc(x.title);
    var dates = x.start ? CQ.dateRange(x.start, x.end) : '';
    var when = x.closed ? (dates || 'Closed ' + CQ.dateRange(x.closes)) : dates ? dates : x.closes ? 'Closes ' + CQ.dateRange(x.closes) : 'No closing date';
    var interest = x.interested ? '<span data-interested>' + CQ.num(x.interested) + ' interested on The Grove</span>' : '';
    /* One with no owner was entered by The Grove from the funder's own page, on the day it says. */
    var from = o ? 'Shared by <a class="inst" href="#/u/' + esc(o.id) + '">' + esc(o.name) + '</a>' + (x.ownerSample ? ' (sample)' : '') :
      'Listed by The Grove' + (x.checked ? ', checked ' + esc(CQ.dateRange(x.checked)) : '');
    return '<article class="item" data-opp="' + esc(x.id) + '"><div class="item__meta"><b>' + esc(when) + '</b>' + (x.place ? '<span>' + esc(x.place) + '</span>' : '') + '</div>' +
      '<div class="item__main"><h2>' + title + '</h2>' + (x.funder ? '<p class="item__by">' + esc(x.funder) + '</p>' : '') + (x.about ? '<p class="item__sub">' + esc(x.about) + '</p>' : '') +
      '<p class="item__foot">' + (x.detail ? '<span>' + esc(x.detail) + '</span>' : '') +
        (x.areaSlug && x.areaSlug !== area ? '<a href="' + base + '/in/' + encodeURIComponent(x.areaSlug) + '" data-area>' + esc(x.area) + '</a>' : '') +
        (dates && x.applyBy ? '<span>Apply by ' + esc(CQ.dateRange(x.applyBy)) + '</span>' : '') +
        '<span>' + from + '</span>' +
        (x.url ? '<a class="arrow" href="' + esc(x.url) + '" target="_blank" rel="noopener">Details</a>' : '') +
        interest +
        (x.closed ? '' : '<button class="textbtn" type="button" data-act="opp-interest" data-id="' + esc(x.id) + '" aria-pressed="' + x.amInterested + '">' + (x.amInterested ? 'You are interested' : 'I am interested') + '</button>') +
        (x.mine ? '<button class="textbtn textbtn--quiet" type="button" data-act="opp-remove" data-id="' + esc(x.id) + '">Remove</button>' : '') +
      '</p></div></article>';
  }
  /* The bar that selects an area: everything first, then each area with how many it holds. */
  function areaBar(base, areas, current, total) {
    function chip(href, label, n, on) { return '<a class="chip" href="' + href + '" aria-current="' + on + '">' + esc(label) + '<span class="n">' + CQ.num(n) + '</span></a>'; }
    return '<nav class="areabar" aria-label="Area"><span class="areabar__label">Area</span>' + chip(base, 'All areas', total, !current) +
      areas.map(function (a) { return chip(base + '/in/' + encodeURIComponent(a.slug), a.name, a.count, a.slug === current); }).join('') + '</nav>';
  }
  CQ.views.opportunities = {
    nav: 'opportunities',
    mount: showCurrent,
    render: function (p) {
      var cur = SECTIONS.filter(function (x) { return x.key === p.kind && x.kind; })[0];
      if (!cur) return CQ.views.conferences.render({});          /* the tab opens on Conferences */
      var when = p.when === 'closed' ? 'closed' : 'open', area = CQ.slug(p.area), base = cur.href + (when === 'closed' ? '/closed' : '');
      return Promise.all([CQ.store.opportunities({ kind: cur.kind, when: when }), CQ.store.opportunityCounts(), CQ.store.opportunityAreas({ kind: cur.kind, when: when }), CQ.store.opportunityAreas({ kind: cur.kind, when: 'any' })]).then(function (r) {
        var all = r[0], areas = r[2], list = area ? all.filter(function (x) { return x.areaSlug === area; }) : all;
        /* An area chosen under Open stays chosen under Closed, even when nothing there has closed. */
        var chosen = area ? (areas.concat(r[3]).filter(function (a) { return a.slug === area; })[0] || { name: p.area, slug: area }) : null;
        if (chosen && !areas.some(function (a) { return a.slug === area; })) areas = areas.concat([{ name: chosen.name, slug: area, count: 0 }]);
        function link(k, label) { return '<a href="' + cur.href + (k === 'closed' ? '/closed' : '') + (area ? '/in/' + encodeURIComponent(area) : '') + '" aria-current="' + (when === k) + '">' + label + '</a>'; }
        var tabs = link('open', 'Open') + link('closed', 'Closed'), bar = areas.length ? areaBar(base, areas, area, all.length) : '';
        var body = list.length ? list.map(function (x) { return oppItem(x, base, area); }).join('') :
          chosen ? '<div class="empty lib__empty"><b>Nothing ' + (when === 'closed' ? 'closed' : 'open') + ' in ' + esc(chosen.name) + ' at the moment</b><p>The other areas may have something.</p><a class="btn btn--line" href="' + base + '">Show all areas</a></div>' :
          '<div class="empty lib__empty"><b>' + (when === 'closed' ? 'Nothing here has closed yet' : 'No ' + cur.label.toLowerCase() + ' listed at the moment') + '</b><p>' + (when === 'closed' ? 'Past ' + cur.label.toLowerCase() + ' stay here for reference.' : 'Post one so that others can find it.') + '</p>' +
          (when === 'closed' ? '' : postBtn(cur.key, 'Post a ' + cur.one)) + '</div>';
        return libraryHead(cur.key, r[1]) +
          '<div class="lib"><div class="lib__top' + (bar ? ' lib__top--bar' : ' lib__top--bare') + '"><nav class="sidenav" aria-label="Open or closed">' + tabs + '</nav><div>' + bar + '</div></div>' +
          '<nav class="tabs only-narrow" aria-label="Open or closed">' + tabs + '</nav>' +
          '<div class="lib__list">' + body + '</div></div>';
      });
    }
  };
  CQ.actions['opp-interest'] = function (el) { CQ.store.toggleInterested(el.dataset.id).then(function () { CQ.refresh(); }); };
  CQ.actions['opp-remove'] = function (el) {
    if (!window.confirm('Remove this from Opportunities?')) return;
    CQ.store.removeOpportunity(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Removed'); });
  };

  /* Posting: one form for every kind. The fields follow the kind that is chosen at the top. */
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function fieldsFor(key, v) {
    var s = section(key), note = '', out;
    function val(n) { return esc(v[n] || ''); }
    function text(name, label, hint, more) { return '<label class="field"><span>' + label + '</span><input class="input" name="' + name + '" value="' + val(name) + '"' + (hint ? ' placeholder="' + hint + '"' : '') + (more || '') + '></label>'; }
    function date(name, label) { return '<label class="field"><span>' + label + '</span><input class="input" type="date" name="' + name + '" value="' + val(name) + '"></label>'; }
    function row(a, b) { return '<div class="formrow">' + a + b + '</div>'; }
    var need = ' required autocomplete="off"', area = text('area', 'Area', 'Writing, statistics, law', ' list="opp-areas" autocomplete="off"');
    if (key === 'conferences') {
      out = row(text('title', 'Short name', 'ICAIF 2027', need), area) + text('full', 'Full name (optional)', 'International Conference on AI in Finance') +
        row(date('start', 'First day'), date('end', 'Last day')) + row(text('place', 'Place', 'City, country'), text('url', 'Website', 'https://')) +
        row(date('due', 'Last day to send in a paper (optional)'), '<div></div>');
      note = 'Leave the dates or the place empty if they have not been announced.';
    } else if (key === 'publications') {
      if (!v.year) v.year = String(new Date().getFullYear());
      out = text('title', 'Title', '', need) + text('authors', 'Authors', 'As they appear on the paper') +
        row(text('venue', 'Journal or venue'), text('year', 'Year', '', ' inputmode="numeric"')) + text('url', 'Link or DOI', 'https://');
      note = 'The paper is added to your profile and listed under Publications.';
    } else {
      out = text('title', 'Title', '', need) + row(text('funder', s.by), area) +
        '<label class="field"><span>What it is</span><textarea class="textarea" name="about" rows="2" placeholder="Who it is for and what it offers">' + val('about') + '</textarea></label>' +
        row(text('detail', s.detail || 'Amount or length', s.hint || 'Up to £5,000, or two years'), date('closes', s.event ? 'Apply by' : 'Closing date')) +
        (s.event ? row(date('start', 'First day'), date('end', 'Last day')) : '') +
        row(text('place', 'Place', 'City, country, or online'), text('url', 'Link', 'https://'));
    }
    return out + (note ? '<p class="muted" style="margin-bottom:16px">' + note + '</p>' : '') + '<button class="btn" type="submit">Post the ' + s.one + '</button>';
  }
  CQ.actions['opp-add'] = function (el) {
    var key = section(el.dataset.kind) ? el.dataset.kind : 'grants';
    /* Opened from the feed, the form starts with what was being written there. */
    var composer = el.closest('form[data-form=post]'), draft = composer ? composer.elements.body.value.trim() : '';
    CQ.store.areaNames().then(function (areas) {
      var box = CQ.modal('Post an opportunity', '<form data-form="opp-add" novalidate>' +
        '<div class="kinds kinds--pick" role="radiogroup" aria-label="What you are posting">' + SECTIONS.map(function (x) {
          return '<label><input type="radio" name="category" value="' + x.key + '"' + (x.key === key ? ' checked' : '') + ' data-change="opp-kind"><span>' + cap(x.one) + '</span></label>'; }).join('') + '</div>' +
        '<div data-opp-fields>' + fieldsFor(key, { about: draft }) + '</div>' +
        '<datalist id="opp-areas">' + areas.map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist></form>');
      var first = box.querySelector('input[name=title]'); if (first) first.focus();
    });
  };
  /* Choosing another kind changes the fields and keeps what has been typed. */
  var typed = {};
  CQ.changes['opp-kind'] = function (el) {
    var box = el.form.querySelector('[data-opp-fields]');
    if (!document.body.contains(typed.form)) typed = { form: el.form, v: {} };
    Array.prototype.forEach.call(box.querySelectorAll('input, textarea'), function (i) { typed.v[i.name] = i.value; });
    box.innerHTML = fieldsFor(el.value, typed.v);
  };
  CQ.forms['opp-add'] = function (form) {
    var f = form.elements, key = f.category.value, s = section(key);
    function val(n) { return f[n] ? f[n].value.trim() : ''; }
    var url = val('url');
    if (key === 'publications' && /^10\.\d{4,}\//.test(url)) url = 'https://doi.org/' + url;
    else if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    /* Something posted with dates that have already passed is shown where it sits, under Past or Closed. */
    function done(href, over) { CQ.closeModal(); CQ.go(href); CQ.toast(over ? 'Posted under ' + over + ', as its dates have passed' : 'Posted under ' + s.label); }
    var job;
    if (key === 'conferences') {
      job = CQ.store.addConference({ name: val('title'), full: val('full'), field: val('area'), start: val('start'), end: val('end'), place: val('place'), url: url, due: val('due') }).then(function (id) {
        return CQ.store.conferences({ when: 'past' }).then(function (past) { var over = past.some(function (c) { return c.id === id; }); done('#/conferences' + (over ? '/past' : ''), over ? 'Past' : ''); });
      });
    } else if (key === 'publications') {
      job = CQ.store.addPublication({ title: val('title'), authors: val('authors'), venue: val('venue'), year: val('year'), url: url }).then(function () { PQ = ''; done('#/publications'); });
    } else {
      job = CQ.store.addOpportunity({ kind: s.kind, title: val('title'), funder: val('funder'), area: val('area'), about: val('about'), detail: val('detail'), place: val('place'), closes: val('closes'), start: s.event ? val('start') : '', end: s.event ? val('end') : '', url: url }).then(function (id) {
        return CQ.store.opportunities({ kind: s.kind, when: 'closed' }).then(function (closed) { var over = closed.some(function (x) { return x.id === id; }); done(s.href + (over ? '/closed' : ''), over ? 'Closed' : ''); });
      });
    }
    job.catch(function (e) { CQ.toast(e.message); if (f.title) f.title.focus(); });
  };

  /* Data ------------------------------------------------------------------------------- */
  var KINDS = ['Dataset', 'Benchmark', 'Corpus', 'Replication files', 'Code'];
  var LICENCES = ['CC BY 4.0', 'CC BY-SA 4.0', 'CC BY-NC 4.0', 'CC0', 'MIT', 'Apache 2.0', 'On request', 'Other'];
  CQ.dataItemHTML = function (x) {
    var title = x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' : esc(x.title);
    var o = x.owner, used = x.users ? 'Used by ' + CQ.num(x.users) + ' on The Grove' : 'Nobody on The Grove uses it yet';
    return '<article class="item" data-dataset="' + esc(x.id) + '"><div class="item__meta"><b>' + esc(x.kind || 'Dataset') + '</b><span>' + esc([x.format, x.size].filter(Boolean).join(', ')) + '</span></div>' +
      '<div class="item__main"><h2>' + title + '</h2>' + (x.about ? '<p class="item__sub">' + esc(x.about) + '</p>' : '') +
      '<p class="item__foot"><span>Shared by <a class="inst" href="#/u/' + esc(o.id) + '">' + esc(o.name) + '</a>' + (x.ownerSample ? ' (sample)' : '') + (x.year ? ', ' + esc(x.year) : '') + '</span>' +
        (x.licence ? '<span>Licence: ' + esc(x.licence) + '</span>' : '') +
        (x.url ? '<a class="arrow" href="' + esc(x.url) + '" target="_blank" rel="noopener">Open the data</a>' : '') +
        '<span data-users>' + used + '</span>' +
        (x.mine ? '<button class="textbtn textbtn--quiet" type="button" data-act="data-remove" data-id="' + esc(x.id) + '">Remove</button>' :
          '<button class="textbtn" type="button" data-act="data-use" data-id="' + esc(x.id) + '" aria-pressed="' + x.iUse + '">' + (x.iUse ? 'You use this' : 'I use this') + '</button>') +
      '</p></div></article>';
  };
  var DQ = '', DSORT = 'new';
  function dataList() {
    return CQ.store.datasets({ q: DQ, sort: DSORT }).then(function (list) {
      if (!list.length) return '<div class="empty lib__empty"><b>' + (DQ ? 'No data matches that' : 'No data has been shared yet') + '</b><p>' + (DQ ? 'Try a word from the title, the format or the name of the person who shared it.' : 'Share a dataset so that others can find it and say that they use it.') + '</p>' +
        (DQ ? '' : '<button class="btn" type="button" data-act="data-add">Share a dataset</button>') + '</div>';
      return list.map(CQ.dataItemHTML).join('');
    });
  }
  CQ.views.data = {
    nav: 'data',
    render: function (p) {
      DSORT = p.sort === 'used' ? 'used' : 'new';
      return dataList().then(function (html) {
        function link(k, label) { return '<a href="#/data' + (k === 'used' ? '/used' : '') + '" aria-current="' + (DSORT === k) + '">' + label + '</a>'; }
        var order = link('new', 'Newest') + link('used', 'Most used');
        return CQ.pageHead('Data', 'Datasets, benchmarks and corpora shared by people on The Grove', '<button class="btn" type="button" data-act="data-add">Share a dataset</button>') +
          '<div class="lib"><div class="lib__top"><nav class="sidenav" aria-label="Order">' + order + '</nav>' +
            '<div><label class="sr" for="dataq">Search data</label><input class="input input--line input--big" id="dataq" type="search" placeholder="Search by title, format or person" value="' + esc(DQ) + '" data-input="data-q"></div></div>' +
          '<nav class="tabs only-narrow" aria-label="Order">' + order + '</nav>' +
          '<div id="data-list" class="lib__list">' + html + '</div></div>';
      });
    }
  };
  CQ.inputs['data-q'] = CQ.debounce(function (el) { DQ = el.value; dataList().then(function (html) { var b = document.getElementById('data-list'); if (b) b.innerHTML = html; }); }, 160);
  CQ.actions['data-use'] = function (el) { CQ.store.toggleUseDataset(el.dataset.id).then(function () { CQ.refresh(); }); };
  CQ.actions['data-remove'] = function (el) {
    if (!window.confirm('Remove this dataset from The Grove? The data itself stays where it is hosted.')) return;
    CQ.store.removeDataset(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Dataset removed'); });
  };
  CQ.actions['data-add'] = function () {
    function options(list) { return list.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join(''); }
    CQ.modal('Share a dataset', '<p class="muted" style="margin-bottom:16px">The Grove lists the data and points to where it is kept. It does not store the files.</p>' +
      '<form data-form="data-add" novalidate>' +
      '<label class="field"><span>Title</span><input class="input" name="title" required autocomplete="off"></label>' +
      '<label class="field"><span>What it contains</span><textarea class="textarea" name="about" rows="3" placeholder="What was measured or collected, and how"></textarea></label>' +
      '<div class="formrow"><label class="field"><span>Kind</span><select class="select" name="kind">' + options(KINDS) + '</select></label>' +
      '<label class="field"><span>Licence</span><select class="select" name="licence">' + options(LICENCES) + '</select></label></div>' +
      '<div class="formrow"><label class="field"><span>Format</span><input class="input" name="format" placeholder="CSV, Parquet, JSON Lines"></label>' +
      '<label class="field"><span>Size</span><input class="input" name="size" placeholder="48,000 rows"></label></div>' +
      '<div class="formrow"><label class="field"><span>Link or DOI</span><input class="input" name="url" placeholder="https://"></label>' +
      '<label class="field"><span>Year</span><input class="input" name="year" inputmode="numeric" value="' + new Date().getFullYear() + '"></label></div>' +
      '<button class="btn" type="submit">Share the dataset</button></form>');
  };
  CQ.forms['data-add'] = function (form) {
    var f = form.elements, url = f.url.value.trim();
    if (url && /^10\.\d{4,}\//.test(url)) url = 'https://doi.org/' + url;
    else if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    CQ.store.addDataset({ title: f.title.value, about: f.about.value, kind: f.kind.value, licence: f.licence.value, format: f.format.value, size: f.size.value, url: url, year: f.year.value })
      .then(function () { CQ.closeModal(); DQ = ''; CQ.go('#/data'); CQ.toast('Dataset shared'); })
      .catch(function (e) { CQ.toast(e.message); f.title.focus(); });
  };
})();
