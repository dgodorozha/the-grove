/* Analytics: the research universe, with the work listed on The Grove among papers from every field (js/universe.js,
   or the knowledge graph in js/knowledge.js when the map cannot be loaded), figures for a member's own work, and
   figures for The Grove as a whole. Every number is counted from what is on The Grove by CQ.store.analytics; the
   charts are drawn here in plain HTML. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = CQ.esc;

  /* Pieces ------------------------------------------------------------------------------- */
  function fig(title, note, body) {
    return '<section class="item fig"><div class="item__meta"><b>' + title + '</b>' + (note ? '<span>' + note + '</span>' : '') + '</div><div class="item__main">' + body + '</div></section>';
  }
  function tiles(list) {
    return '<ul class="stats stats--plain">' + list.map(function (t) { return '<li><b>' + CQ.num(t[0]) + '</b><span>' + t[1] + '</span></li>'; }).join('') + '</ul>';
  }
  function nothing(text) { return '<p class="muted">' + text + '</p>'; }
  /* The same figures as a table, for anyone who would rather read them than a chart. */
  function tableView(head, rows) {
    return '<details class="tableview"><summary>Show as a table</summary><table><thead><tr>' + head.map(function (h, i) { return '<th' + (i ? ' class="num"' : '') + ' scope="col">' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return i ? '<td class="num">' + esc(c) + '</td>' : '<th scope="row">' + esc(c) + '</th>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></details>';
  }
  /* A clean axis: steps of 1, 2 or 5 times a power of ten, about four of them. */
  function axis(max) {
    if (max <= 0) return { top: 1, step: 1 };
    var raw = max / 4, pow = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / pow;
    var step = Math.max(1, (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow);
    return { top: Math.ceil(max / step) * step, step: step };
  }
  function tickLabel(v, top) { return top >= 10000 ? (v / 1000) + 'K' : CQ.num(v); }

  /* Columns, one per year. One series, so one colour and no legend: the title says what is counted. */
  function columns(name, rows, one, many, header) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; })), ax = axis(max), ticks = [], v;
    for (v = 0; v <= ax.top + 1e-9; v += ax.step) ticks.push(v);
    var every = rows.length > 10 ? 2 : 1;
    return '<figure class="chart" role="group" aria-label="' + esc(name) + '" style="max-width:' + Math.max(260, 44 + rows.length * 72) + 'px">' +
      '<div class="chart__plot"><div class="chart__grid" aria-hidden="true">' + ticks.map(function (t) { return '<span style="bottom:' + (t / ax.top * 100) + '%"><i>' + tickLabel(t, ax.top) + '</i></span>'; }).join('') + '</div>' +
      '<div class="chart__cols">' + rows.map(function (r) {
        var said = CQ.plural(r.value, one, many);
        return '<button class="col" type="button" data-tip="' + esc(r.label) + '" data-val="' + esc(said) + '" aria-label="' + esc(r.label + ': ' + said) + '"><i style="height:' + (r.value / ax.top * 100) + '%"></i></button>';
      }).join('') + '</div></div>' +
      '<div class="chart__x" aria-hidden="true">' + rows.map(function (r, i) { return '<span>' + ((rows.length - 1 - i) % every === 0 ? esc(r.label) : '') + '</span>'; }).join('') + '</div>' +
      tableView(['Year', header], rows.map(function (r) { return [r.label, CQ.num(r.value)]; })) + '</figure>';
  }
  /* Ranked bars: a name, a bar and a figure per row, largest first, all in one colour. */
  function ranked(rows) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; })) || 1;
    return '<ol class="rank">' + rows.map(function (r) {
      var name = r.href ? '<a href="' + esc(r.href) + '"' + (/^https?:/.test(r.href) ? ' target="_blank" rel="noopener"' : '') + '>' + esc(r.label) + '</a>' : esc(r.label);
      return '<li><div class="rank__name">' + (r.swatch || '') + '<span>' + name + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</span></div>' +
        '<div class="rank__bar" aria-hidden="true"><i style="width:' + (r.value / max * 100) + '%"></i></div><b class="rank__n">' + CQ.num(r.value) + '</b></li>';
    }).join('') + '</ol>';
  }
  function swatch(i) { var b = CQ.brandOf(i); return '<i class="swatch" style="background:' + (b ? b.bg : '#D6D6D6') + '" aria-hidden="true"></i>'; }
  function earlier(span, what) { return span.earlier ? '<p class="faint" style="margin-top:10px">' + CQ.plural(span.earlier, what + ' from earlier years is', what + 's from earlier years are') + ' not shown.</p>' : ''; }

  /* Your work ------------------------------------------------------------------------------ */
  function mine(a) {
    var out = '';
    out += fig('Record', 'From your profile', tiles([[a.record.papers, 'papers'], [a.record.citations, 'citations'], [a.record.h, 'h-index'], [a.record.datasets, a.record.datasets === 1 ? 'dataset shared' : 'datasets shared']]));
    out += fig('Reach', 'People and responses on The Grove', tiles([[a.reach.followers, 'followers'], [a.reach.following, 'following'], [a.reach.posts, a.reach.posts === 1 ? 'post' : 'posts'], [a.reach.likes, a.reach.likes === 1 ? 'like' : 'likes'],
      [a.reach.comments, a.reach.comments === 1 ? 'comment' : 'comments'], [a.reach.dataUsers, a.reach.dataUsers === 1 ? 'person using your data' : 'people using your data']]));
    out += fig('Papers by year', 'The papers on your profile', a.papersByYear.rows.length ? columns('Papers by year', a.papersByYear.rows, 'paper', 'papers', 'Papers') + earlier(a.papersByYear, 'paper') :
      nothing('No papers on your profile yet. <a class="linkbtn" href="#/settings">Import them in Settings</a>.'));
    if (a.citationsByYear.rows.length) out += fig('Citations by year of publication', 'Citations of the papers on your profile, grouped by the year each paper appeared',
      columns('Citations by year of publication', a.citationsByYear.rows, 'citation', 'citations', 'Citations'));
    if (a.topPapers.length) out += fig('Most cited', 'Your papers with the most citations', ranked(a.topPapers.map(function (x) { return { label: x.label, sub: x.sub, value: x.value, href: x.url }; })));
    out += fig('Posts with the most responses', 'Likes and comments together', a.posts.length ? ranked(a.posts.map(function (x) {
      return { label: x.label, sub: CQ.plural(x.likes, 'like', 'likes') + ', ' + CQ.plural(x.comments, 'comment', 'comments'), value: x.value }; })) : nothing('You have not posted yet. Share what you are working on from the feed.'));
    out += fig('Who follows you', 'Your followers, by institution', a.followersByInstitution.length ? ranked(a.followersByInstitution) : nothing('Nobody follows you yet.'));
    if (a.followerAreas.length) out += fig('What your followers work on', 'The research areas they list most often', ranked(a.followerAreas));
    return out;
  }

  /* The Grove as a whole -------------------------------------------------------------------- */
  function network(a) {
    var t = a.totals, out = '';
    out += fig('The Grove today', 'Counted from the ' + CQ.plural(t.members, 'profile', 'profiles') + ' on The Grove' + (t.samples ? ', ' + (t.samples === t.members ? 'all of them samples for now' : CQ.num(t.samples) + ' of them samples') : ''),
      tiles([[t.members, 'members'], [t.institutions, 'universities'], [t.labs, 'groups and labs'], [t.communities, 'communities'], [t.papers, 'papers'], [t.datasets, 'datasets'], [t.posts, 'posts']]));
    if (a.papersByYear.rows.length) out += fig('Papers by year', 'Papers on members’ profiles, by year of publication', columns('Papers by year', a.papersByYear.rows, 'paper', 'papers', 'Papers') + earlier(a.papersByYear, 'paper'));
    if (a.institutions.length) out += fig('Papers by university', 'Papers on the profiles of each university’s members',
      ranked(a.institutions.map(function (i) { return { label: i.label, href: '#/i/' + i.id, value: i.value, swatch: swatch(i), sub: CQ.plural(i.members, 'member', 'members') }; })) +
      tableView(['University', 'Members', 'Papers', 'Citations of those papers'], a.institutions.map(function (i) { return [i.label, CQ.num(i.members), CQ.num(i.value), CQ.num(i.citations)]; })));
    if (a.areas.length) out += fig('Research areas', 'The areas listed on the most profiles', ranked(a.areas));
    if (a.communities.length) out += fig('Most active communities', 'Messages posted in each community', ranked(a.communities.map(function (c) { return { label: c.label, href: '#/c/' + c.id, value: c.value, sub: CQ.plural(c.members, 'member', 'members') }; })));
    return out;
  }

  /* The sections: the research universe first, and what Analytics opens on. */
  CQ.views.analytics = {
    nav: 'analytics',
    render: function (p) {
      var me = CQ.me, scope = p.scope === 'network' ? 'network' : p.scope === 'work' ? (me ? 'me' : 'network') : 'graph';
      var nav = '<a href="#/analytics" aria-current="' + (scope === 'graph') + '">Research universe</a>' +
        (me ? '<a href="#/analytics/work" aria-current="' + (scope === 'me') + '">Your work</a>' : '<button type="button" data-act="sign-in">Your work</button>') +
        '<a href="#/analytics/network" aria-current="' + (scope === 'network') + '">The network</a>';
      function page(sub, body) {
        return CQ.pageHead('Analytics', sub) +
          '<div class="lib"><div class="lib__top lib__top--bare"><nav class="sidenav" aria-label="Sections of Analytics">' + nav + '</nav><div></div></div>' +
          '<nav class="tabs only-narrow" aria-label="Sections of Analytics">' + nav + '</nav>' + body + '</div>';
      }
      if (scope === 'graph') {
        return CQ.store.knowledge().then(function (data) {
          var g = CQ.kg.build(data);   /* The Grove's own graph: placed on the map, or drawn by itself if the map cannot be loaded */
          return page('Where the work listed on The Grove sits in research as a whole', '<div class="lib__list">' + CQ.uv.html(g) + '</div>');
        });
      }
      return CQ.store.analytics(scope).then(function (a) {
        return page(scope === 'me' ? 'Your work and its reach' + (a.sample ? ', shown here for a sample profile' : '') : 'The Grove as a whole',
          '<div class="lib__list">' + (scope === 'me' ? mine(a) : network(a)) + '</div>');
      });
    },
    mount: function (root) { if (root.querySelector('[data-uv]')) CQ.uv.mount(root); else if (root.querySelector('[data-kg]')) CQ.kg.mount(root); }
  };

  /* One tooltip for the columns: the value first, then the year. Shown on hover and on keyboard focus. */
  var tip = null;
  function show(el) {
    if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('aria-hidden', 'true'); document.body.appendChild(tip); }
    var b = document.createElement('b'), s = document.createElement('span'), bar = el.querySelector('i').getBoundingClientRect(), box = el.getBoundingClientRect();
    b.textContent = el.dataset.val; s.textContent = el.dataset.tip;
    tip.textContent = ''; tip.appendChild(b); tip.appendChild(s);
    tip.style.left = (box.left + box.width / 2) + 'px';
    tip.style.top = Math.max(bar.height ? bar.top : box.bottom - 4, 48) + 'px';
    tip.hidden = false;
  }
  function hide() { if (tip) tip.hidden = true; }
  function target(e) { return e.target && e.target.closest ? e.target.closest('.col[data-tip]') : null; }
  document.addEventListener('pointerover', function (e) { var el = target(e); if (el) show(el); });
  document.addEventListener('pointerout', function (e) { if (target(e)) hide(); });
  document.addEventListener('focusin', function (e) { var el = target(e); if (el) show(el); });
  document.addEventListener('focusout', function (e) { if (target(e)) hide(); });
  window.addEventListener('hashchange', hide);
  window.addEventListener('scroll', hide, { passive: true });
})();
