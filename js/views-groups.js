/* Groups and labs: the section under the universities, and a page for each one. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = CQ.esc;

  /* "Sample lab at ETH Zurich", "Group at LSE", "Lab" */
  function kindAt(g) {
    return (g.sample ? 'Sample ' + g.kind.toLowerCase() : g.kind) + (g.institution_short ? ' at ' + g.institution_short : '');
  }
  CQ.labTileHTML = function (g) {
    return '<li><a class="brandtile"' + CQ.brandStyle(g) + ' href="#/g/' + esc(g.id) + '"><span class="brandtile__top"><span>' + esc(kindAt(g)) + '</span><span>' + CQ.plural(g.memberCount, 'member', 'members') + '</span></span>' +
      '<span class="brandtile__name">' + esc(g.name) + '</span></a></li>';
  };
  CQ.labAddTileHTML = function (instId) {
    return '<li><button class="brandtile brandtile--add" type="button" data-act="lab-add"' + (instId ? ' data-inst="' + esc(instId) + '"' : '') + '><span class="brandtile__top"><span>Is yours missing?</span></span><span class="brandtile__name">Add a group or lab</span></button></li>';
  };

  /* The section on the Institutions page -------------------------------------------- */
  var LQ = '';
  function labTiles() {
    return CQ.store.labs({ q: LQ }).then(function (list) {
      if (!list.length && LQ) return '<div class="empty"><b>No group or lab matches that</b><p>If yours is missing, you can add it now.</p><button class="btn" type="button" data-act="lab-add">Add a group or lab</button></div>';
      return '<ul class="brandgrid">' + list.map(CQ.labTileHTML).join('') + CQ.labAddTileHTML() + '</ul>';
    });
  }
  CQ.labsSectionHTML = function () {
    return labTiles().then(function (html) {
      return '<section class="second" id="groups-and-labs" aria-labelledby="groups-and-labs-title">' +
        '<header class="page-head"><div><h2 id="groups-and-labs-title">Groups and Labs</h2><p>Research groups and labs, each in its own colours</p></div>' +
          '<div class="page-head__actions"><button class="btn" type="button" data-act="lab-add">Add a group or lab</button></div></header>' +
        '<div class="toolbar toolbar--bare"><div class="toolbar__search"><label class="sr" for="lq">Search groups and labs</label><input class="input input--line" id="lq" type="search" placeholder="Search by name, university or topic" value="' + esc(LQ) + '" data-input="lab-q"></div></div>' +
        '<div id="lab-list">' + html + '</div></section>';
    });
  };
  CQ.inputs['lab-q'] = CQ.debounce(function (el) { LQ = el.value; labTiles().then(function (html) { var b = document.getElementById('lab-list'); if (b) b.innerHTML = html; }); }, 160);

  /* Adding a page ---------------------------------------------------------------------- */
  var HOSTS = {};
  var DEFAULT_COLOUR = '#008A1E';
  CQ.actions['lab-add'] = function (el) {
    var preset = el.dataset.inst || (CQ.me && CQ.me.institution_id) || '';
    CQ.store.institutions({}).then(function (list) {
      HOSTS = {};
      list.forEach(function (i) { HOSTS[i.id] = i.brand || ''; });
      CQ.modal('Add a group or lab', '<p class="muted" style="margin-bottom:16px">Any research group or lab can have a page. You become its first member.</p>' +
        '<form data-form="lab-create" novalidate>' +
        '<label class="field"><span>Name</span><input class="input" name="name" required autocomplete="off" data-input="lab-name"></label>' +
        '<div class="formrow"><label class="field"><span>Kind</span><select class="select" name="kind" data-change="lab-kind"><option>Group</option><option>Lab</option></select></label>' +
        '<label class="field"><span>University</span><select class="select" name="institution" data-change="lab-host"><option value="">Not at a university listed here</option>' +
          list.map(function (i) { return '<option value="' + esc(i.id) + '"' + (i.id === preset ? ' selected' : '') + '>' + esc(i.name) + '</option>'; }).join('') + '</select></label></div>' +
        '<label class="field"><span>What it works on</span><input class="input" name="focus" autocomplete="off" placeholder="One line"></label>' +
        '<label class="field"><span>Website</span><input class="input" name="website" placeholder="https://"></label>' +
        '<label class="field"><span>Colour of the page</span><span class="colourpick"><input type="color" name="brand" value="' + esc(HOSTS[preset] || DEFAULT_COLOUR) + '" data-input="lab-colour" aria-label="Colour of the page"><small>Use its own colour if it has one. Otherwise it starts with the university’s.</small></span></label>' +
        '<div class="formactions"><button class="btn" type="submit">Add the page</button></div></form>');
    });
  };
  /* A name ending in Lab or Laboratory sets the kind, until the kind is chosen by hand. */
  CQ.inputs['lab-name'] = function (el) {
    var kind = el.form.elements.kind; if (kind.dataset.touched) return;
    kind.value = /\blab(oratory)?\b/i.test(el.value) ? 'Lab' : 'Group';
  };
  CQ.changes['lab-kind'] = function (el) { el.dataset.touched = '1'; };
  CQ.inputs['lab-colour'] = function (el) { el.dataset.touched = '1'; };
  /* The page starts in the university's colour, until a colour is chosen by hand. */
  CQ.changes['lab-host'] = function (el) {
    var colour = el.form.elements.brand; if (colour.dataset.touched) return;
    colour.value = HOSTS[el.value] || DEFAULT_COLOUR;
  };
  CQ.forms['lab-create'] = function (form) {
    var f = form.elements, site = f.website.value.trim();
    if (!f.name.value.trim()) { CQ.toast('Enter the name of the group or lab'); f.name.focus(); return; }
    if (site && !/^https?:\/\//i.test(site)) site = 'https://' + site;
    CQ.store.addLab({ name: f.name.value, kind: f.kind.value, institution_id: f.institution.value, focus: f.focus.value, website: site, brand: f.brand.value })
      .then(function (id) { CQ.closeModal(); CQ.go('#/g/' + id); CQ.toast('Page added'); })
      .catch(function (e) { CQ.toast(e.message); f.name.focus(); });
  };
  CQ.actions['lab-join'] = function (el) {
    var on = el.getAttribute('aria-pressed') === 'true', what = el.dataset.kind || 'group';
    (on ? CQ.store.leaveLab(el.dataset.id) : CQ.store.joinLab(el.dataset.id)).then(function () { CQ.refresh(); CQ.toast(on ? 'You left the ' + what : 'You joined the ' + what); });
  };
  CQ.actions['lab-remove'] = function (el) {
    if (!window.confirm('Remove this page? Its members stay on The Grove.')) return;
    CQ.store.removeLab(el.dataset.id).then(function () { CQ.go('#/institutions/groups'); CQ.toast('Page removed'); }).catch(function (e) { CQ.toast(e.message); });
  };

  /* The page of one group or lab ----------------------------------------------------- */
  CQ.views.lab = {
    flush: true,
    render: function (p) {
      var tab = p.tab || 'people';
      return CQ.store.lab(p.id).then(function (g) {
        if (!g) return '<div class="view">' + CQ.pageHead('Group or lab not found') + '<div class="empty"><b>There is no page at this address</b><a class="btn" href="#/institutions/groups">Browse groups and labs</a></div></div>';
        return (tab === 'posts' ? CQ.store.feed({ labId: g.id }) : tab === 'publications' ? CQ.store.allPublications({ labId: g.id }) : Promise.resolve(null)).then(function (list) {
          var kind = g.kind.toLowerCase();
          var host = g.institution ? '<a href="#/i/' + esc(g.institution.id) + '">' + esc(g.institution.name) + '</a>' : '';
          var site = g.website ? '<a href="' + esc(g.website) + '" target="_blank" rel="noopener">' + esc(g.website.replace(/^https?:\/\//, '').replace(/\/$/, '')) + '</a>' : '';
          function chip(n, label) { return '<li><b>' + CQ.num(n) + '</b><span>' + label + '</span></li>'; }
          function t(k, label, n) { return '<a href="#/g/' + esc(g.id) + (k === 'people' ? '' : '/' + k) + '" aria-current="' + (tab === k) + '">' + label + (n !== undefined ? '<span class="n">' + n + '</span>' : '') + '</a>'; }
          var body;
          if (tab === 'people') {
            body = g.members.length ? '<ul class="grid">' + g.members.map(CQ.personCardHTML).join('') + '</ul>' :
              '<div class="empty"><b>Nobody has joined yet</b><p>If you work in this ' + kind + ', join it and you will be the first.</p></div>';
          } else if (tab === 'posts') {
            body = '<div style="max-width:760px">' + CQ.postsHTML(list, 'No posts from this ' + kind + ' yet', 'Posts by its members will appear here.') + '</div>';
          } else if (tab === 'publications') {
            body = list.length ? '<div class="lib__list">' + list.map(CQ.pubItemHTML).join('') + '</div>' : '<div class="empty"><b>No publications listed yet</b><p>Papers on the profiles of its members will appear here.</p></div>';
          } else {
            body = '<dl class="about">' + (g.about ? '<dt>About</dt><dd>' + CQ.rich(g.about) + '</dd>' : '') +
              (g.focus ? '<dt>Works on</dt><dd>' + esc(g.focus) + '</dd>' : '') +
              '<dt>University</dt><dd>' + (host || 'Not at a university listed on The Grove') + '</dd>' +
              (g.lead ? '<dt>Led by</dt><dd><a href="#/u/' + esc(g.lead.id) + '">' + esc(g.lead.name) + '</a></dd>' : '') +
              (g.website ? '<dt>Website</dt><dd><a href="' + esc(g.website) + '" target="_blank" rel="noopener">' + esc(g.website) + '</a></dd>' : '') +
              '<dt>About this page</dt><dd>' + (g.sample ? 'This ' + kind + ' is a sample. It was invented, together with the researchers in it, to show how a page for a group or lab works.' :
                'This page was added by ' + (g.addedBy ? '<a href="#/u/' + esc(g.addedBy.id) + '">' + esc(g.addedBy.name) + '</a>' : 'a member of The Grove') + '. It is built from the people who join it. The name and the colour belong to the ' + kind + '.') + '</dd>' +
              (g.mine ? '<dt>Manage</dt><dd><button class="btn btn--small btn--quiet" type="button" data-act="lab-remove" data-id="' + esc(g.id) + '" style="margin-top:6px">Remove this page</button></dd>' : '') + '</dl>';
          }
          return '<section class="hero hero--brand"' + CQ.brandStyle(g) + '><div class="hero__top"><p class="hero__context">' + esc(g.kind) + (host ? ' at ' + host : '') + (g.sample ? '<span class="pill">Sample ' + kind + '</span>' : '') + '</p>' +
            '<div class="hero__actions"><button class="btn ' + (g.joined ? 'btn--ghost' : 'btn--white') + '" type="button" data-act="lab-join" data-id="' + esc(g.id) + '" data-kind="' + kind + '" aria-pressed="' + g.joined + '">' +
              (g.joined ? CQ.icon('check') + 'You are a member' : 'Join this ' + kind) + '</button></div></div>' +
            '<div class="hero__id"><h1 style="max-width:22ch">' + esc(g.name) + '</h1>' + (g.focus ? '<p class="hero__sub">' + esc(g.focus) + '</p>' : '') + (site ? '<div class="hero__links">' + site + '</div>' : '') + '</div></section>' +
            '<ul class="stats">' + chip(g.memberCount, 'members') + chip(g.postCount, 'posts') + chip(g.pubCount, 'publications') + '</ul>' +
            '<div class="under-hero"><nav class="tabs" aria-label="Sections of this page">' + t('people', 'People', g.memberCount) + t('posts', 'Posts', g.postCount) + t('publications', 'Publications', g.pubCount) + t('about', 'About') + '</nav>' + body + '</div>';
        });
      });
    }
  };
})();
