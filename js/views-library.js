/* Opportunities (conferences, journals, publications, grants, hackathons, fellowships and positions, in one tab)
   and Resources, whose first section is the data that members share. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = CQ.esc;

  /* The sections of the Opportunities tab. Conferences and Publications keep their own lists;
     the others share one. To add a kind (prizes, summer schools), add a line here: kind is the word
     it is stored under, by is what the form calls whoever offers it, and event: true is for a kind
     that happens on given days, so the form asks for them. detail and hint are what the form calls
     the short line under an entry, where "Amount or length" would not suit. find names an outside
     source that the section can search (js/store.js, find). */
  var SECTIONS = [
    { key: 'conferences', label: 'Conferences', one: 'conference', href: '#/conferences', line: 'Where the field meets, when papers are due, and who from The Grove will be there' },
    { key: 'journals', kind: 'journal', label: 'Journals', one: 'journal', by: 'Publisher', href: '#/opportunities/journals', line: 'Journals to send work to, and how each takes papers', detail: 'How it takes papers', hint: 'Rolling submissions, or a special issue', find: 'doaj' },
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
    /* A row that is wider than the screen slides sideways: the sections, and on a narrow screen a long bar of areas. */
    Array.prototype.forEach.call(document.querySelectorAll('.tabs--sections, .areabar--many'), function (row) {
      var cur = row.querySelector('[aria-current="true"]');
      if (row.scrollWidth <= row.clientWidth + 1) return;
      row.classList.add(row.classList.contains('areabar') ? 'areabar--slides' : 'tabs--slides');
      if (cur) row.scrollLeft += cur.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - cur.offsetWidth) / 2;
      function edge() { row.classList.toggle('is-scrolled', row.scrollLeft > 4); }
      row.addEventListener('scroll', edge, { passive: true }); edge();
    });
  }

  /* Entries that nobody on The Grove typed in: where one came from, and under a list the credit each source
     asks for with the day it was last read (SETUP.md, Sources). Only the sources with an entry in the list are named. */
  /* A long list is shown a part at a time. How much of it is open is remembered while the same list stays in view,
     so that marking one entry does not close the list up again. */
  var STEP = 40, shown = { key: '', n: STEP };
  function moreRow(total) {
    var left = total - shown.n;
    return '<p class="lib__more" data-more><button class="btn btn--line" type="button" data-act="list-more">' + (left > STEP ? 'Show ' + STEP + ' more' : 'Show the last ' + left) + '</button>' +
      '<span>' + CQ.num(shown.n) + ' of ' + CQ.num(total) + ' shown</span></p>';
  }
  function part(key, items) {
    if (shown.key !== key) shown = { key: key, n: STEP };
    if (items.length <= shown.n + 8) return items.join('');            /* a handful more is not worth a button */
    return items.map(function (html, i) { return i < shown.n ? html : html.replace('<article class="item"', '<article class="item" hidden'); }).join('') + moreRow(items.length);
  }
  CQ.actions['list-more'] = function (el) {
    var row = el.closest('[data-more]'), list = row.parentNode, rest = list.querySelectorAll('.item[hidden]'), first = rest[0], i;
    for (i = 0; i < rest.length && i < STEP; i++) rest[i].hidden = false;
    shown.n += STEP;
    if (rest.length > STEP) row.outerHTML = moreRow(list.querySelectorAll('.item').length); else list.removeChild(row);
    /* The place is kept for someone using the keyboard: the first entry that has just appeared. */
    var to = first && (first.querySelector('h2 a') || first.querySelector('a, button'));
    if (to) to.focus({ preventScroll: true });
  };
  function fromSource(f) { return 'From ' + (f.url ? '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.name) + '</a>' : esc(f.name)); }
  function credits(sources, list) {
    var used = sources.filter(function (s) { return list.some(function (x) { return x.from && x.from.id === s.id; }); });
    if (!used.length) return '';
    return '<details class="sources"><summary>Where some of these come from</summary><ul>' + used.map(function (s) {
      return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a><span>' + esc(s.credit) + (s.ok_at ? ' Last read on ' + esc(CQ.dateRange(String(s.ok_at).slice(0, 10))) + '.' : '') + '</span></li>';
    }).join('') + '</ul><p>The Grove reads these sources itself, most of them every night, and has not checked their entries. The link on an entry leads to it at its source.</p></details>';
  }

  /* Publications ------------------------------------------------------------------- */
  CQ.pubItemHTML = function (x) {
    var title = x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' : esc(x.title);
    var o = x.owner;
    return '<article class="item"><div class="item__meta"><b>' + (x.year ? esc(x.year) : 'Undated') + '</b>' + (x.venue ? '<span>' + esc(x.venue) + '</span>' : '') + '</div>' +
      '<div class="item__main"><h2>' + title + '</h2>' + (x.authors ? '<p class="item__sub">' + esc(x.authors) + '</p>' : '') +
      '<p class="item__foot">' + (x.retracted ? '<span class="flag">Retracted</span>' : '') + '<span>On the profile of <a class="inst" href="#/u/' + esc(o.id) + '">' + esc(o.name) + '</a>' + (x.ownerSample ? ' (sample)' : '') + '</span>' +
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
  function confItem(c, base, disc, sub) {
    var going = c.going ? CQ.num(c.going) + ' going from The Grove' : 'Nobody from The Grove yet';
    /* What the conference says about sending in papers. Where a member gave only a day, the day is shown. */
    var due = c.deadline || (c.due ? CQ.dateRange(c.due) : '');
    var subs = due ? '<p class="item__due' + (c.closed ? ' is-closed' : '') + '"><b>' + (c.closed ? 'Submissions closed' : 'Submissions') + '</b> ' + esc(due) + '</p>' : '';
    /* One with no member's name on it was entered by The Grove from the conference's own site, on the day it says. */
    var from = c.added_by ? '' : c.from ? '<span>' + fromSource(c.from) + ', not checked by The Grove</span>' : '<span>Listed by The Grove' + (c.checked ? ', checked ' + esc(CQ.dateRange(c.checked)) : '') + '</span>';
    return '<article class="item" data-conf="' + esc(c.id) + '"><div class="item__meta"><b>' + esc(CQ.dateRange(c.start, c.end)) + '</b><span>' + esc(c.place || 'Place to be announced') + '</span></div>' +
      '<div class="item__main"><h2>' + esc(c.name) + '</h2>' + (c.full ? '<p class="item__sub">' + esc(c.full) + '</p>' : '') + subs +
      /* Where it is filed, as a way to the others filed there: the area if it has one, or else the discipline. */
      '<p class="item__foot">' + (c.areaSlug ? (c.discSlug === disc && c.areaSlug === sub ? '' : '<a href="' + base + '/in/' + encodeURIComponent(c.discSlug) + '/' + encodeURIComponent(c.areaSlug) + '" data-area>' + esc(c.area) + '</a>') :
        c.discSlug && c.discSlug !== disc ? '<a href="' + base + '/in/' + encodeURIComponent(c.discSlug) + '" data-area>' + esc(c.disc) + '</a>' : '') + from +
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
      var when = p.when === 'past' ? 'past' : 'upcoming', disc = CQ.slug(p.area), sub = CQ.slug(p.sub), base = '#/conferences' + (when === 'past' ? '/past' : '');
      return Promise.all([CQ.store.conferences({ when: when }), CQ.store.opportunityCounts(), CQ.store.conferenceAreas({ when: when }), CQ.store.sources('conferences'), CQ.store.conferenceAreas({ when: when === 'past' ? 'upcoming' : 'past' })]).then(function (r) {
        var all = r[0], discs = r[2], known = discs.concat(r[4]);
        function named(listOf, slug) { return listOf.filter(function (x) { return x.slug === slug; })[0]; }
        /* An address from before there were disciplines names an area alone: it is found under its discipline. */
        if (disc && !sub && !named(known, disc)) { var home = known.filter(function (d) { return named(d.areas, disc); })[0]; if (home) { sub = disc; disc = home.slug; } }
        var list = !disc ? all : all.filter(function (c) { return c.discSlug === disc && (!sub || c.areaSlug === sub); });
        /* What was chosen under Upcoming stays chosen under Past, even when nothing there has been held yet. */
        var chosen = disc ? (named(discs, disc) || named(known, disc) || { name: p.area, slug: disc, count: 0, areas: [] }) : null;
        if (chosen && !named(discs, disc)) discs = discs.concat([{ name: chosen.name, slug: disc, count: 0, areas: [] }]);
        var within = chosen ? chosen.areas : [], inner = sub ? (named(within, sub) || named((named(known.slice().reverse(), disc) || chosen).areas, sub) || { name: p.sub || sub, slug: sub, count: 0 }) : null;
        if (inner && !named(within, sub)) within = within.concat([{ name: inner.name, slug: sub, count: 0 }]);
        var where = inner ? inner.name : chosen ? chosen.name : '', back = inner ? base + '/in/' + encodeURIComponent(disc) : base;
        function link(k, label) { return '<a href="#/conferences' + (k === 'past' ? '/past' : '') + (disc ? '/in/' + encodeURIComponent(disc) + (sub ? '/' + encodeURIComponent(sub) : '') : '') + '" aria-current="' + (when === k) + '">' + label + '</a>'; }
        var tabs = link('upcoming', 'Upcoming') + link('past', 'Past');
        /* Disciplines first, and under the chosen one the areas within it. Where every conference is of one
           discipline, its areas are the only row. */
        var only = !chosen && discs.length === 1 ? discs[0] : null, shown = chosen || only, inside = chosen ? within : only ? only.areas : [];
        var bar = (discs.length > 1 ? areaBar(base, discs, disc, all.length) : '') +
          (shown && inside.length > 1 ? areaBar(base + '/in/' + encodeURIComponent(shown.slug), inside, sub, shown.count, { label: shown.name, all: 'All', path: '/', sub: discs.length > 1 }) : '');
        var body = list.length ? part('conferences/' + when + '/' + disc + '/' + sub, list.map(function (c) { return confItem(c, base, disc, sub); })) :
          chosen ? '<div class="empty lib__empty"><b>No ' + (when === 'past' ? 'past' : 'upcoming') + ' conferences in ' + esc(where) + '</b><p>The other areas may have something.</p><a class="btn btn--line" href="' + back + '">' + (inner ? 'Show all of ' + esc(chosen.name) : 'Show all areas') + '</a></div>' :
          '<div class="empty lib__empty"><b>' + (when === 'past' ? 'No past conferences listed' : 'No upcoming conferences listed') + '</b><p>Post one so that others can see who is going.</p>' + postBtn('conferences', 'Post a conference') + '</div>';
        return libraryHead('conferences', r[1]) +
          '<div class="lib"><div class="lib__top' + (bar ? ' lib__top--bar' : ' lib__top--bare') + '"><nav class="sidenav" aria-label="When">' + tabs + '</nav><div>' + bar + '</div></div>' +
          '<nav class="tabs only-narrow" aria-label="When">' + tabs + '</nav>' +
          '<div class="lib__list">' + body + '</div>' + credits(r[3], list) + '</div>';
      });
    }
  };
  CQ.actions['conf-going'] = function (el) { CQ.store.toggleGoing(el.dataset.id).then(function () { CQ.refresh(); }); };
  CQ.actions['conf-remove'] = function (el) {
    if (!window.confirm('Remove this conference?')) return;
    CQ.store.removeConference(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Conference removed'); });
  };
  /* Grants, hackathons, fellowships and positions ------------------------------------------ */
  function oppItem(x, base, area, sub, byRegion) {
    /* Where a section is chosen by region first, an entry's own area leads to that area within its own region. */
    if (byRegion) base = base + '/region/' + encodeURIComponent(x.regionSlug);
    var o = x.owner, title = x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' : esc(x.title);
    var dates = x.start ? CQ.dateRange(x.start, x.end) : '';
    var when = x.closed ? (dates || 'Closed ' + CQ.dateRange(x.closes)) : dates ? dates : x.closes ? 'Closes ' + CQ.dateRange(x.closes) : 'No closing date';
    var interest = x.interested ? '<span data-interested>' + CQ.num(x.interested) + ' interested on The Grove</span>' : '';
    /* One with no owner was entered by The Grove from the funder's own page, on the day it says. */
    var from = o ? 'Shared by <a class="inst" href="#/u/' + esc(o.id) + '">' + esc(o.name) + '</a>' + (x.ownerSample ? ' (sample)' : '') :
      x.from ? fromSource(x.from) : 'Listed by The Grove' + (x.checked ? ', checked ' + esc(CQ.dateRange(x.checked)) : '');
    return '<article class="item" data-opp="' + esc(x.id) + '"><div class="item__meta"><b>' + esc(when) + '</b>' + (x.place ? '<span>' + esc(x.place) + '</span>' : '') + '</div>' +
      '<div class="item__main"><h2>' + title + '</h2>' + (x.funder ? '<p class="item__by">' + esc(x.funder) + '</p>' : '') + (x.about ? '<p class="item__sub">' + esc(x.about) + '</p>' : '') +
      '<p class="item__foot">' + (x.detail ? '<span>' + esc(x.detail) + '</span>' : '') +
        (x.subSlug ? (x.subSlug !== sub || x.areaSlug !== area ? '<a href="' + base + '/in/' + encodeURIComponent(x.areaSlug) + '/' + encodeURIComponent(x.subSlug) + '" data-area>' + esc(x.sub) + '</a>' : '') :
          x.areaSlug && x.areaSlug !== area ? '<a href="' + base + '/in/' + encodeURIComponent(x.areaSlug) + '" data-area>' + esc(x.area) + '</a>' : '') +
        (dates && x.applyBy ? '<span>Apply by ' + esc(CQ.dateRange(x.applyBy)) + '</span>' : '') +
        '<span>' + from + '</span>' +
        (x.url ? '<a class="arrow" href="' + esc(x.url) + '" target="_blank" rel="noopener">Details</a>' : '') +
        interest +
        (x.closed ? '' : '<button class="textbtn" type="button" data-act="opp-interest" data-id="' + esc(x.id) + '" aria-pressed="' + x.amInterested + '">' + (x.amInterested ? 'You are interested' : 'I am interested') + '</button>') +
        (x.mine ? '<button class="textbtn textbtn--quiet" type="button" data-act="opp-remove" data-id="' + esc(x.id) + '">Remove</button>' : '') +
      '</p></div></article>';
  }
  /* The bar that selects an area: everything first, then each area with how many it holds. */
  function areaBar(base, areas, current, total, o) {
    o = o || { label: 'Area', all: 'All areas', path: '/in/' };   /* or, for the areas within one discipline: its name, All, and one step further down the address */
    function chip(href, label, n, on) { return '<a class="chip" href="' + href + '" aria-current="' + on + '">' + esc(label) + '<span class="n">' + CQ.num(n) + '</span></a>'; }
    return '<nav class="areabar' + (areas.length > 6 ? ' areabar--many' : '') + (o.sub ? ' areabar--within' : '') + '" aria-label="' + esc(o.aria || (o.path === '/' ? 'Area within ' + o.label : 'Area')) + '"><span class="areabar__label">' + esc(o.label) + '</span>' + chip(base, o.all, total, !current) +
      areas.map(function (a) { return chip(base + o.path + encodeURIComponent(a.slug), a.name, a.count, a.slug === current); }).join('') + '</nav>';
  }
  CQ.views.opportunities = {
    nav: 'opportunities',
    mount: showCurrent,
    render: function (p) {
      var cur = SECTIONS.filter(function (x) { return x.key === p.kind && x.kind; })[0];
      if (!cur) return CQ.views.conferences.render({});          /* the tab opens on Conferences */
      var when = p.when === 'closed' ? 'closed' : 'open', region = CQ.slug(p.region), area = CQ.slug(p.area), sub = CQ.slug(p.sub), top = cur.href + (when === 'closed' ? '/closed' : '');
      /* A section whose entries are in more than one region is chosen by region first, and the topics appear once a
         region has been chosen. Journals and the like, which are in no region, keep the one bar of areas. */
      return Promise.all([CQ.store.opportunityRegions({ kind: cur.kind, when: when }), CQ.store.opportunityRegions({ kind: cur.kind, when: 'any' })]).then(function (rg) {
        var byRegion = rg[1].length > 1, regions = rg[0];
        if (!byRegion) region = '';
        var place = region ? (rg[0].concat(rg[1]).filter(function (g) { return g.slug === region; })[0] || { name: p.region, slug: region, count: 0 }) : null;
        if (place && !regions.some(function (g) { return g.slug === region; })) regions = regions.concat([{ name: place.name, slug: region, count: 0 }]);
        var base = top + (region ? '/region/' + encodeURIComponent(region) : ''), at = region || undefined;
      return Promise.all([CQ.store.opportunities({ kind: cur.kind, when: when, region: at }), CQ.store.opportunityCounts(), CQ.store.opportunityAreas({ kind: cur.kind, when: when, region: at }), CQ.store.opportunityAreas({ kind: cur.kind, when: 'any', region: at }), CQ.store.sources('opportunities'), cur.find ? CQ.store.sources(cur.find) : [], CQ.store.opportunities({ kind: cur.kind, when: when })]).then(function (r) {
        var all = r[0], areas = r[2], known = areas.concat(r[3]), everywhere = r[6].length;
        function named(of, slug) { return of.filter(function (a) { return a.slug === slug; })[0]; }
        /* An address that names an area alone finds it within its group, where it now has one. */
        if (area && !sub && !named(known, area)) { var home = known.filter(function (g) { return named(g.areas || [], area); })[0]; if (home) { sub = area; area = home.slug; } }
        var list = !area ? all : all.filter(function (x) { return x.areaSlug === area && (!sub || x.subSlug === sub); });
        /* What was chosen under Open stays chosen under Closed, even when nothing there has closed. */
        var chosen = area ? (named(areas, area) || named(known, area) || { name: p.area, slug: area, count: 0, areas: [] }) : null;
        if (chosen && !named(areas, area)) areas = areas.concat([{ name: chosen.name, slug: area, count: 0, areas: [] }]);
        var within = chosen ? (chosen.areas || []) : [], inner = sub ? (named(within, sub) || named((named(known.slice().reverse(), area) || chosen).areas || [], sub) || { name: p.sub || sub, slug: sub, count: 0 }) : null;
        if (inner && !named(within, sub)) within = within.concat([{ name: inner.name, slug: sub, count: 0 }]);
        var where = [inner ? inner.name : chosen ? chosen.name : '', place ? place.name : ''].filter(Boolean).join(', '), back = inner ? base + '/in/' + encodeURIComponent(area) : chosen ? base : top;
        function link(k, label) { return '<a href="' + cur.href + (k === 'closed' ? '/closed' : '') + (region ? '/region/' + encodeURIComponent(region) : '') + (area ? '/in/' + encodeURIComponent(area) + (sub ? '/' + encodeURIComponent(sub) : '') : '') + '" aria-current="' + (when === k) + '">' + label + '</a>'; }
        /* The regions first, where there are several; then the topics, once a region is chosen; and under a chosen area
           that holds areas of its own (the fields of the journals), those. */
        var topics = !byRegion || region || area;
        var tabs = link('open', 'Open') + link('closed', 'Closed'),
          bar = (byRegion ? areaBar(top, regions, region, everywhere, { label: 'Region', all: 'All regions', path: '/region/', aria: 'Region' }) : '') +
          (topics && areas.length ? areaBar(base, areas, area, all.length, byRegion ? { label: 'Topic', all: 'All topics', path: '/in/', aria: 'Topic' + (place ? ' in ' + place.name : ''), sub: true } : null) : '') +
          (chosen && within.length > 1 ? areaBar(base + '/in/' + encodeURIComponent(area), within, sub, chosen.count, { label: chosen.name, all: 'All', path: '/', sub: true }) : '');
        var body = list.length ? part(cur.key + '/' + when + '/' + region + '/' + area + '/' + sub, list.map(function (x) { return oppItem(x, top, area, sub, byRegion); })) :
          chosen || place ? '<div class="empty lib__empty"><b>Nothing ' + (when === 'closed' ? 'closed' : 'open') + ' in ' + esc(where) + ' at the moment</b><p>' + (chosen ? 'The other topics may have something.' : 'The other regions may have something.') + '</p>' +
            '<a class="btn btn--line" href="' + back + '">' + (inner ? 'Show all of ' + esc(chosen.name) : chosen && place ? 'Show all of ' + esc(place.name) : chosen ? 'Show all areas' : 'Show all regions') + '</a></div>' :
          '<div class="empty lib__empty"><b>' + (when === 'closed' ? 'Nothing here has closed yet' : 'No ' + cur.label.toLowerCase() + ' listed at the moment') + '</b><p>' + (when === 'closed' ? 'Past ' + cur.label.toLowerCase() + ' stay here for reference.' : 'Post one so that others can find it.') + '</p>' +
          (when === 'closed' ? '' : postBtn(cur.key, 'Post a ' + cur.one)) + '</div>';
        return libraryHead(cur.key, r[1]) +
          '<div class="lib"><div class="lib__top' + (bar ? ' lib__top--bar' : ' lib__top--bare') + '"><nav class="sidenav" aria-label="Open or closed">' + tabs + '</nav><div>' + bar + '</div></div>' +
          '<nav class="tabs only-narrow" aria-label="Open or closed">' + tabs + '</nav>' +
          '<div class="lib__list">' + body + '</div>' + credits(r[4], list) + (r[5].length && when === 'open' ? finder(cur, r[5][0]) : '') + '</div>';
      });
      });
    }
  };
  /* Searching an outside source from a section: journals in DOAJ. What is found is shown and not kept. */
  function finder(cur, source) {
    return '<section class="finder"><h2>Search open access journals</h2><form class="finder__form" data-form="find-journals" novalidate>' +
      '<label class="sr" for="find-q">Search ' + esc(source.name) + '</label><input class="input input--line" id="find-q" name="q" type="search" placeholder="A subject, a title or a publisher" autocomplete="off">' +
      '<button class="btn btn--line" type="submit">Search ' + esc(source.name) + '</button></form><div class="lib__list" data-found aria-live="polite"></div>' +
      '<p class="finder__note">' + esc(source.credit) + ' What is found is shown here and is not kept on The Grove.</p></section>';
  }
  function journalFound(j) {
    var title = j.url ? '<a href="' + esc(j.url) + '" target="_blank" rel="noopener">' + esc(j.title) + '</a>' : esc(j.title);
    return '<article class="item"><div class="item__meta"><b>' + esc(j.fees || 'Fees not stated') + '</b>' + (j.country ? '<span>' + esc(j.country) + '</span>' : '') + '</div>' +
      '<div class="item__main"><h2>' + title + '</h2>' + (j.publisher ? '<p class="item__by">' + esc(j.publisher) + '</p>' : '') +
      '<p class="item__foot">' + (j.subjects || []).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + (j.licence ? '<span>Licence: ' + esc(j.licence) + '</span>' : '') +
        (j.doaj ? '<a class="arrow" href="' + esc(j.doaj) + '" target="_blank" rel="noopener">Its record in DOAJ</a>' : '') + '</p></div></article>';
  }
  CQ.forms['find-journals'] = function (form) {
    var box = form.parentNode.querySelector('[data-found]'), q = form.elements.q.value.trim();
    if (!q) { form.elements.q.focus(); return; }
    box.innerHTML = '<p class="muted">Searching.</p>';
    CQ.store.find('doaj', q).then(function (d) {
      var list = (d && d.results) || [];
      box.innerHTML = list.length ? list.map(journalFound).join('') + (d.total > list.length ? '<p class="muted">The first ' + list.length + ' of ' + CQ.num(d.total) + '. Add a word to narrow the search.</p>' : '') :
        '<div class="empty lib__empty"><b>No journal matches that</b><p>Try a subject, or a word from the title.</p></div>';
    }).catch(function (e) { box.innerHTML = '<p class="muted">' + esc(e.message) + '</p>'; });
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

  /* Resources ---------------------------------------------------------------------------- */
  /* The sections of the Resources tab: Events, which the tab opens on, then Datasets. Another section (software,
     teaching materials) is a line here and a view of its own, as in Opportunities. */
  var RESOURCES = [
    { key: 'events', label: 'Events', href: '#/resources/events', line: 'Lectures, seminars, talks and courses at universities, laboratories and research centres, soonest first' },
    { key: 'datasets', label: 'Datasets', href: '#/resources/datasets', line: 'Datasets, benchmarks and corpora shared by people on The Grove' }
  ];
  function resourcesHead(key, counts, action) {
    var cur = RESOURCES.filter(function (x) { return x.key === key; })[0];
    return CQ.pageHead('Resources', cur.line, action) +
      '<nav class="tabs tabs--sections" aria-label="Kinds of resource">' + RESOURCES.map(function (x) {
        return '<a href="' + x.href + '" aria-current="' + (x.key === key) + '">' + x.label + '<span class="n">' + CQ.num(counts[x.key] || 0) + '</span></a>';
      }).join('') + '</nav>';
  }

  /* Datasets ------------------------------------------------------------------------------ */
  var KINDS = ['Dataset', 'Benchmark', 'Corpus', 'Replication files', 'Code'];
  var LICENCES = ['CC BY 4.0', 'CC BY-SA 4.0', 'CC BY-NC 4.0', 'CC0', 'MIT', 'Apache 2.0', 'On request', 'Other'];
  CQ.dataItemHTML = function (x) {
    var title = x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' : esc(x.title);
    var o = x.owner, used = x.users ? 'Used by ' + CQ.num(x.users) + ' on The Grove' : 'Nobody on The Grove uses it yet';
    return '<article class="item" data-dataset="' + esc(x.id) + '"><div class="item__meta"><b>' + esc(x.kind || 'Dataset') + '</b><span>' + esc([x.format, x.size].filter(Boolean).join(', ')) + '</span></div>' +
      '<div class="item__main"><h2>' + title + '</h2>' + (x.about ? '<p class="item__sub">' + esc(x.about) + '</p>' : '') +
      '<p class="item__foot"><span>' + (o ? 'Shared by <a class="inst" href="#/u/' + esc(o.id) + '">' + esc(o.name) + '</a>' + (x.ownerSample ? ' (sample)' : '') : x.from ? fromSource(x.from) : '') + (x.year ? ', ' + esc(x.year) : '') + '</span>' +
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
  CQ.views.resources = {
    nav: 'resources',
    mount: showCurrent,
    render: function (p) {
      DSORT = p.sort === 'used' ? 'used' : 'new';
      return Promise.all([dataList(), CQ.store.datasets({ listed: true }), CQ.store.sources('datasets'), CQ.store.datasets({}), CQ.store.events({})]).then(function (r) {
        var html = r[0], listed = r[1];
        function link(k, label) { return '<a href="#/resources/datasets' + (k === 'used' ? '/used' : '') + '" aria-current="' + (DSORT === k) + '">' + label + '</a>'; }
        var order = link('new', 'Newest') + link('used', 'Most used');
        return resourcesHead('datasets', { datasets: r[3].length + listed.length, events: r[4].length }, '<button class="btn" type="button" data-act="data-add">Share a dataset</button>') +
          '<div class="lib"><div class="lib__top"><nav class="sidenav" aria-label="Order">' + order + '</nav>' +
            '<div><label class="sr" for="dataq">Search data</label><input class="input input--line input--big" id="dataq" type="search" placeholder="Search by title, format or person" value="' + esc(DQ) + '" data-input="data-q"></div></div>' +
          '<nav class="tabs only-narrow" aria-label="Order">' + order + '</nav>' +
          '<div id="data-list" class="lib__list">' + html + '</div>' +
          (listed.length ? '<section class="finder"><h2>In use elsewhere</h2><div class="lib__list">' + listed.map(CQ.dataItemHTML).join('') + '</div>' + credits(r[2], listed) + '</section>' : '') + '</div>';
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
      '<div class="fill"><label class="field"><span>Fill in from a DOI, or search by words (optional)</span><span class="fill__row"><input class="input" name="lookup" placeholder="10.5281/zenodo.1234567" autocomplete="off">' +
        '<button class="btn btn--line" type="button" data-act="data-fill">Look up</button></span></label><div data-fill-found aria-live="polite"></div></div>' +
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
  /* Filling the form from the record DataCite holds for a DOI. Words instead of a DOI give a few to choose from. */
  var found = [];
  function fillData(form, d) {
    var f = form.elements;
    function plain(v) { return String(v || '').toLowerCase().replace(/[^a-z0-9.]/g, ''); }
    function pick(select, value) { var hit = Array.prototype.filter.call(select.options, function (o) { return plain(o.value) === plain(value); })[0]; if (hit) select.value = hit.value; return !!hit; }
    f.title.value = d.title || ''; f.about.value = d.about || ''; f.format.value = d.format || ''; f.size.value = d.size || ''; f.url.value = d.url || ''; if (d.year) f.year.value = d.year;
    if (d.licence && !pick(f.licence, /^cc0/i.test(d.licence) ? 'CC0' : d.licence)) pick(f.licence, 'Other');
    pick(f.kind, d.type === 'Software' ? 'Code' : 'Dataset');
    form.querySelector('[data-fill-found]').innerHTML = '<p class="muted">Filled in from DataCite' + (d.publisher ? ', which has it from ' + esc(d.publisher) : '') + '. Check it before you share it.</p>';
    f.title.focus();
  }
  CQ.actions['data-fill'] = function (el) {
    var form = el.form, box = form.querySelector('[data-fill-found]'), q = form.elements.lookup.value.trim();
    if (!q) { form.elements.lookup.focus(); return; }
    box.innerHTML = '<p class="muted">Looking it up.</p>';
    CQ.store.find('datacite', q).then(function (d) {
      found = (d && d.results) || [];
      if (!found.length) box.innerHTML = '<p class="muted">Nothing was found for that. Check the DOI, or fill in the form by hand.</p>';
      else if (found.length === 1) fillData(form, found[0]);
      else box.innerHTML = '<ul class="fill__list">' + found.map(function (x, i) { return '<li><button class="textbtn" type="button" data-act="data-fill-pick" data-i="' + i + '">' + esc(x.title) + '</button><span>' + esc([x.publisher, x.year].filter(Boolean).join(', ')) + '</span></li>'; }).join('') + '</ul>';
    }).catch(function (e) { box.innerHTML = '<p class="muted">' + esc(e.message) + '</p>'; });
  };
  CQ.actions['data-fill-pick'] = function (el) { var d = found[Number(el.dataset.i)]; if (d) fillData(el.form || el.closest('form'), d); };
  CQ.forms['data-add'] = function (form) {
    var f = form.elements, url = f.url.value.trim();
    /* Enter in the box for a DOI looks it up and does not share the form as it stands. */
    if (document.activeElement === f.lookup && f.lookup.value.trim()) { CQ.actions['data-fill'](form.querySelector('[data-act="data-fill"]')); return; }
    if (url && /^10\.\d{4,}\//.test(url)) url = 'https://doi.org/' + url;
    else if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    CQ.store.addDataset({ title: f.title.value, about: f.about.value, kind: f.kind.value, licence: f.licence.value, format: f.format.value, size: f.size.value, url: url, year: f.year.value })
      .then(function () { CQ.closeModal(); DQ = ''; CQ.go('#/resources/datasets'); CQ.toast('Dataset shared'); })
      .catch(function (e) { CQ.toast(e.message); f.title.focus(); });
  };

  /* Events -------------------------------------------------------------------------------- */
  /* Lectures, seminars, talks and courses: those that The Grove lists from their organisers' pages (js/events.js)
     and those that members post. Conferences, workshops and symposia are under Conferences. Upcoming shows them all,
     soonest first, and Online those that can be followed online. The bar files them by discipline, and within a
     discipline by area, as Conferences does. */
  var ATTEND = { 'in person': 'In person', online: 'Online', both: 'In person and online' };
  function eventItem(x, base, disc, sub) {
    var o = x.owner;
    var title = x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' : esc(x.title);
    /* What is due, and by when. Once the day has passed it stays, in grey, as closed. */
    var due = x.due ? '<p class="item__due' + (x.due.closed ? ' is-closed' : '') + '"><b>' + esc(x.due.what) + '</b> ' + (x.due.closed ? 'closed on ' : 'by ') + esc(CQ.dateRange(x.due.by)) + '</p>' : '';
    return '<article class="item" data-event="' + esc(x.id) + '"><div class="item__meta"><b>' + esc(CQ.dateRange(x.start, x.end)) + '</b>' + (x.time ? '<span>' + esc(x.time) + '</span>' : '') + '<span>' + esc(x.place) + '</span></div>' +
      '<div class="item__main"><h2>' + title + '</h2><p class="item__by">' + esc(x.host) + '</p>' + (x.about ? '<p class="item__sub">' + esc(x.about) + '</p>' : '') + due +
      '<p class="item__foot"><span>' + esc(x.kind) + '</span>' + (ATTEND[x.attend] ? '<span>' + ATTEND[x.attend] + '</span>' : '') +
        /* Where it is filed, as a way to the others filed there: the area if it has one, or else the discipline. */
        (x.areaSlug ? (x.discSlug === disc && x.areaSlug === sub ? '' : '<a href="' + base + '/in/' + encodeURIComponent(x.discSlug) + '/' + encodeURIComponent(x.areaSlug) + '" data-area>' + esc(x.area) + '</a>') :
          x.discSlug && x.discSlug !== disc ? '<a href="' + base + '/in/' + encodeURIComponent(x.discSlug) + '" data-area>' + esc(x.disc) + '</a>' : '') +
        (x.take ? '<span>' + esc(x.take) + '</span>' : '') +
        /* One with a member's name on it was posted by them; the others were entered by The Grove, on the day it says. */
        (o ? '<span>Posted by <a class="inst" href="#/u/' + esc(o.id) + '">' + esc(o.name) + '</a>' + (x.ownerSample ? ' (sample)' : '') + '</span>' :
          '<span>Listed by The Grove' + (x.checked ? ', checked ' + esc(CQ.dateRange(x.checked)) : '') + '</span>') +
        (x.url ? '<a class="arrow" href="' + esc(x.url) + '" target="_blank" rel="noopener">Event page</a>' : '') +
        (x.mine ? '<button class="textbtn textbtn--quiet" type="button" data-act="event-remove" data-id="' + esc(x.id) + '">Remove</button>' : '') +
      '</p></div></article>';
  }
  CQ.views.events = {
    nav: 'resources',
    mount: showCurrent,
    render: function (p) {
      var online = p.when === 'online', disc = CQ.slug(p.area), sub = CQ.slug(p.sub), base = '#/resources/events' + (online ? '/online' : '');
      return Promise.all([CQ.store.events({ online: online }), CQ.store.eventAreas({ online: online }), CQ.store.events({}), CQ.store.datasets({}), CQ.store.datasets({ listed: true })]).then(function (r) {
        var all = r[0], discs = r[1];
        function named(of, slug) { return of.filter(function (x) { return x.slug === slug; })[0]; }
        /* What was chosen under Upcoming stays chosen under Online, even where nothing there can be followed online. */
        var chosen = disc ? (named(discs, disc) || { name: p.area, slug: disc, count: 0, areas: [] }) : null;
        if (chosen && !named(discs, disc)) discs = discs.concat([chosen]);
        var within = chosen ? chosen.areas : [], inner = sub ? (named(within, sub) || { name: p.sub, slug: sub, count: 0 }) : null;
        if (inner && !named(within, sub)) within = within.concat([inner]);
        var list = !disc ? all : all.filter(function (x) { return x.discSlug === disc && (!sub || x.areaSlug === sub); });
        var where = inner ? inner.name : chosen ? chosen.name : '', back = inner ? base + '/in/' + encodeURIComponent(disc) : base;
        function link(k, label) { return '<a href="#/resources/events' + (k === 'online' ? '/online' : '') + (disc ? '/in/' + encodeURIComponent(disc) + (sub ? '/' + encodeURIComponent(sub) : '') : '') + '" aria-current="' + ((k === 'online') === online) + '">' + label + '</a>'; }
        var tabs = link('upcoming', 'Upcoming') + link('online', 'Online');
        var bar = (discs.length > 1 ? areaBar(base, discs, disc, all.length) : '') +
          (chosen && within.length > 1 ? areaBar(base + '/in/' + encodeURIComponent(disc), within, sub, chosen.count, { label: chosen.name, all: 'All', path: '/', sub: true }) : '');
        var body = list.length ? part('events/' + online + '/' + disc + '/' + sub, list.map(function (x) { return eventItem(x, base, disc, sub); })) :
          where ? '<div class="empty lib__empty"><b>No ' + (online ? 'online ' : '') + 'events in ' + esc(where) + ' at the moment</b><p>The other areas may have something.</p><a class="btn btn--line" href="' + back + '">' + (inner ? 'Show all of ' + esc(chosen.name) : 'Show all areas') + '</a></div>' :
          '<div class="empty lib__empty"><b>No ' + (online ? 'online' : 'upcoming') + ' events listed at the moment</b><p>Post one so that others can find it.</p>' +
            '<button class="btn" type="button" data-act="event-add">Post an event</button></div>';
        return resourcesHead('events', { datasets: r[3].length + r[4].length, events: r[2].length }, '<button class="btn" type="button" data-act="event-add">Post an event</button>') +
          '<div class="lib"><div class="lib__top' + (bar ? ' lib__top--bar' : ' lib__top--bare') + '"><nav class="sidenav" aria-label="Which events">' + tabs + '</nav><div>' + bar + '</div></div>' +
          '<nav class="tabs only-narrow" aria-label="Which events">' + tabs + '</nav>' +
          '<div class="lib__list">' + body + '</div>' +
          '<p class="sources">Members post their own events. The Grove lists the others from their organisers’ pages, and checked each on the day it gives. Times are those of the venue: book, register or find the stream on the event’s page. Conferences, workshops and symposia are under <a href="#/conferences">Conferences</a>.</p></div>';
      });
    }
  };
  /* Posting an event. A conference or a workshop has its own form, under Conferences, where members can say they are going. */
  CQ.actions['event-add'] = function () {
    Promise.all([CQ.store.eventFields()]).then(function (r) {
      function opt(v, label, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(label) + '</option>'; }
      var box = CQ.modal('Post an event', '<p class="muted" style="margin-bottom:16px">A lecture, seminar, talk or course that others can attend. A conference or a workshop goes under Conferences: ' +
          '<button class="linkbtn" type="button" data-act="opp-add" data-kind="conferences">post a conference instead</button>.</p>' +
        '<form data-form="event-add" novalidate>' +
        '<label class="field"><span>Title</span><input class="input" name="title" required autocomplete="off"></label>' +
        '<div class="formrow"><label class="field"><span>Held by</span><input class="input" name="host" placeholder="Department of Statistics, LSE"></label>' +
        '<label class="field"><span>Kind</span><select class="select" name="kind">' + CQ.store.EVENT_KINDS.map(function (k, i) { return opt(k, k, !i); }).join('') + '</select></label></div>' +
        '<div class="formrow"><label class="field"><span>Day</span><input class="input" type="date" name="start" required></label>' +
        '<label class="field"><span>Last day, if it runs longer (optional)</span><input class="input" type="date" name="end"></label></div>' +
        '<div class="formrow"><label class="field"><span>Time</span><input class="input" name="time" placeholder="18:30 - 20:00, London time"></label>' +
        '<label class="field"><span>How to attend</span><select class="select" name="attend">' + opt('in person', 'In person', true) + opt('online', 'Online') + opt('both', 'In person and online') + '</select></label></div>' +
        '<div class="formrow"><label class="field"><span>Place</span><input class="input" name="place" placeholder="Room, building, city"></label>' +
        '<label class="field"><span>Area</span><input class="input" name="field" placeholder="Statistics, or Biology: Neuroscience" list="event-fields" autocomplete="off"></label></div>' +
        '<label class="field"><span>What it is about (optional)</span><textarea class="textarea" name="about" rows="3" placeholder="Who is speaking, and on what"></textarea></label>' +
        '<label class="field"><span>Link (optional)</span><input class="input" name="url" placeholder="https://"></label>' +
        '<datalist id="event-fields">' + r[0].map(function (f) { return '<option value="' + esc(f) + '">'; }).join('') + '</datalist>' +
        '<button class="btn" type="submit">Post the event</button></form>');
      var first = box.querySelector('input[name=title]'); if (first) first.focus();
    });
  };
  CQ.forms['event-add'] = function (form) {
    var f = form.elements, url = f.url.value.trim();
    if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    CQ.store.addEvent({ title: f.title.value, host: f.host.value, kind: f.kind.value, start: f.start.value, end: f.end.value, time: f.time.value,
      attend: f.attend.value, place: f.place.value, field: f.field.value, about: f.about.value, url: url })
      .then(function () { CQ.closeModal(); CQ.go('#/resources/events'); CQ.toast('Event posted'); })
      .catch(function (e) { CQ.toast(e.message); f.title.focus(); });
  };
  CQ.actions['event-remove'] = function (el) {
    if (!window.confirm('Remove this event?')) return;
    CQ.store.removeEvent(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Event removed'); });
  };
})();
