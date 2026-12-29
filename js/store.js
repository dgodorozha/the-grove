/* The data layer. Every page talks to CQ.store and nothing else, and every call returns a promise.
   Everything the pages show is held in one object, db. In local mode it is kept in the visitor's own
   browser. In hosted mode (mode: 'supabase' in js/config.js) it mirrors the database: js/store-supabase.js
   fills it when the site opens and sends each change on, and the code below is the same for both. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var KEY = 'colloquy.local.v2';
  var db = null;
  var listeners = [];

  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (raw) { var parsed = JSON.parse(raw); if (parsed && parsed.version === 2) return upgrade(parsed); }
    } catch (e) { /* storage unavailable or damaged: fall through to a fresh copy */ }
    return CQ.seed();
  }
  /* A copy saved by an earlier version gains what has been added since and keeps everything else. */
  function upgrade(d) {
    var fresh = CQ.seed();
    if (!d.labs || !d.labMembers) {
      d.labs = fresh.labs;
      d.labMembers = fresh.labMembers.filter(function (x) { return d.profiles[x[1]]; });
    }
    Object.keys(fresh.institutions).forEach(function (k) {
      if (!d.institutions[k]) d.institutions[k] = fresh.institutions[k];
      else if (!d.institutions[k].short) d.institutions[k].short = fresh.institutions[k].short;
    });
    Object.keys(fresh.profiles).forEach(function (k) {
      if (d.profiles[k]) return;
      d.profiles[k] = fresh.profiles[k];
      fresh.pubs.forEach(function (x) { if (x.profile_id === k) d.pubs.push(x); });
    });
    if (!d.datasets) { d.datasets = fresh.datasets.filter(function (x) { return d.profiles[x.owner_id]; }); d.datasetUsers = fresh.datasetUsers.filter(function (x) { return d.profiles[x[1]]; }); }
    if (!d.opps) { d.opps = fresh.opps.filter(function (x) { return x.owner_id && d.profiles[x.owner_id]; }); d.oppUsers = fresh.oppUsers.filter(function (x) { return d.profiles[x[1]]; }); }
    if (!d.events) d.events = fresh.events.filter(function (x) { return d.profiles[x.owner_id]; });
    /* Work experience on profiles (12 December 2026). */
    if (!d.experience) d.experience = fresh.experience.filter(function (x) { return d.profiles[x.profile_id]; });
    /* Views: questions from members and the views researchers give on them (29 December 2026). */
    if (!d.questions) {
      d.questions = fresh.questions.filter(function (q) { return d.profiles[q.author_id]; });
      d.answers = fresh.answers.filter(function (x) { return d.profiles[x.author_id] && d.questions.some(function (q) { return q.id === x.question_id; }); });
    }
    /* A member's own settings, which now also hold what they agreed to when they joined (11 December 2026). */
    /* Each member's own, so that in the preview two people on one browser do not share them. */
    if (!d.memberSettings) { d.memberSettings = {}; if (d.nearbyNotify && d.meId) d.memberSettings[d.meId] = settingsOf({ nearby_notify: true }); }
    delete d.nearbyNotify; delete d.settings;
    /* Communities of an institution or a department, and requests to join a private one (11 December 2026). */
    if (!d.requests) {
      d.requests = fresh.requests.filter(function (r) { return d.profiles[r.profile_id]; });
      Object.keys(fresh.communities).forEach(function (k) {
        if (d.communities[k]) return;
        var chans = fresh.communities[k].channels.map(function (ch) { return ch.id; });
        d.communities[k] = fresh.communities[k];
        fresh.memberships.forEach(function (x) { if (x[0] === k && d.profiles[x[1]]) d.memberships.push(x); });
        fresh.cmessages.forEach(function (x) { if (chans.indexOf(x.channel_id) !== -1 && d.profiles[x.author_id]) d.cmessages.push(x); });
      });
    }
    /* What The Grove lists itself is taken from the seed each time, so a corrected date reaches saved copies. */
    var listed = {};
    fresh.opps.forEach(function (x) { if (!x.owner_id) listed[x.id] = x; });
    d.opps = d.opps.filter(function (x) { return x.owner_id || !listed[x.id]; }).concat(Object.keys(listed).map(function (k) { return listed[k]; }));
    /* The same for the conferences that The Grove lists: a new one, or a corrected deadline, reaches saved copies.
       One that a visitor added stays, and so does who said they are going. */
    var ours = {};
    fresh.conferences.forEach(function (c) { ours[c.id] = c; });
    d.conferences = fresh.conferences.concat((d.conferences || []).filter(function (c) { return c.added_by && !ours[c.id]; }));
    /* What outside sources fill is taken from the seed each time too. On the hosted site it comes from the sources
       themselves; the preview shows a few entries as they were when it was put together. */
    d.sources = fresh.sources; d.preprints = fresh.preprints; d.news = fresh.news; d.lookups = fresh.lookups;
    d.datasets = (d.datasets || []).filter(function (x) { return x.owner_id; }).concat(fresh.datasets.filter(function (x) { return !x.owner_id; }));
    return d;
  }
  /* A role of work experience as it is kept, or what is wrong with it. d: role, organisation, place, start and end as
     'YYYY-MM', current (true for a role the member holds now, which has no end) and about. Months are kept as their
     first day, as the database keeps them. A role at one of the universities on The Grove is linked to its page. */
  function experienceRow(d) {
    function line(v, n) { return String(v || '').trim().replace(/\s+/g, ' ').slice(0, n); }
    var year = new Date().getFullYear(), role = line(d.role, 160), organisation = line(d.organisation, 200);
    function month(v) {
      var x = /^(\d{4})-(\d{2})$/.exec(String(v || '')); if (!x) return '';
      var y = Number(x[1]), m = Number(x[2]);
      return y >= 1940 && y <= year + 6 && m >= 1 && m <= 12 ? x[1] + '-' + x[2] + '-01' : '';
    }
    var start = month(d.start), end = d.current ? '' : month(d.end);
    if (!role) return 'Say what the role was.';
    if (!organisation) return 'Say where you worked.';
    if (!start) return 'Give the month and year the role began.';
    if (start > (year + 1) + '-12-01') return 'A role can be listed up to a year before it begins.';
    if (!d.current && !end) return 'Give the month and year the role ended, or tick that you hold it now.';
    if (end && end < start) return 'The role ends before it begins.';
    var i = Object.keys(db.institutions).filter(function (k) { var x = db.institutions[k]; return norm(x.name) === norm(organisation) || (x.short && norm(x.short) === norm(organisation)); })[0];
    return { role: role, organisation: organisation, institution_id: i || '', place: line(d.place, 120), start: start, end: end, about: String(d.about || '').trim().slice(0, 2000) };
  }

  /* Hosted mode: a change is sent to the database when it is saved, and whatever is answered next waits
     until the database has taken it. If it is refused, the answer is the reason. */
  var backend = null, writing = null;
  function save() {
    if (backend) {
      var p = backend.push(db);
      writing = p;
      p.then(function () { if (writing === p) writing = null; }, function () { if (writing === p) writing = null; });
      return;
    }
    try { window.localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* private window: keep going in memory */ }
  }
  function emit(type, detail) { listeners.forEach(function (fn) { try { fn(type, detail); } catch (e) { /* a listener must not break a write */ } }); }
  function ok(v) { return writing ? writing.then(function () { return v; }) : Promise.resolve(v); }
  /* Whether orcid.org vouched for this iD when the member signed in. The database decides this for itself
     as well (see check_orcid in supabase/schema.sql); this keeps the page in step until it is next loaded. */
  function vouched(orcid) { var w = backend && backend.who(); return !!(orcid && w && w.orcid && w.orcid === String(orcid).toUpperCase()); }
  function localOnly() { return Promise.reject(new Error('That belongs to the preview and is not part of the hosted site.')); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function me() { return db.meId ? db.profiles[db.meId] || null : null; }
  function needMe() { var m = me(); if (!m) throw new Error('Sign in first.'); return m; }
  function inst(id) { return id ? db.institutions[id] || null : null; }
  function has(pairs, a, b) { return pairs.some(function (p) { return p[0] === a && p[1] === b; }); }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function matches(text, q) { return norm(text).indexOf(norm(q)) !== -1; }

  function lite(p) {
    if (!p) return { id: '', name: 'Former member', title: '', institution_id: '', institution_name: '' };
    var i = inst(p.institution_id);
    return { id: p.id, name: p.name, title: p.title || '', institution_id: p.institution_id || '', institution_name: i ? i.name : '', fields: p.fields || [] };
  }
  /* A cover photo is a long string, so it travels only with the one profile that is being shown. */
  function full(p, withCover) {
    var m = me(), i = inst(p.institution_id), bare = p;
    if (p.cover && !withCover) { bare = {}; Object.keys(p).forEach(function (k) { if (k !== 'cover') bare[k] = p[k]; }); }
    var v = clone(bare);
    v.hasCover = !!p.cover;
    v.institution = i ? clone(i) : null;
    v.institution_name = i ? i.name : '';
    v.followers = db.follows.filter(function (f) { return f[1] === p.id; }).length;
    v.following = db.follows.filter(function (f) { return f[0] === p.id; }).length;
    v.isMe = !!m && m.id === p.id;
    v.isFollowing = !!m && has(db.follows, m.id, p.id);
    v.followsMe = !!m && has(db.follows, p.id, m.id);
    v.pubCount = db.pubs.filter(function (x) { return x.profile_id === p.id; }).length;
    v.postCount = db.posts.filter(function (x) { return x.author_id === p.id; }).length;
    v.labs = db.labMembers.filter(function (x) { return x[1] === p.id && db.labs[x[0]]; }).map(function (x) { var g = db.labs[x[0]]; return { id: g.id, name: g.name, kind: g.kind }; });
    return v;
  }
  /* Opportunities as the pages show them. One with no owner was listed by The Grove itself.
     when: 'closed' for what is over, 'any' for everything, otherwise what is open or still to come. */
  /* The outside source an entry came from, if it came from one. */
  function fromOf(x) {
    var s = x.source && (db.sources || []).filter(function (y) { return y.id === x.source; })[0];
    return s ? { id: s.id, name: s.name, url: s.url } : null;
  }
  /* The region an opportunity is in, from its place: the country at the end of it, with the other names of the United
     Kingdom and the United States taken as those, or a continent where that is all the place says. One with no place,
     or one that is online, is open anywhere. */
  var ANYWHERE = 'Online or anywhere';
  var US_STATES = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' ');
  var REGION_NAMES = { uk: 'United Kingdom', 'u.k.': 'United Kingdom', britain: 'United Kingdom', 'great britain': 'United Kingdom', england: 'United Kingdom', scotland: 'United Kingdom', wales: 'United Kingdom',
    'northern ireland': 'United Kingdom', us: 'United States', 'u.s.': 'United States', usa: 'United States', 'u.s.a.': 'United States', 'united states of america': 'United States', eu: 'European Union' };
  function regionOf(place) {
    var t = String(place || '').replace(/\s+/g, ' ').trim();
    if (!t) return ANYWHERE;
    var last = t.split(',').pop().trim().replace(/\.$/, '');
    if (US_STATES.indexOf(last) !== -1) return 'United States';
    if (REGION_NAMES[last.toLowerCase()]) return REGION_NAMES[last.toLowerCase()];
    /* 'Online', 'Worldwide', 'Open to biographers anywhere', 'Open to any university' */
    if (/\b(anywhere|worldwide|online|remote|virtual)\b/i.test(last) || /^(international|global)$/i.test(last) || /^open to\b/i.test(last)) return ANYWHERE;
    return last;
  }
  /* The European Funding and Tenders portal says which programme a call belongs to, in its identifier, and not what it
     is about. The programme gives the subject, in the same terms as the calls from elsewhere. Its calls come with
     'European Union' or 'EU cascade funding' as their area, which is where they are, not what they are about. */
  var EU_TOPICS = { ERASMUS: 'Education', DIGITAL: 'Science and technology', CREA: 'Arts and humanities', EURATOM: 'Engineering and physical sciences', CERV: 'Social sciences',
    EU4H: 'Medicine and health', LIFE: 'Environmental science', ERC: 'All fields', MSCA: 'All fields', EDF: 'Engineering and physical sciences', I3: 'Innovation and business',
    SMP: 'Innovation and business', CEF: 'Engineering and physical sciences', JUST: 'Social sciences', AMIF: 'Social sciences', BMVI: 'Social sciences', ESF: 'Social sciences',
    SOCPL: 'Social sciences', EMFAF: 'Environmental science', RFCS: 'Engineering and physical sciences', NDICI: 'International development' };
  var HORIZON_TOPICS = { CL1: 'Medicine and health', HLTH: 'Medicine and health', CL2: 'Social sciences', CL3: 'Science and technology', CL4: 'Engineering and physical sciences',
    CL5: 'Environmental science', CL6: 'Environmental science', NATURE: 'Environmental science', EIT: 'Innovation and business', EIC: 'Innovation and business',
    EIE: 'Innovation and business', ERC: 'All fields', MSCA: 'All fields', WIDERA: 'Higher education', INFRA: 'Science and technology', RAISE: 'Science and technology',
    JU: 'Science and technology', BRIDGING: 'Science and technology' };
  function euTopic(detail) {
    var code = String(detail || '').trim().split(/[,\s]/)[0], parts = code.split('-');
    if (/^EuropeAid\//i.test(code)) return 'International development';
    if (parts[0] === 'HORIZON') return parts[1] === 'MISS' ? (/CANCER/.test(code) ? 'Medicine and health' : 'Environmental science') : HORIZON_TOPICS[parts[1]] || 'Science and technology';
    return EU_TOPICS[parts[0]] || 'Other programmes';
  }
  function oppList(opts) {
    var m = me(), today = new Date().toISOString().slice(0, 10);
    var list = db.opps.filter(function (x) { return (!x.owner_id || db.profiles[x.owner_id]) && (!opts.kind || x.kind === opts.kind); }).map(function (x) {
      var v = clone(x), o = x.owner_id ? db.profiles[x.owner_id] : null, last = x.end || x.start || x.closes;
      v.owner = o ? lite(o) : null; v.ownerSample = !!(o && o.sample); v.from = fromOf(x);
      /* 'Social sciences: Law' is the area Law within Social sciences; an area with no colon stands on its own. */
      var said = String(x.area || '').trim(), eu = /^(European Union|EU cascade funding)$/.test(said);
      var ga = eu ? null : /^([^:]{2,40}):\s+(.+)$/.exec(said);
      v.area = eu ? euTopic(x.detail) : ga ? ga[1] : (x.area || ''); v.areaSlug = CQ.slug(v.area); v.sub = ga ? ga[2] : ''; v.subSlug = CQ.slug(v.sub);
      v.cascade = said === 'EU cascade funding';
      v.region = regionOf(x.place); v.regionSlug = CQ.slug(v.region);
      v.interested = db.oppUsers.filter(function (u) { return u[0] === x.id; }).length;
      v.amInterested = !!m && has(db.oppUsers, x.id, m.id);
      v.mine = !!m && x.owner_id === m.id;
      v.closed = !!last && last < today;            /* over, or past its closing date with nothing still to come */
      v.applyBy = x.closes && x.closes >= today ? x.closes : '';
      v.when = x.closes && x.closes >= today ? x.closes : (x.start || x.closes || '');
      return v;
    }).filter(function (x) { return opts.when === 'any' || (opts.when === 'closed' ? x.closed : !x.closed); })
      .filter(function (x) { return (!opts.area || x.areaSlug === opts.area) && (!opts.region || x.regionSlug === opts.region); });
    list.sort(function (a, b) {
      var x = a.when || '9999', y = b.when || '9999';
      return opts.when === 'closed' ? (x < y ? 1 : x > y ? -1 : a.title.localeCompare(b.title)) : (x > y ? 1 : x < y ? -1 : a.title.localeCompare(b.title));
    });
    return list;
  }
  /* Every area in use, for grants and the like and for conferences, each spelt as it was first entered. */
  function areaNames() {
    var seen = {}, out = [];
    db.opps.map(function (x) { return x.area; }).concat(db.conferences.map(function (c) { return c.field; })).forEach(function (a) {
      var k = CQ.slug(a); if (k && !seen[k]) { seen[k] = true; out.push(a); }
    });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }
  function tidyArea(a) {
    a = String(a || '').trim().replace(/\s+/g, ' ');
    var k = CQ.slug(a), known = k ? areaNames().filter(function (n) { return CQ.slug(n) === k; })[0] : '';
    return known || a;
  }
  function labMemberIds(id) { return db.labMembers.filter(function (x) { return x[0] === id && db.profiles[x[1]]; }).map(function (x) { return x[1]; }); }
  function labView(g) {
    var m = me(), i = inst(g.institution_id), v = clone(g);
    v.institution = i ? { id: i.id, name: i.name, short: i.short || '', brand: i.brand || '' } : null;
    v.institution_name = i ? i.name : '';
    v.institution_short = i ? i.short || i.name : '';
    v.memberCount = labMemberIds(g.id).length;
    v.joined = !!m && has(db.labMembers, g.id, m.id);
    v.mine = !!m && g.added_by === m.id;
    return v;
  }
  function postView(p) {
    var m = me();
    return { id: p.id, kind: p.kind, body: p.body, paper: p.paper ? clone(p.paper) : null, created_at: p.created_at, author: lite(db.profiles[p.author_id]),
      likeCount: p.likes.length, liked: !!m && p.likes.indexOf(m.id) !== -1, mine: !!m && p.author_id === m.id,
      commentCount: db.comments.filter(function (c) { return c.post_id === p.id; }).length };
  }
  function byNewest(a, b) { return a.created_at < b.created_at ? 1 : -1; }
  function byOldest(a, b) { return a.created_at > b.created_at ? 1 : -1; }
  function slug(s) { return norm(s).replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'x'; }
  /* The signed in member's own settings, and changing them. */
  function mine() { return db.meId && db.memberSettings ? db.memberSettings[db.meId] || null : null; }
  function setMine(change) { db.memberSettings = db.memberSettings || {}; db.memberSettings[db.meId] = settingsOf(mine(), change); }
  /* A member's own settings, with everything given a value. */
  function settingsOf() {
    var s = { nearby_notify: false, news_emails: false, terms_version: '', over_16: false };
    Array.prototype.forEach.call(arguments, function (o) { Object.keys(o || {}).forEach(function (k) { if (k in s) s[k] = o[k]; }); });
    return s;
  }
  /* Communities: who belongs, who can read, and who has asked to join. */
  function inCommunity(c, m) { return !!m && (c.created_by === m.id || has(db.memberships, c.id, m.id)); }
  function seesCommunity(c, m) { return !c.private || inCommunity(c, m); }
  function asked(id, profileId) { return (db.requests || []).some(function (r) { return r.community_id === id && r.profile_id === profileId; }); }
  function communityOfChannel(channelId) {
    var ks = Object.keys(db.communities);
    for (var i = 0; i < ks.length; i++) if ((db.communities[ks[i]].channels || []).some(function (ch) { return ch.id === channelId; })) return db.communities[ks[i]];
    return null;
  }
  function commView(c, m) {
    var v = clone(c), sees = seesCommunity(c, m), i = inst(c.institution_id), by = c.created_by && db.profiles[c.created_by];
    v.private = !!c.private; v.department = c.department || ''; v.institution_id = i ? i.id : '';
    v.institution_name = i ? i.name : ''; v.institution_short = i ? i.short || i.name : '';
    v.sees = sees;
    v.channels = sees ? c.channels || [] : [];
    v.memberCount = sees ? db.memberships.filter(function (x) { return x[0] === c.id; }).length : null;
    v.joined = !!m && has(db.memberships, c.id, m.id);
    v.mine = !!m && c.created_by === m.id;
    v.asked = !!m && !v.joined && asked(c.id, m.id);
    v.asks = v.mine ? (db.requests || []).filter(function (r) { return r.community_id === c.id && db.profiles[r.profile_id]; }).length : 0;
    v.by = by ? lite(by) : null;
    return v;
  }
  /* A department is written as members write it, and takes the spelling of one already used at the same institution,
     so that "statistics" and "Statistics" are one department. */
  function department(institutionId, name) {
    var t = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!t) return '';
    var ks = Object.keys(db.communities);
    for (var i = 0; i < ks.length; i++) {
      var c = db.communities[ks[i]];
      if (c.institution_id === institutionId && c.department && norm(c.department) === norm(t)) return c.department;
    }
    return t;
  }
  /* The field of a conference is a discipline, or 'Discipline: Area'. One written before disciplines were kept, or
     typed by a member, is placed by its words: anything about computing is an area of computer science. */
  var COMPUTING = /comput|machine learning|artificial intelligence|data mining|database|software|network|security|graphics|multimedia|robot|reinforcement learning|learning theory|natural language|information retrieval|speech|signal processing|data science/i;
  function fieldOf(field) {
    var f = String(field || '').trim(), m = /^([^:]{2,40}):\s+(.+)$/.exec(f);
    if (m) return [m[1], m[2]];
    if (f && !/^computer science$/i.test(f) && COMPUTING.test(f)) return ['Computer science', f];
    return [f, ''];
  }

  /* Views: questions, and the views researchers give on them, which are kept as answers. Who can give one: a member with
     at least one publication on their profile. The database decides the same for itself (private.can_answer in
     supabase/schema.sql), so the two must be changed together. */
  function canAnswer(m) { return !!m && db.pubs.some(function (x) { return x.profile_id === m.id; }); }
  function questionsList() { return (db.questions || []).filter(function (q) { return db.profiles[q.author_id]; }); }
  function answersOf(qid) { return (db.answers || []).filter(function (x) { return x.question_id === qid && db.profiles[x.author_id]; }).sort(byOldest); }
  /* Whether a member works on a topic: it is one of the fields on their profile. */
  function worksOn(p, topic) { return !!topic && (p.fields || []).some(function (f) { return norm(f) === norm(topic); }); }
  /* A topic is written as members write their fields, and takes the spelling of one already in use, so that
     "causal inference" and "Causal inference" are one topic. */
  function topicNames() {
    var seen = {}, out = [], all = questionsList().map(function (q) { return q.topic; });
    Object.keys(db.profiles).forEach(function (k) { all = all.concat(db.profiles[k].fields || []); });
    all.forEach(function (t) { var k = norm(t).trim(); if (k && !seen[k]) { seen[k] = true; out.push(t); } });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }
  function tidyTopic(t) {
    t = String(t || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    var known = t ? topicNames().filter(function (n) { return norm(n) === norm(t); })[0] : '';
    return known || t;
  }
  function questionView(q, m) {
    var list = answersOf(q.id), last = list.length ? list[list.length - 1].created_at : '';
    return { id: q.id, title: q.title, details: q.details || '', topic: q.topic || '', topicSlug: CQ.slug(q.topic || ''), created_at: q.created_at, edited_at: q.edited_at || '',
      author: lite(db.profiles[q.author_id]), mine: !!m && q.author_id === m.id, count: list.length,
      by: list.map(function (x) { return lite(db.profiles[x.author_id]); }), given: !!m && list.some(function (x) { return x.author_id === m.id; }),
      active: last > q.created_at ? last : q.created_at };
  }
  function answerView(x, q, m) {
    var a = db.profiles[x.author_id], v = lite(a);
    v.pubCount = db.pubs.filter(function (p) { return p.profile_id === a.id; }).length;
    v.worksOn = worksOn(a, q.topic);
    return { id: x.id, body: x.body, created_at: x.created_at, edited_at: x.edited_at || '', author: v, mine: !!m && x.author_id === m.id };
  }
  function ownQuestion(id) { var m = needMe(); return (db.questions || []).filter(function (q) { return q.id === id && q.author_id === m.id; })[0] || null; }
  function ownAnswer(id) { var m = needMe(); return (db.answers || []).filter(function (x) { return x.id === id && x.author_id === m.id; })[0] || null; }
  /* A question as it is kept, or what is wrong with it. */
  function questionRow(d) {
    var title = String(d.title || '').replace(/\s+/g, ' ').trim(), details = String(d.details || '').trim();
    if (!title) return 'Write your question first.';
    if (title.length > 300) return 'Keep the question itself to 300 characters, and put the rest in the details.';
    if (details.length > 5000) return 'The details can be up to 5,000 characters long.';
    return { title: title, details: details, topic: tidyTopic(d.topic) };
  }
  /* A view as it is kept ({ body }), or what is wrong with it ({ error }). */
  function answerBody(body) {
    body = String(body || '').trim();
    if (!body) return { error: 'Write your view first.' };
    if (body.length > 8000) return { error: 'A view can be up to 8,000 characters long.' };
    return { body: body };
  }

  var store = {
    mode: (window.COLLOQUY_CONFIG || {}).mode === 'supabase' ? 'supabase' : 'local',

    init: function () {
      if (store.mode === 'supabase') {
        if (!CQ.backend) return Promise.reject(new Error('js/store-supabase.js is missing.'));
        return CQ.backend.init({ set: function (d) { db = d; }, emit: emit }).then(function (d) { db = d; backend = CQ.backend; return true; });
      }
      db = load(); return ok(true);
    },
    reset: function () { if (backend) return localOnly(); db = CQ.seed(); save(); emit('auth'); return ok(true); },
    onChange: function (fn) { listeners.push(fn); },

    /* Accounts ------------------------------------------------------------ */
    me: function () { var m = me(); return ok(m ? full(m) : null); },
    signInSample: function () { if (backend) return localOnly(); db.meId = 'p_sofia'; save(); emit('auth'); return ok(full(me())); },
    signOut: function () {
      if (backend) return backend.signOut().then(function () { emit('auth'); return true; });
      db.meId = null; save(); emit('auth'); return ok(true);
    },

    /* Hosted accounts. Signing in proves who someone is (a code sent to their email, or orcid.org);
       a profile is made afterwards, once. session() is whoever has signed in, with or without a profile. */
    session: function () { return ok(backend ? backend.who() : null); },
    sendCode: function (email) { return backend ? backend.sendCode(email) : localOnly(); },
    verifyCode: function (email, code) {
      if (!backend) return localOnly();
      return backend.verifyCode(email, code).then(function () { emit('auth'); var m = me(); return m ? full(m) : null; });
    },
    signInWithOrcid: function () { return backend ? backend.signInWithOrcid() : localOnly(); },
    deleteAccount: function () {
      if (!backend) return localOnly();
      return backend.deleteAccount().then(function () { emit('auth'); return true; });
    },
    /* Someone who made an account in this browser before can come back to it. */
    signInExisting: function (d) {
      if (backend) { var mine = me(); return ok(mine ? full(mine) : null); }   /* hosted: whoever the sign in belongs to */
      var email = String(d.email || '').toLowerCase(), orcid = String(d.orcid || '').toUpperCase();
      var id = Object.keys(db.profiles).filter(function (k) {
        var p = db.profiles[k];
        return !p.sample && ((orcid && String(p.orcid || '').toUpperCase() === orcid) || (email && String(p.email || '').toLowerCase() === email));
      })[0];
      if (!id) return ok(null);
      db.meId = id; save(); emit('auth');
      return ok(full(db.profiles[id]));
    },
    /* details: name, title, institution (object or null), fields, bio, orcid, scholar_url, website, openalex_id, metrics, email */
    createAccount: function (d) {
      if (backend && !backend.signedIn()) return Promise.reject(new Error('Sign in first.'));
      if (backend && me()) return ok(full(me()));
      /* Joining asks three things: news by email, which is up to the member, and the terms and being 16 or over,
         without which there is no profile. */
      if (!d.terms_version) return Promise.reject(new Error('Agree to the terms of service to create your profile.'));
      if (!d.over_16) return Promise.reject(new Error('You need to be 16 or over to join The Grove.'));
      var id = CQ.uid('p');
      var institution_id = d.institution ? store._ensureInstitution(d.institution) : '';
      db.profiles[id] = { id: id, name: d.name, title: d.title || '', institution_id: institution_id, fields: d.fields || [], bio: d.bio || '', orcid: d.orcid || '',
        scholar_url: d.scholar_url || '', website: d.website || '', openalex_id: d.openalex_id || '', email: d.email || '',
        metrics: d.metrics || { works: 0, citations: 0, h: 0 }, sample: false, joined: new Date().toISOString(), imported: d.imported || null };
      if (backend) db.profiles[id].orcid_verified = vouched(db.profiles[id].orcid);
      db.meId = id;
      db.memberSettings = db.memberSettings || {};
      db.memberSettings[id] = settingsOf({ news_emails: !!d.news_emails, terms_version: String(d.terms_version), over_16: true });
      save(); emit('auth');
      return ok(full(db.profiles[id]));
    },
    updateProfile: function (d) {
      var m = needMe();
      ['name', 'title', 'fields', 'bio', 'orcid', 'scholar_url', 'website', 'openalex_id', 'metrics', 'imported'].forEach(function (k) { if (d[k] !== undefined) m[k] = d[k]; });
      if (d.institution !== undefined) m.institution_id = d.institution ? store._ensureInstitution(d.institution) : '';
      if (backend) m.orcid_verified = vouched(m.orcid);
      save(); emit('profile');
      return ok(full(m));
    },

    /* People --------------------------------------------------------------- */
    profile: function (id) { var p = db.profiles[id]; return ok(p ? full(p, true) : null); },
    /* The photo across the top of a member's own profile: a JPEG, PNG or WebP as a data address. In this
       version it is kept in the browser with everything else, so it has to be small enough to fit there. */
    setCover: function (dataUrl) {
      var m = needMe();
      if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(dataUrl || ''))) return Promise.reject(new Error('That file could not be read as a photo.'));
      if (dataUrl.length > 900000) return Promise.reject(new Error('That photo is too large to keep. Try a smaller one.'));
      if (backend) {
        /* Hosted: the photo goes to file storage and the profile keeps its address. A new photo starts in the middle. */
        return backend.uploadCover(dataUrl).then(function (url) {
          var mine = needMe(), old = mine.cover;
          mine.cover = url; mine.cover_x = null; mine.cover_y = null; save(); emit('profile');
          return ok(true).then(function (v) { if (old) backend.removeCover(old, url); return v; });
        });
      }
      var before = { cover: m.cover, x: m.cover_x, y: m.cover_y };
      m.cover = dataUrl; m.cover_x = null; m.cover_y = null;
      try { window.localStorage.setItem(KEY, JSON.stringify(db)); }
      catch (e) {
        if (before.cover) { m.cover = before.cover; m.cover_x = before.x; m.cover_y = before.y; } else { delete m.cover; delete m.cover_x; delete m.cover_y; }
        return Promise.reject(new Error('There is no room left in this browser for that photo. Try a smaller one.'));
      }
      emit('profile');
      return ok(true);
    },
    /* Which part of the photo shows: the point of it, as percentages across and down, that the member put in place.
       Kept to a tenth, as the database keeps it. */
    setCoverPosition: function (x, y) {
      var m = needMe();
      function pc(v) { var n = Number(v); return v === null || v === '' || !isFinite(n) ? null : Math.round(Math.min(100, Math.max(0, n)) * 10) / 10; }
      if (!m.cover) return Promise.reject(new Error('There is no photo to move.'));
      if (pc(x) === null || pc(y) === null) return Promise.reject(new Error('That position could not be kept.'));
      m.cover_x = pc(x); m.cover_y = pc(y); save(); emit('profile');
      return ok(true);
    },
    removeCover: function () {
      var m = needMe(), old = m.cover;
      delete m.cover; m.cover_x = null; m.cover_y = null; save(); emit('profile');
      return ok(true).then(function (v) { if (backend && old) backend.removeCover(old); return v; });
    },
    people: function (opts) {
      opts = opts || {};
      var out = Object.keys(db.profiles).map(function (k) { return db.profiles[k]; }).filter(function (p) {
        if (opts.institutionId && p.institution_id !== opts.institutionId) return false;
        if (opts.field && (p.fields || []).indexOf(opts.field) === -1) return false;
        if (opts.q) {
          var i = inst(p.institution_id);
          var hay = [p.name, p.title, (p.fields || []).join(' '), i ? i.name : ''].join(' ');
          if (!matches(hay, opts.q)) return false;
        }
        return true;
      }).map(full);
      out.sort(function (a, b) { return a.name.localeCompare(b.name); });
      return ok(out);
    },
    fields: function () {
      var seen = {};
      Object.keys(db.profiles).forEach(function (k) { (db.profiles[k].fields || []).forEach(function (f) { seen[f] = true; }); });
      return ok(Object.keys(seen).sort());
    },
    follow: function (id) { var m = needMe(); if (id !== m.id && !has(db.follows, m.id, id)) db.follows.push([m.id, id]); save(); return ok(true); },
    unfollow: function (id) { var m = needMe(); db.follows = db.follows.filter(function (f) { return !(f[0] === m.id && f[1] === id); }); save(); return ok(true); },
    followers: function (id) { return ok(db.follows.filter(function (f) { return f[1] === id; }).map(function (f) { return full(db.profiles[f[0]]); })); },
    following: function (id) { return ok(db.follows.filter(function (f) { return f[0] === id; }).map(function (f) { return full(db.profiles[f[1]]); })); },
    suggestions: function (n) {
      var m = me();
      var out = Object.keys(db.profiles).map(function (k) { return db.profiles[k]; }).filter(function (p) { return !m || (p.id !== m.id && !has(db.follows, m.id, p.id)); });
      out.sort(function (a, b) {
        var sa = m && a.institution_id === m.institution_id ? 1 : 0, sb = m && b.institution_id === m.institution_id ? 1 : 0;
        return sb - sa || (b.metrics.citations || 0) - (a.metrics.citations || 0);
      });
      return ok(out.slice(0, n || 4).map(full));
    },

    /* Publications --------------------------------------------------------- */
    publications: function (profileId) {
      var out = db.pubs.filter(function (p) { return p.profile_id === profileId; }).map(clone);
      out.sort(function (a, b) { return (b.year || 0) - (a.year || 0) || (b.cited_by || 0) - (a.cited_by || 0); });
      return ok(out);
    },
    /* Replace everything previously imported from the same source. */
    importPublications: function (list, source) {
      var m = needMe();
      db.pubs = db.pubs.filter(function (p) { return !(p.profile_id === m.id && p.source === source); });
      var seen = {};
      db.pubs.forEach(function (p) { if (p.profile_id === m.id) seen[norm(p.title)] = true; });
      var added = 0;
      list.forEach(function (x) {
        if (!x.title || seen[norm(x.title)]) return;
        seen[norm(x.title)] = true; added++;
        db.pubs.push({ id: CQ.uid('pub'), profile_id: m.id, title: x.title, authors: x.authors || '', venue: x.venue || '', year: x.year || null, cited_by: x.cited_by || 0, doi: x.doi || '', url: x.url || '', source: source });
      });
      save(); emit('profile');
      return ok(added);
    },
    /* One paper added by hand. It goes on the member's profile, like those that are imported. */
    addPublication: function (d) {
      var m = needMe(), title = String(d.title || '').trim(), year = parseInt(d.year, 10);
      if (!title) return Promise.reject(new Error('Give the paper a title.'));
      if (db.pubs.some(function (p) { return p.profile_id === m.id && norm(p.title) === norm(title); })) return Promise.reject(new Error('That paper is already on your profile.'));
      if (d.year && !(year >= 1500 && year <= new Date().getFullYear() + 1)) return Promise.reject(new Error('Check the year.'));
      var p = { id: CQ.uid('pub'), profile_id: m.id, title: title, authors: String(d.authors || '').trim() || m.name, venue: String(d.venue || '').trim(), year: year || null, cited_by: 0, doi: '', url: d.url || '', source: 'manual' };
      db.pubs.push(p); save(); emit('profile');
      return ok(p.id);
    },
    removePublication: function (id) { var m = needMe(); db.pubs = db.pubs.filter(function (p) { return !(p.id === id && p.profile_id === m.id); }); save(); return ok(true); },

    /* Work experience ------------------------------------------------------- */
    /* The roles a member has held: those they hold now first, then the rest, the most recent first. */
    experience: function (profileId) {
      var list = (db.experience || []).filter(function (x) { return x.profile_id === profileId; }).map(function (x) {
        var v = clone(x), i = inst(x.institution_id);
        v.institution = i ? { id: i.id, name: i.name } : null;
        return v;
      });
      list.sort(function (a, b) {
        return (a.end ? 1 : 0) - (b.end ? 1 : 0) || String(b.end || '').localeCompare(String(a.end || '')) || String(b.start || '').localeCompare(String(a.start || ''));
      });
      return ok(list);
    },
    /* Adds a role, or with an id changes one of the member's own. */
    saveExperience: function (id, d) {
      var m = needMe(), row = experienceRow(d || {});
      if (typeof row === 'string') return Promise.reject(new Error(row));
      db.experience = db.experience || [];
      if (id) {
        var x = db.experience.filter(function (e) { return e.id === id && e.profile_id === m.id; })[0];
        if (!x) return Promise.reject(new Error('That role is no longer on your profile.'));
        Object.keys(row).forEach(function (k) { x[k] = row[k]; });
      } else {
        row.id = CQ.uid('ex'); row.profile_id = m.id; row.created_at = new Date().toISOString();
        db.experience.push(row);
      }
      save(); emit('profile');
      return ok(true);
    },
    removeExperience: function (id) {
      var m = needMe();
      db.experience = (db.experience || []).filter(function (e) { return !(e.id === id && e.profile_id === m.id); });
      save(); emit('profile');
      return ok(true);
    },

    /* Institutions --------------------------------------------------------- */
    _ensureInstitution: function (d) {
      if (d.id && db.institutions[d.id]) return d.id;
      var found = Object.keys(db.institutions).filter(function (k) { var i = db.institutions[k]; return (d.ror && i.ror === d.ror) || norm(i.name) === norm(d.name); })[0];
      /* The registry number is filled in on a page that lacks one. Hosted, only whoever added the page may change it. */
      if (found) { if (d.ror && !db.institutions[found].ror && (!backend || (db.meId && db.institutions[found].added_by === db.meId))) db.institutions[found].ror = d.ror; return found; }
      var id = 'i_' + slug(d.name) + (d.ror ? '' : '_' + Math.random().toString(36).slice(2, 5));
      if (db.institutions[id]) id = id + '_' + Math.random().toString(36).slice(2, 5);
      db.institutions[id] = { id: id, name: d.name, city: d.city || '', country: d.country || '', type: d.type || 'Institution', website: d.website || '', ror: d.ror || '', brand: d.brand || '', brand_fg: '', groups: [], added_by: db.meId || '' };
      return id;
    },
    addInstitution: function (d) { var id = store._ensureInstitution(d); save(); return ok(id); },
    institutions: function (opts) {
      opts = opts || {};
      var out = Object.keys(db.institutions).map(function (k) { return db.institutions[k]; }).filter(function (i) {
        if (opts.group && (i.groups || []).indexOf(opts.group) === -1) return false;
        return !opts.q || matches([i.name, i.city, i.country].join(' '), opts.q);
      }).map(function (i) {
        var v = clone(i);
        v.memberCount = Object.keys(db.profiles).filter(function (k) { return db.profiles[k].institution_id === i.id; }).length;
        return v;
      });
      /* Alphabetical by the distinctive part of the name: Oxford under O, not under U. */
      function key(n) { return norm(n).replace(/^the /, '').replace(/^university of /, ''); }
      out.sort(function (a, b) { return key(a.name).localeCompare(key(b.name)); });
      return ok(out);
    },
    institution: function (id) {
      var i = db.institutions[id]; if (!i) return ok(null);
      var m = me(), v = clone(i);
      var members = Object.keys(db.profiles).map(function (k) { return db.profiles[k]; }).filter(function (p) { return p.institution_id === id; });
      v.members = members.map(full).sort(function (a, b) { return a.name.localeCompare(b.name); });
      v.memberCount = members.length;
      var ids = members.map(function (p) { return p.id; });
      v.postCount = db.posts.filter(function (p) { return ids.indexOf(p.author_id) !== -1; }).length;
      v.pubCount = db.pubs.filter(function (p) { return ids.indexOf(p.profile_id) !== -1; }).length;
      v.isMine = !!m && m.institution_id === id;
      v.labs = Object.keys(db.labs).map(function (k) { return db.labs[k]; }).filter(function (g) { return g.institution_id === id; }).map(labView).sort(function (a, b) { return a.name.localeCompare(b.name); });
      v.communityCount = Object.keys(db.communities).filter(function (k) { return db.communities[k].institution_id === id; }).length;
      return ok(v);
    },
    setMyInstitution: function (id) { var m = needMe(); m.institution_id = id || ''; save(); emit('profile'); return ok(true); },

    /* Groups and labs ------------------------------------------------------ */
    labs: function (opts) {
      opts = opts || {};
      var out = Object.keys(db.labs).map(function (k) { return db.labs[k]; }).filter(function (g) {
        if (opts.institutionId && g.institution_id !== opts.institutionId) return false;
        if (!opts.q) return true;
        var i = inst(g.institution_id);
        return matches([g.name, g.kind, g.focus, i ? i.name + ' ' + (i.short || '') : ''].join(' '), opts.q);
      }).map(labView);
      out.sort(function (a, b) { return a.name.localeCompare(b.name); });
      return ok(out);
    },
    lab: function (id) {
      var g = db.labs[id]; if (!g) return ok(null);
      var v = labView(g), ids = labMemberIds(id);
      v.members = ids.map(function (k) { return full(db.profiles[k]); }).sort(function (a, b) { return (b.id === g.lead_id) - (a.id === g.lead_id) || a.name.localeCompare(b.name); });
      v.postCount = db.posts.filter(function (p) { return ids.indexOf(p.author_id) !== -1; }).length;
      v.pubCount = db.pubs.filter(function (p) { return ids.indexOf(p.profile_id) !== -1; }).length;
      v.lead = g.lead_id && db.profiles[g.lead_id] ? lite(db.profiles[g.lead_id]) : null;
      v.addedBy = g.added_by && db.profiles[g.added_by] ? lite(db.profiles[g.added_by]) : null;
      return ok(v);
    },
    /* details: name, kind ('Group' or 'Lab'), institution_id, focus, about, website, brand. Whoever adds the page is its first member. */
    addLab: function (d) {
      var m = needMe(), name = String(d.name || '').trim(), host = d.institution_id && db.institutions[d.institution_id] ? d.institution_id : '';
      if (!name) return Promise.reject(new Error('Give the group or lab a name.'));
      var same = Object.keys(db.labs).filter(function (k) { return norm(db.labs[k].name) === norm(name) && db.labs[k].institution_id === host; })[0];
      if (same) return Promise.reject(new Error('That group or lab already has a page.'));
      var id = 'g_' + slug(name) + '_' + Math.random().toString(36).slice(2, 5);
      db.labs[id] = { id: id, kind: d.kind === 'Lab' ? 'Lab' : 'Group', name: name, institution_id: host, brand: d.brand || '', brand_fg: '', focus: String(d.focus || '').trim(),
        about: String(d.about || '').trim(), website: d.website || '', lead_id: '', sample: false, added_by: m.id, created_at: new Date().toISOString() };
      db.labMembers.push([id, m.id]);
      save(); emit('profile');
      return ok(id);
    },
    joinLab: function (id) { var m = needMe(); if (db.labs[id] && !has(db.labMembers, id, m.id)) db.labMembers.push([id, m.id]); save(); emit('profile'); return ok(true); },
    leaveLab: function (id) { var m = needMe(); db.labMembers = db.labMembers.filter(function (x) { return !(x[0] === id && x[1] === m.id); }); save(); emit('profile'); return ok(true); },
    /* Only the person who added a page can take it down. */
    removeLab: function (id) {
      var m = needMe(), g = db.labs[id];
      if (!g || g.added_by !== m.id) return Promise.reject(new Error('Only the person who added this page can remove it.'));
      delete db.labs[id];
      db.labMembers = db.labMembers.filter(function (x) { return x[0] !== id; });
      save(); emit('profile');
      return ok(true);
    },

    /* Posts ---------------------------------------------------------------- */
    feed: function (opts) {
      opts = opts || {};
      var m = me(), list = db.posts.slice();
      if (opts.authorId) list = list.filter(function (p) { return p.author_id === opts.authorId; });
      else if (opts.institutionId) list = list.filter(function (p) { var a = db.profiles[p.author_id]; return a && a.institution_id === opts.institutionId; });
      else if (opts.labId) { var inLab = labMemberIds(opts.labId); list = list.filter(function (p) { return inLab.indexOf(p.author_id) !== -1; }); }
      else if (opts.scope === 'following' && m) list = list.filter(function (p) { return p.author_id === m.id || has(db.follows, m.id, p.author_id); });
      else if (opts.scope === 'institution' && m) list = list.filter(function (p) { var a = db.profiles[p.author_id]; return a && m.institution_id && a.institution_id === m.institution_id; });
      if (opts.kind) list = list.filter(function (p) { return p.kind === opts.kind; });
      return ok(list.sort(byNewest).map(postView));
    },
    post: function (id) { var p = db.posts.filter(function (x) { return x.id === id; })[0]; return ok(p ? postView(p) : null); },
    createPost: function (d) {
      var m = needMe();
      var p = { id: CQ.uid('po'), author_id: m.id, kind: d.kind || 'update', body: String(d.body || '').trim(), paper: d.paper && d.paper.title ? d.paper : null, created_at: new Date().toISOString(), likes: [] };
      if (!p.body) return Promise.reject(new Error('Write something first.'));
      db.posts.push(p); save();
      return ok(postView(p));
    },
    deletePost: function (id) {
      var m = needMe();
      db.posts = db.posts.filter(function (p) { return !(p.id === id && p.author_id === m.id); });
      db.comments = db.comments.filter(function (c) { return c.post_id !== id; });
      save(); return ok(true);
    },
    toggleLike: function (id) {
      var m = needMe(), p = db.posts.filter(function (x) { return x.id === id; })[0];
      if (!p) return ok(null);
      var at = p.likes.indexOf(m.id);
      if (at === -1) p.likes.push(m.id); else p.likes.splice(at, 1);
      save(); return ok(postView(p));
    },
    comments: function (postId) {
      return ok(db.comments.filter(function (c) { return c.post_id === postId; }).sort(byOldest).map(function (c) {
        return { id: c.id, body: c.body, created_at: c.created_at, author: lite(db.profiles[c.author_id]) };
      }));
    },
    addComment: function (postId, body) {
      var m = needMe(); body = String(body || '').trim();
      if (!body) return Promise.reject(new Error('Write a comment first.'));
      db.comments.push({ id: CQ.uid('co'), post_id: postId, author_id: m.id, body: body, created_at: new Date().toISOString() });
      save(); return ok(true);
    },

    /* Communities ---------------------------------------------------------- */
    /* A community can belong to an institution, and to one of its departments. Anyone can read a public one. A
       private one can be seen to exist by anyone, with what it is for and who started it, but only its members and
       whoever started it read its channels and see who belongs to it. People ask to join it, and whoever started it
       lets them in. On the hosted site the database keeps to the same rules (supabase/schema.sql). */
    communities: function (opts) {
      opts = opts || {};
      var m = me();
      var out = Object.keys(db.communities).map(function (k) { return db.communities[k]; }).filter(function (c) {
        return !opts.institutionId || c.institution_id === opts.institutionId;
      }).map(function (c) {
        var v = commView(c, m), chans = v.channels.map(function (ch) { return ch.id; });
        var last = db.cmessages.filter(function (x) { return chans.indexOf(x.channel_id) !== -1; }).sort(byNewest)[0];
        v.lastAt = last ? last.created_at : '';
        return v;
      });
      out.sort(function (a, b) { return (b.memberCount || 0) - (a.memberCount || 0) || a.name.localeCompare(b.name); });
      return ok(out);
    },
    community: function (id) {
      var c = db.communities[id]; if (!c) return ok(null);
      var m = me(), v = commView(c, m);
      v.members = v.sees ? db.memberships.filter(function (x) { return x[0] === id && db.profiles[x[1]]; }).map(function (x) { return lite(db.profiles[x[1]]); }) : [];
      v.requests = v.mine ? (db.requests || []).filter(function (r) { return r.community_id === id && db.profiles[r.profile_id]; }).sort(function (a, b) { return String(a.created_at).localeCompare(String(b.created_at)); })
        .map(function (r) { return { profile: lite(db.profiles[r.profile_id]), created_at: r.created_at }; }) : [];
      return ok(v);
    },
    /* The departments that already have a community at an institution, so that a new one can use the same name. */
    departments: function (institutionId) {
      var out = [];
      Object.keys(db.communities).forEach(function (k) { var c = db.communities[k]; if (c.institution_id === institutionId && c.department && out.indexOf(c.department) === -1) out.push(c.department); });
      return ok(out.sort(function (a, b) { return a.localeCompare(b); }));
    },
    createCommunity: function (d) {
      var m = needMe(), name = String(d.name || '').trim();
      if (!name) return Promise.reject(new Error('Give the community a name.'));
      var at = d.institution_id && db.institutions[d.institution_id] ? d.institution_id : '';
      var id = 'c_' + slug(name) + '_' + Math.random().toString(36).slice(2, 5);
      var cid = id.replace('c_', 'ch_');
      db.communities[id] = { id: id, name: name, theme: d.theme || 'General', description: d.description || '', created_by: m.id,
        institution_id: at, department: at ? department(at, d.department) : '', private: !!d.private,
        channels: [{ id: cid + '_general', name: 'general', topic: 'Open discussion' }, { id: cid + '_papers', name: 'papers', topic: 'New work worth reading' }] };
      db.memberships.push([id, m.id]);
      save(); return ok(id);
    },
    /* Asking to join a private community, and taking the request back. */
    askToJoin: function (id) {
      var m = needMe(), c = db.communities[id];
      if (!c) return Promise.reject(new Error('That community no longer exists.'));
      if (!c.private || inCommunity(c, m)) return store.joinCommunity(id);
      db.requests = db.requests || [];
      if (!asked(id, m.id)) db.requests.push({ community_id: id, profile_id: m.id, created_at: new Date().toISOString() });
      save(); emit('asks'); return ok(true);
    },
    withdrawAsk: function (id) {
      var m = needMe();
      db.requests = (db.requests || []).filter(function (r) { return !(r.community_id === id && r.profile_id === m.id); });
      save(); emit('asks'); return ok(true);
    },
    /* Whoever started a private community lets someone in, or declines. The member is added while the request is
       still there, because the database lets them in only on a request. */
    answerAsk: function (id, profileId, yes) {
      var m = needMe(), c = db.communities[id];
      if (!c || c.created_by !== m.id) return Promise.reject(new Error('Only whoever started the community can answer.'));
      if (yes && asked(id, profileId) && !has(db.memberships, id, profileId)) db.memberships.push([id, profileId]);
      db.requests = (db.requests || []).filter(function (r) { return !(r.community_id === id && r.profile_id === profileId); });
      save(); emit('asks'); return ok(true);
    },
    removeMember: function (id, profileId) {
      var m = needMe(), c = db.communities[id];
      if (!c || c.created_by !== m.id) return Promise.reject(new Error('Only whoever started the community can remove a member.'));
      db.memberships = db.memberships.filter(function (x) { return !(x[0] === id && x[1] === profileId); });
      save(); return ok(true);
    },
    /* How many people are waiting to be let into the communities that the signed in member started. */
    asksCount: function () {
      var m = me(); if (!m) return ok(0);
      return ok((db.requests || []).filter(function (r) { var c = db.communities[r.community_id]; return c && c.created_by === m.id && db.profiles[r.profile_id]; }).length);
    },
    addChannel: function (communityId, name, topic) {
      var m = needMe(), c = db.communities[communityId];
      name = slug(name);
      if (!c || !has(db.memberships, communityId, m.id)) return Promise.reject(new Error('Join the community to add a channel.'));
      if (c.channels.some(function (ch) { return ch.name === name; })) return Promise.reject(new Error('That channel already exists.'));
      var ch = { id: communityId.replace('c_', 'ch_') + '_' + name + '_' + Math.random().toString(36).slice(2, 5), name: name, topic: topic || '' };
      c.channels.push(ch); save(); return ok(ch.id);
    },
    joinCommunity: function (id) {
      var m = needMe(), c = db.communities[id];
      if (c && c.private && !inCommunity(c, m)) return Promise.reject(new Error('This community is private. Ask to join, and whoever started it can let you in.'));
      if (!has(db.memberships, id, m.id)) db.memberships.push([id, m.id]);
      save(); return ok(true);
    },
    leaveCommunity: function (id) { var m = needMe(); db.memberships = db.memberships.filter(function (x) { return !(x[0] === id && x[1] === m.id); }); save(); return ok(true); },
    channelMessages: function (channelId) {
      var m = me(), c = communityOfChannel(channelId);
      if (c && !seesCommunity(c, m)) return ok([]);
      return ok(db.cmessages.filter(function (x) { return x.channel_id === channelId && db.profiles[x.author_id]; }).sort(byOldest).map(function (x) {
        return { id: x.id, body: x.body, created_at: x.created_at, author: lite(db.profiles[x.author_id]), mine: !!m && x.author_id === m.id };
      }));
    },
    sendChannelMessage: function (channelId, body) {
      var m = needMe(), c = communityOfChannel(channelId); body = String(body || '').trim();
      if (c && !inCommunity(c, m)) return Promise.reject(new Error('Join the community to write in it.'));
      if (!body) return ok(null);
      var msg = { id: CQ.uid('cm'), channel_id: channelId, author_id: m.id, body: body, created_at: new Date().toISOString() };
      db.cmessages.push(msg); save(); emit('channel', channelId);
      return ok(msg.id);
    },

    /* Direct messages ------------------------------------------------------ */
    conversations: function () {
      var m = needMe();
      var out = db.conversations.filter(function (c) { return c.a === m.id || c.b === m.id; }).map(function (c) {
        var msgs = db.dms.filter(function (x) { return x.conversation_id === c.id; }).sort(byOldest);
        var last = msgs[msgs.length - 1] || null;
        return { id: c.id, other: lite(db.profiles[c.a === m.id ? c.b : c.a]), last: last ? { body: last.body, created_at: last.created_at, mine: last.sender_id === m.id } : null,
          unread: msgs.filter(function (x) { return x.sender_id !== m.id && !x.read_at; }).length };
      });
      out.sort(function (x, y) { return (y.last ? y.last.created_at : '') > (x.last ? x.last.created_at : '') ? 1 : -1; });
      return ok(out);
    },
    openConversation: function (profileId) {
      var m = needMe();
      if (profileId === m.id || !db.profiles[profileId]) return Promise.reject(new Error('Choose someone else to message.'));
      var c = db.conversations.filter(function (x) { return (x.a === m.id && x.b === profileId) || (x.b === m.id && x.a === profileId); })[0];
      if (!c) { c = { id: CQ.uid('cv'), a: m.id, b: profileId }; db.conversations.push(c); save(); }
      return ok(c.id);
    },
    conversation: function (id) {
      var m = needMe(), c = db.conversations.filter(function (x) { return x.id === id && (x.a === m.id || x.b === m.id); })[0];
      if (!c) return ok(null);
      return ok({ id: c.id, other: full(db.profiles[c.a === m.id ? c.b : c.a]),
        messages: db.dms.filter(function (x) { return x.conversation_id === id; }).sort(byOldest).map(function (x) {
          return { id: x.id, body: x.body, created_at: x.created_at, mine: x.sender_id === m.id, read: !!x.read_at };
        }) });
    },
    sendDM: function (conversationId, body) {
      var m = needMe(); body = String(body || '').trim();
      if (!body) return ok(null);
      db.dms.push({ id: CQ.uid('dm'), conversation_id: conversationId, sender_id: m.id, body: body, created_at: new Date().toISOString(), read_at: null });
      save(); emit('dm', conversationId);
      return ok(true);
    },
    markRead: function (conversationId) {
      var m = needMe(), changed = false, t = new Date().toISOString();
      db.dms.forEach(function (x) { if (x.conversation_id === conversationId && x.sender_id !== m.id && !x.read_at) { x.read_at = t; changed = true; } });
      if (changed) { save(); emit('unread'); }
      return ok(changed);
    },
    unreadCount: function () {
      var m = me(); if (!m) return ok(0);
      var mine = db.conversations.filter(function (c) { return c.a === m.id || c.b === m.id; }).map(function (c) { return c.id; });
      return ok(db.dms.filter(function (x) { return mine.indexOf(x.conversation_id) !== -1 && x.sender_id !== m.id && !x.read_at; }).length);
    },

    /* Publications across the whole network -------------------------------- */
    allPublications: function (opts) {
      opts = opts || {};
      var inLab = opts.labId ? labMemberIds(opts.labId) : null;
      var list = db.pubs.filter(function (x) {
        var owner = db.profiles[x.profile_id];
        if (!owner) return false;
        if (opts.institutionId && owner.institution_id !== opts.institutionId) return false;
        if (inLab && inLab.indexOf(owner.id) === -1) return false;
        return !opts.q || matches([x.title, x.authors, x.venue, owner.name].join(' '), opts.q);
      }).map(function (x) { var v = clone(x), o = db.profiles[x.profile_id]; v.owner = lite(o); v.ownerSample = !!o.sample; return v; });
      list.sort(opts.sort === 'cited' ?
        function (a, b) { return (b.cited_by || 0) - (a.cited_by || 0) || (b.year || 0) - (a.year || 0); } :
        function (a, b) { return (b.year || 0) - (a.year || 0) || (b.cited_by || 0) - (a.cited_by || 0); });
      return ok(list);
    },

    /* Conferences ---------------------------------------------------------- */
    conferences: function (opts) {
      opts = opts || {};
      var m = me(), today = new Date().toISOString().slice(0, 10);
      var list = db.conferences.map(function (c) {
        var v = clone(c), last = c.end || c.start;
        v.going = db.attending.filter(function (a) { return a[0] === c.id; }).length;
        v.amGoing = !!m && has(db.attending, c.id, m.id);
        v.past = !!last && last < today;
        v.mine = !!m && c.added_by === m.id;
        /* Submissions are closed from the day after the last day a paper could be sent in. */
        v.closed = !!c.due && c.due < today;
        /* Where it is filed: a discipline, and where the field names one, an area within it. */
        var at = fieldOf(c.field);
        v.from = fromOf(c); v.disc = at[0]; v.discSlug = CQ.slug(at[0]); v.area = at[1]; v.areaSlug = CQ.slug(at[1]);
        return v;
      }).filter(function (c) { return opts.when === 'past' ? c.past : !c.past; });
      list.sort(function (a, b) {
        var x = a.start || '9999', y = b.start || '9999';
        return opts.when === 'past' ? (x < y ? 1 : -1) : (x > y ? 1 : x < y ? -1 : a.name.localeCompare(b.name));
      });
      return ok(list);
    },
    /* The disciplines that conferences are filed under, for the bar: each with how many it holds, and the areas
       within it with how many each holds. */
    conferenceAreas: function (opts) {
      return store.conferences(opts).then(function (list) {
        var by = {}, out = [];
        function most(a, b) { return b.count - a.count || a.name.localeCompare(b.name); }
        list.forEach(function (c) {
          if (!c.discSlug) return;
          var d = by[c.discSlug];
          if (!d) out.push(d = by[c.discSlug] = { name: c.disc, slug: c.discSlug, count: 0, areas: [], within: {} });
          d.count++;
          if (!c.areaSlug) return;
          if (!d.within[c.areaSlug]) d.areas.push(d.within[c.areaSlug] = { name: c.area, slug: c.areaSlug, count: 0 });
          d.within[c.areaSlug].count++;
        });
        out.forEach(function (d) { d.areas.sort(most); delete d.within; });
        out.sort(most);
        return out;
      });
    },
    toggleGoing: function (id) {
      var m = needMe();
      if (has(db.attending, id, m.id)) db.attending = db.attending.filter(function (a) { return !(a[0] === id && a[1] === m.id); });
      else db.attending.push([id, m.id]);
      save(); return ok(true);
    },
    addConference: function (d) {
      var m = needMe(), name = String(d.name || '').trim();
      if (!name) return Promise.reject(new Error('Give the conference a name.'));
      if (d.start && d.end && d.end < d.start) return Promise.reject(new Error('The end date is before the start date.'));
      var c = { id: CQ.uid('cf'), name: name, full: String(d.full || '').trim(), field: tidyArea(d.field), start: d.start || '', end: d.end || d.start || '',
        place: String(d.place || '').trim(), url: d.url || '', deadline: '', due: d.due || '', checked: '', added_by: m.id };
      db.conferences.push(c); db.attending.push([c.id, m.id]); save();
      return ok(c.id);
    },
    removeConference: function (id) {
      var m = needMe();
      db.conferences = db.conferences.filter(function (c) { return !(c.id === id && c.added_by === m.id); });
      db.attending = db.attending.filter(function (a) { return a[0] !== id || db.conferences.some(function (c) { return c.id === id; }); });
      save(); return ok(true);
    },

    /* Opportunities other than conferences: grants, hackathons, fellowships and positions ---- */
    opportunities: function (opts) { return ok(oppList(opts || {})); },
    /* The areas among them and how many there are in each, for the bar that selects one. */
    /* The regions among them, most first, with what is open anywhere last: the first bar on a section that has more
       than one. */
    opportunityRegions: function (opts) {
      opts = opts || {};
      var by = {}, out = [];
      oppList({ kind: opts.kind, when: opts.when }).forEach(function (x) {
        var g = by[x.regionSlug];
        if (!g) out.push(g = by[x.regionSlug] = { name: x.region, slug: x.regionSlug, count: 0 });
        g.count++;
      });
      out.sort(function (a, b) { return (a.name === ANYWHERE) - (b.name === ANYWHERE) || b.count - a.count || a.name.localeCompare(b.name); });
      return ok(out);
    },
    opportunityAreas: function (opts) {
      opts = opts || {};
      var by = {}, out = [];
      function most(a, b) { return b.count - a.count || a.name.localeCompare(b.name); }
      oppList({ kind: opts.kind, when: opts.when, region: opts.region }).forEach(function (x) {
        if (!x.areaSlug) return;
        var g = by[x.areaSlug];
        if (!g) out.push(g = by[x.areaSlug] = { name: x.area, slug: x.areaSlug, count: 0, areas: [], within: {} });
        g.count++;
        if (x.subSlug) { if (!g.within[x.subSlug]) g.areas.push(g.within[x.subSlug] = { name: x.sub, slug: x.subSlug, count: 0 }); g.within[x.subSlug].count++; }
      });
      out.forEach(function (g) { delete g.within; g.areas.sort(most); });
      out.sort(most);
      return ok(out);
    },
    areaNames: function () { return ok(areaNames()); },
    /* How many there are of each kind at the moment: what is open or still to come, and every publication. */
    opportunityCounts: function () {
      var today = new Date().toISOString().slice(0, 10), c = { conferences: 0, publications: 0 };
      db.conferences.forEach(function (x) { var last = x.end || x.start; if (!(last && last < today)) c.conferences++; });
      db.pubs.forEach(function (x) { if (db.profiles[x.profile_id]) c.publications++; });
      oppList({}).forEach(function (x) { c[x.kind] = (c[x.kind] || 0) + 1; });
      return ok(c);
    },
    addOpportunity: function (d) {
      var m = needMe(), title = String(d.title || '').trim();
      if (!title) return Promise.reject(new Error('Give it a title.'));
      if (d.start && d.end && d.end < d.start) return Promise.reject(new Error('The last day is before the first day.'));
      var x = { id: CQ.uid('o'), kind: /^[a-z]{2,24}$/.test(d.kind) ? d.kind : 'grant', owner_id: m.id, title: title, funder: String(d.funder || '').trim(), about: String(d.about || '').trim(),
        detail: String(d.detail || '').trim(), area: tidyArea(d.area), place: String(d.place || '').trim(), closes: d.closes || '', start: d.start || '', end: d.end || d.start || '', url: d.url || '', created_at: new Date().toISOString() };
      db.opps.push(x); save();
      return ok(x.id);
    },
    removeOpportunity: function (id) {
      var m = needMe();
      db.opps = db.opps.filter(function (x) { return !(x.id === id && x.owner_id === m.id); });
      db.oppUsers = db.oppUsers.filter(function (u) { return db.opps.some(function (x) { return x.id === u[0]; }); });
      save(); return ok(true);
    },
    toggleInterested: function (id) {
      var m = needMe();
      if (has(db.oppUsers, id, m.id)) db.oppUsers = db.oppUsers.filter(function (u) { return !(u[0] === id && u[1] === m.id); });
      else db.oppUsers.push([id, m.id]);
      save(); return ok(true);
    },

    /* Events: lectures, seminars, talks and courses. Those that The Grove lists from their organisers' pages are in
       js/events.js, the same for every visitor; those that members post are kept with everything else members add.
       An event is listed until its last day has passed, soonest first; online: true keeps those that can be followed
       online. */
    events: function (opts) {
      opts = opts || {};
      var m = me(), today = new Date().toISOString().slice(0, 10);
      var listed = (CQ.EVENTS || []).map(function (e) { var v = clone(e); v.checked = CQ.EVENTS_CHECKED || ''; return v; });
      var posted = (db.events || []).filter(function (e) { return db.profiles[e.owner_id]; }).map(function (e) {
        var v = clone(e), o = db.profiles[e.owner_id];
        v.owner = lite(o); v.ownerSample = !!o.sample; v.mine = !!m && m.id === e.owner_id; v.due = null; v.take = '';
        return v;
      });
      var list = listed.concat(posted).filter(function (e) {
        return (e.end || e.start) >= today && (!opts.online || e.attend === 'online' || e.attend === 'both');
      }).map(function (v) {
        var at = fieldOf(v.field);
        v.disc = at[0]; v.discSlug = CQ.slug(at[0]); v.area = at[1]; v.areaSlug = CQ.slug(at[1]);
        if (v.due) v.due.closed = v.due.by < today;
        return v;
      });
      list.sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : a.title.localeCompare(b.title); });
      return ok(list);
    },
    /* What an event can be filed under, for the form: every discipline and area in use among events and conferences. */
    eventFields: function () {
      var seen = {}, out = [];
      (CQ.EVENTS || []).concat(db.events || [], db.conferences || []).forEach(function (e) {
        var at = fieldOf(e.field);
        [at[0], at[1] ? at[0] + ': ' + at[1] : ''].forEach(function (f) { var k = CQ.slug(f); if (k && !seen[k]) { seen[k] = 1; out.push(f); } });
      });
      return ok(out.sort(function (a, b) { return a.localeCompare(b); }));
    },
    EVENT_KINDS: ['Lecture', 'Seminar', 'Talk', 'Panel', 'Reading group', 'Course', 'Open day', 'Other'],
    /* A member posts an event. It needs a title and its day, which cannot have passed, and a place unless it is held
       online. A conference or a workshop is posted under Conferences instead. */
    addEvent: function (d) {
      var m = needMe(), today = new Date().toISOString().slice(0, 10), title = String(d.title || '').trim();
      function line(v, n) { return String(v || '').trim().replace(/\s+/g, ' ').slice(0, n); }
      var start = String(d.start || ''), end = String(d.end || ''), attend = ['in person', 'online', 'both'].indexOf(d.attend) !== -1 ? d.attend : '';
      if (!title) return Promise.reject(new Error('Give the event a title.'));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return Promise.reject(new Error('Give the day of the event.'));
      if (end && !/^\d{4}-\d{2}-\d{2}$/.test(end)) end = '';
      if (end && end < start) return Promise.reject(new Error('The last day is before the first.'));
      if ((end || start) < today) return Promise.reject(new Error('That day has passed. Events lists only what is still to come.'));
      var place = line(d.place, 200);
      if (!place && attend !== 'online') return Promise.reject(new Error('Say where it is held, or that it is online.'));
      var kind = store.EVENT_KINDS.indexOf(d.kind) !== -1 && d.kind !== 'Other' ? d.kind : 'Event';
      var e = { id: CQ.uid('ev'), owner_id: m.id, title: title.slice(0, 300), host: line(d.host, 200), kind: kind, field: tidyArea(d.field).slice(0, 80),
        start: start, end: end === start ? '' : end, time: line(d.time, 60), place: place || 'Online', attend: attend, about: String(d.about || '').trim().slice(0, 1000),
        url: line(d.url, 600), created_at: new Date().toISOString() };
      (db.events = db.events || []).push(e); save();
      return ok(e.id);
    },
    removeEvent: function (id) {
      var m = needMe();
      db.events = (db.events || []).filter(function (e) { return !(e.id === id && e.owner_id === m.id); });
      save(); return ok(true);
    },
    /* The disciplines that events are filed under, for the bar, with the areas within each, as for conferences. */
    eventAreas: function (opts) {
      return store.events(opts).then(function (list) {
        var by = {}, out = [];
        function most(a, b) { return b.count - a.count || a.name.localeCompare(b.name); }
        list.forEach(function (e) {
          if (!e.discSlug) return;
          var d = by[e.discSlug];
          if (!d) out.push(d = by[e.discSlug] = { name: e.disc, slug: e.discSlug, count: 0, areas: [], within: {} });
          d.count++;
          if (!e.areaSlug) return;
          if (!d.within[e.areaSlug]) d.areas.push(d.within[e.areaSlug] = { name: e.area, slug: e.areaSlug, count: 0 });
          d.within[e.areaSlug].count++;
        });
        out.forEach(function (d) { d.areas.sort(most); delete d.within; });
        out.sort(most);
        return out;
      });
    },

    /* Data: datasets, benchmarks and corpora shared by members -------------- */
    datasets: function (opts) {
      opts = opts || {};
      var m = me();
      /* listed: true gives the data that an outside source lists, which nobody on The Grove shared. */
      var list = db.datasets.filter(function (x) {
        var owner = db.profiles[x.owner_id];
        if (opts.listed ? !(x.source && !x.owner_id) : !owner) return false;
        if (opts.ownerId && x.owner_id !== opts.ownerId) return false;
        return !opts.q || matches([x.title, x.about, x.kind, x.format, x.licence, owner ? owner.name : ''].join(' '), opts.q);
      }).map(function (x) {
        var v = clone(x), o = db.profiles[x.owner_id];
        v.owner = o ? lite(o) : null; v.ownerSample = !!(o && o.sample); v.from = fromOf(x);
        v.users = db.datasetUsers.filter(function (u) { return u[0] === x.id; }).length;
        v.iUse = !!m && has(db.datasetUsers, x.id, m.id);
        v.mine = !!m && x.owner_id === m.id;
        return v;
      });
      function reach(x) { return parseInt(String(x.size || '').replace(/[^0-9 ]/g, ''), 10) || 0; }   /* '12,345 downloads, 67 likes' */
      list.sort(opts.listed ? function (a, b) { return reach(b) - reach(a) || a.title.localeCompare(b.title); } : opts.sort === 'used' ?
        function (a, b) { return b.users - a.users || (a.created_at < b.created_at ? 1 : -1); } :
        function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
      return ok(list);
    },
    /* New preprints: the subjects there are, and the newest in one of them (the first if none is named). */
    preprints: function (opts) {
      opts = opts || {};
      var all = db.preprints || [], subjects = [];
      all.forEach(function (x) { if (x.subject && subjects.indexOf(x.subject) === -1) subjects.push(x.subject); });
      subjects.sort();
      var subject = subjects.indexOf(opts.subject) !== -1 ? opts.subject : subjects[0] || '';
      var list = all.filter(function (x) { return x.subject === subject; }).map(function (x) { var v = clone(x); v.from = fromOf(x); return v; });
      list.sort(function (a, b) { return (b.posted || '') < (a.posted || '') ? -1 : (b.posted || '') > (a.posted || '') ? 1 : a.title.localeCompare(b.title); });
      return ok({ subjects: subjects, subject: subject, list: list.slice(0, opts.limit || 6), source: fromOf({ source: 'arxiv' }) });
    },
    /* News on the Feed, newest first: the headlines that the function called news keeps (SETUP.md, News on the Feed).
       A feed that has been switched off shows nothing, so a publisher that asks to be left out is left out at once.
       What is more than 30 days older than the newest headline is not shown. institutionId keeps one university's. */
    news: function (opts) {
      opts = opts || {};
      var on = {};
      (db.sources || []).forEach(function (s) { if (s.fills === 'news' && s.enabled) on[s.id] = true; });
      var all = (db.news || []).filter(function (x) { return on[x.source]; });
      var newest = all.reduce(function (m, x) { return x.posted && x.posted > m ? x.posted : m; }, '');
      var since = newest ? new Date(Date.parse(newest + 'T00:00:00Z') - 30 * 86400000).toISOString().slice(0, 10) : '';
      var list = all.filter(function (x) { return (!x.posted || x.posted >= since) && (!opts.institutionId || x.institution_id === opts.institutionId); }).map(function (x) {
        var v = clone(x), i = inst(x.institution_id);
        v.institution_name = i ? i.name : ''; v.from = fromOf(x);
        return v;
      });
      list.sort(function (a, b) {
        var x = a.posted || '', y = b.posted || '';
        return x < y ? 1 : x > y ? -1 : String(a.publisher).localeCompare(String(b.publisher)) || String(a.title).localeCompare(String(b.title));
      });
      return ok(list);
    },
    /* The outside sources that fill one part of the site ('conferences', 'opportunities', 'datasets', 'preprints'),
       or one source by its name, with the credit each asks for and when it was last read. */
    sources: function (fills) {
      return ok((db.sources || []).filter(function (x) { return x.enabled && (x.fills === fills || x.id === fills); }).map(clone));
    },
    /* Looks something up in an outside source at the moment it is asked for: journals ('doaj'), data by DOI or by
       words ('datacite'), projects funded by UKRI ('gtr'). The preview answers with an example. */
    find: function (what, q) {
      q = String(q || '').trim();
      if (q.length < 2) return Promise.reject(new Error('Type something to look for.'));
      if (backend) return backend.find(what, q);
      var sample = (db.lookups || {})[what];
      return sample ? ok(clone(sample)) : Promise.reject(new Error('That cannot be looked up here.'));
    },
    addDataset: function (d) {
      var m = needMe(), title = String(d.title || '').trim();
      if (!title) return Promise.reject(new Error('Give the dataset a title.'));
      var x = { id: CQ.uid('d'), owner_id: m.id, kind: d.kind || 'Dataset', title: title, about: String(d.about || '').trim(), format: String(d.format || '').trim(), size: String(d.size || '').trim(),
        licence: d.licence || '', year: Number(d.year) || new Date().getFullYear(), url: d.url || '', created_at: new Date().toISOString() };
      db.datasets.push(x); save();
      return ok(x.id);
    },
    removeDataset: function (id) {
      var m = needMe();
      db.datasets = db.datasets.filter(function (x) { return !(x.id === id && x.owner_id === m.id); });
      db.datasetUsers = db.datasetUsers.filter(function (u) { return db.datasets.some(function (x) { return x.id === u[0]; }); });
      save(); return ok(true);
    },
    toggleUseDataset: function (id) {
      var m = needMe();
      if (has(db.datasetUsers, id, m.id)) db.datasetUsers = db.datasetUsers.filter(function (u) { return !(u[0] === id && u[1] === m.id); });
      else db.datasetUsers.push([id, m.id]);
      save(); return ok(true);
    },

    /* Analytics. Every figure is counted from what is on The Grove; nothing is estimated. */
    /* The Grove's own work in Analytics comes from this: the outputs listed on The Grove (papers on members' profiles
       and shared in posts, preprints, data), and the members, universities and groups they join. js/knowledge.js turns
       it into points and lines, and js/universe.js places them on the research universe. */
    knowledge: function () {
      var on = function (id) { return !!db.profiles[id]; };
      return ok(clone({
        members: Object.keys(db.profiles).map(function (k) { var p = db.profiles[k]; return { id: p.id, name: p.name, title: p.title || '', institution_id: p.institution_id || '', fields: p.fields || [] }; }),
        institutions: Object.keys(db.institutions).map(function (k) { var i = db.institutions[k]; return { id: i.id, name: i.name, ror: i.ror || '' }; }),
        labs: Object.keys(db.labs || {}).map(function (k) { var l = db.labs[k]; return { id: l.id, kind: l.kind || 'Group', name: l.name, institution_id: l.institution_id || '' }; }),
        labMembers: (db.labMembers || []).filter(function (x) { return on(x[1]); }),
        papers: db.pubs.filter(function (x) { return on(x.profile_id); }).map(function (x) {
          return { id: x.id, profile_id: x.profile_id, title: x.title, authors: x.authors || '', venue: x.venue || '', year: x.year || null, cited_by: x.cited_by || 0, doi: x.doi || '', url: x.url || '', retracted: !!x.retracted }; }),
        shared: db.posts.filter(function (x) { return x.paper && x.paper.title && on(x.author_id); }).map(function (x) {
          return { post_id: x.id, author_id: x.author_id, title: x.paper.title, venue: x.paper.venue || '', year: x.paper.year || null, url: x.paper.url || '' }; }),
        datasets: db.datasets.filter(function (x) { return x.owner_id ? on(x.owner_id) : !!x.source; }).map(function (x) {
          return { id: x.id, owner_id: x.owner_id || '', kind: x.kind || 'Dataset', title: x.title, about: x.about || '', format: x.format || '', licence: x.licence || '', size: x.size || '', year: x.year || null, url: x.url || '', source: x.source || '' }; }),
        datasetUsers: db.datasetUsers.filter(function (x) { return on(x[1]); }),
        preprints: (db.preprints || []).map(function (x) { return { id: x.id, subject: x.subject || '', category: x.category || '', title: x.title, authors: x.authors || '', summary: x.summary || '', posted: x.posted || '', url: x.url || '' }; }),
        journals: db.opps.filter(function (x) { return x.kind === 'journal'; }).map(function (x) { return { id: x.id, title: x.title, url: x.url || '' }; })
      }));
    },
    analytics: function (scope) {
      var m = me();
      function span(list, value) {   /* one entry per year, without gaps, at most the last fifteen */
        var by = {}, years = [];
        list.forEach(function (x) { var y = Number(x.year); if (!y) return; by[y] = (by[y] || 0) + value(x); if (years.indexOf(y) === -1) years.push(y); });
        if (!years.length) return { rows: [], earlier: 0 };
        var last = Math.max.apply(null, years), first = Math.max(Math.min.apply(null, years), last - 14), rows = [], earlier = 0;
        for (var y = first; y <= last; y++) rows.push({ label: String(y), value: by[y] || 0 });
        years.forEach(function (y) { if (y < first) earlier += by[y]; });
        return { rows: rows, earlier: earlier };
      }
      function tally(keys) { var c = {}; keys.forEach(function (k) { c[k] = (c[k] || 0) + 1; }); return Object.keys(c).map(function (k) { return { label: k, value: c[k] }; }).sort(function (a, b) { return b.value - a.value || a.label.localeCompare(b.label); }); }
      var profiles = Object.keys(db.profiles).map(function (k) { return db.profiles[k]; });

      if (scope !== 'network') {
        if (!m) return ok(null);
        var pubs = db.pubs.filter(function (x) { return x.profile_id === m.id; });
        var posts = db.posts.filter(function (x) { return x.author_id === m.id; });
        var followers = db.follows.filter(function (f) { return f[1] === m.id; }).map(function (f) { return db.profiles[f[0]]; }).filter(Boolean);
        var mine = db.datasets.filter(function (x) { return x.owner_id === m.id; });
        var responses = posts.map(function (p) {
          var comments = db.comments.filter(function (c) { return c.post_id === p.id; }).length;
          return { id: p.id, label: p.body.length > 86 ? p.body.slice(0, 84).replace(/\s+\S*$/, '') + '…' : p.body, likes: p.likes.length, comments: comments, value: p.likes.length + comments, created_at: p.created_at };
        }).sort(function (a, b) { return b.value - a.value || (a.created_at < b.created_at ? 1 : -1); });
        return ok({
          scope: 'me', sample: !!m.sample, name: m.name,
          record: { papers: pubs.length, citations: (m.metrics && m.metrics.citations) || 0, h: (m.metrics && m.metrics.h) || 0, datasets: mine.length },
          reach: { followers: followers.length, following: db.follows.filter(function (f) { return f[0] === m.id; }).length, posts: posts.length,
            likes: responses.reduce(function (n, r) { return n + r.likes; }, 0), comments: responses.reduce(function (n, r) { return n + r.comments; }, 0),
            dataUsers: db.datasetUsers.filter(function (u) { return mine.some(function (x) { return x.id === u[0]; }); }).length },
          papersByYear: span(pubs, function () { return 1; }),
          citationsByYear: span(pubs, function (x) { return x.cited_by || 0; }),
          topPapers: pubs.filter(function (x) { return x.cited_by > 0; }).sort(function (a, b) { return b.cited_by - a.cited_by; }).slice(0, 5).map(function (x) { return { label: x.title, sub: [x.venue, x.year].filter(Boolean).join(', '), value: x.cited_by, url: x.url }; }),
          posts: responses.slice(0, 5),
          followersByInstitution: tally(followers.map(function (p) { var i = inst(p.institution_id); return i ? i.name : 'No institution listed'; })).slice(0, 8),
          followerAreas: tally([].concat.apply([], followers.map(function (p) { return p.fields || []; }))).slice(0, 6)
        });
      }
      var insts = Object.keys(db.institutions).map(function (k) {
        var i = db.institutions[k], ids = profiles.filter(function (p) { return p.institution_id === i.id; }).map(function (p) { return p.id; });
        var theirs = db.pubs.filter(function (x) { return ids.indexOf(x.profile_id) !== -1; });
        return { id: i.id, label: i.name, brand: i.brand || '', brand_fg: i.brand_fg || '', members: ids.length, value: theirs.length, citations: theirs.reduce(function (n, x) { return n + (x.cited_by || 0); }, 0) };
      }).sort(function (a, b) { return b.value - a.value || b.members - a.members || a.label.localeCompare(b.label); });
      var comms = Object.keys(db.communities).filter(function (k) { return seesCommunity(db.communities[k], me()); }).map(function (k) {
        var c = db.communities[k], chans = c.channels.map(function (ch) { return ch.id; });
        return { id: c.id, label: c.name, members: db.memberships.filter(function (x) { return x[0] === c.id; }).length, value: db.cmessages.filter(function (x) { return chans.indexOf(x.channel_id) !== -1; }).length };
      }).sort(function (a, b) { return b.value - a.value || b.members - a.members; }).slice(0, 6);
      return ok({
        scope: 'network',
        totals: { members: profiles.length, samples: profiles.filter(function (p) { return p.sample; }).length, institutions: Object.keys(db.institutions).length, labs: Object.keys(db.labs).length,
          communities: Object.keys(db.communities).length, papers: db.pubs.filter(function (x) { return db.profiles[x.profile_id]; }).length, datasets: db.datasets.length, posts: db.posts.length },
        papersByYear: span(db.pubs.filter(function (x) { return db.profiles[x.profile_id]; }), function () { return 1; }),
        institutions: insts,
        areas: tally([].concat.apply([], profiles.map(function (p) { return p.fields || []; }))).slice(0, 8),
        communities: comms
      });
    },

    /* Views ---------------------------------------------------------------- */
    /* A member asks a question, and researchers give their view on it: members with at least one publication on
       their profile, once on each question, and never on their own. Anyone can read both. On the hosted site the
       database keeps to the same rules (supabase/schema.sql).
       opts: scope ('waiting' for questions with no view yet, 'yours' for the member's own), topic (as a slug), q. */
    questions: function (opts) {
      opts = opts || {};
      var m = me(), list = questionsList().map(function (q) { return questionView(q, m); });
      if (opts.scope === 'waiting') list = list.filter(function (q) { return !q.count; });
      if (opts.scope === 'yours') list = m ? list.filter(function (q) { return q.mine; }) : [];
      if (opts.topic) list = list.filter(function (q) { return q.topicSlug === opts.topic; });
      if (opts.q) list = list.filter(function (q) { return matches([q.title, q.details, q.topic].join(' '), opts.q); });
      /* The most recently active first: a new question, or one that has just had a view. */
      return ok(list.sort(function (a, b) { return a.active < b.active ? 1 : a.active > b.active ? -1 : 0; }));
    },
    /* One question with its views, and whether the member can give one: reason is '' if they can, otherwise
       'visitor', 'asker', 'given' or 'unpublished'. */
    question: function (id) {
      var m = me(), q = questionsList().filter(function (x) { return x.id === id; })[0];
      if (!q) return ok(null);
      var v = questionView(q, m);
      v.answers = answersOf(q.id).map(function (x) { return answerView(x, q, m); });
      v.reason = !m ? 'visitor' : v.mine ? 'asker' : v.given ? 'given' : !canAnswer(m) ? 'unpublished' : '';
      /* Members who list the topic among their fields, who could be asked for theirs. */
      v.workers = !q.topic ? [] : Object.keys(db.profiles).map(function (k) { return db.profiles[k]; })
        .filter(function (p) { return p.id !== q.author_id && worksOn(p, q.topic) && canAnswer(p); })
        .map(function (p) { var x = lite(p); x.gave = v.answers.some(function (y) { return y.author.id === p.id; }); return x; })
        .sort(function (a, b) { return (a.gave === b.gave ? 0 : a.gave ? 1 : -1) || a.name.localeCompare(b.name); }).slice(0, 6);
      return ok(v);
    },
    /* The topics questions are in, with how many questions each has, and every topic a member could choose from. */
    questionTopics: function () {
      var count = {}, name = {};
      questionsList().forEach(function (q) { var k = CQ.slug(q.topic || ''); if (!k) return; count[k] = (count[k] || 0) + 1; name[k] = name[k] || q.topic; });
      var used = Object.keys(count).map(function (k) { return { name: name[k], slug: k, n: count[k] }; }).sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name); });
      return ok({ used: used, all: topicNames() });
    },
    canAnswer: function () { return ok(canAnswer(me())); },
    askQuestion: function (d) {
      var m = needMe(), row = questionRow(d);
      if (typeof row === 'string') return Promise.reject(new Error(row));
      var q = { id: CQ.uid('q'), author_id: m.id, title: row.title, details: row.details, topic: row.topic, created_at: new Date().toISOString(), edited_at: null };
      db.questions = db.questions || []; db.questions.push(q); save();
      return ok(q.id);
    },
    editQuestion: function (id, d) {
      var q = ownQuestion(id), row = questionRow(d);
      if (!q) return Promise.reject(new Error('That question is not yours to change.'));
      if (typeof row === 'string') return Promise.reject(new Error(row));
      if (q.title === row.title && q.details === row.details && q.topic === row.topic) return ok(true);
      q.title = row.title; q.details = row.details; q.topic = row.topic; q.edited_at = new Date().toISOString(); save();
      return ok(true);
    },
    /* Removing a question removes the views given on it too. */
    removeQuestion: function (id) {
      if (!ownQuestion(id)) return Promise.reject(new Error('That question is not yours to remove.'));
      db.questions = db.questions.filter(function (q) { return q.id !== id; });
      db.answers = (db.answers || []).filter(function (x) { return x.question_id !== id; });
      save(); return ok(true);
    },
    giveAnswer: function (questionId, body) {
      var m = needMe(), q = questionsList().filter(function (x) { return x.id === questionId; })[0], t = answerBody(body);
      if (!q) return Promise.reject(new Error('That question has been removed.'));
      if (q.author_id === m.id) return Promise.reject(new Error('This is your own question, so others give their view on it.'));
      if (!canAnswer(m)) return Promise.reject(new Error('Views come from members with at least one publication on their profile. Add your publications in Settings first.'));
      if (answersOf(q.id).some(function (x) { return x.author_id === m.id; })) return Promise.reject(new Error('You have already given your view on this question. You can edit it instead.'));
      if (t.error) return Promise.reject(new Error(t.error));
      db.answers = db.answers || [];
      db.answers.push({ id: CQ.uid('an'), question_id: q.id, author_id: m.id, body: t.body, created_at: new Date().toISOString(), edited_at: null });
      save(); return ok(true);
    },
    editAnswer: function (id, body) {
      var x = ownAnswer(id), t = answerBody(body);
      if (!x) return Promise.reject(new Error('That view is not yours to change.'));
      if (t.error) return Promise.reject(new Error(t.error));
      if (x.body === t.body) return ok(true);
      x.body = t.body; x.edited_at = new Date().toISOString(); save();
      return ok(true);
    },
    removeAnswer: function (id) {
      if (!ownAnswer(id)) return Promise.reject(new Error('That view is not yours to remove.'));
      db.answers = db.answers.filter(function (x) { return x.id !== id; });
      save(); return ok(true);
    },

    /* Search and the rest -------------------------------------------------- */
    search: function (q) {
      q = String(q || '').trim();
      if (!q) return ok({ people: [], institutions: [], labs: [], communities: [], posts: [], questions: [] });
      return Promise.all([store.people({ q: q }), store.institutions({ q: q }), store.communities(), store.labs({ q: q }), store.questions({ q: q })]).then(function (r) {
        return {
          people: r[0], institutions: r[1], labs: r[3], questions: r[4],
          communities: r[2].filter(function (c) { return matches([c.name, c.theme, c.description].join(' '), q); }),
          posts: db.posts.filter(function (p) { return matches(p.body + ' ' + (p.paper ? p.paper.title : ''), q); }).sort(byNewest).map(postView)
        };
      });
    },
    /* A member's own settings: whether to hear when Nearby is ready, and whether to have news by email. */
    newsEmails: function (value) {
      if (value !== undefined) { needMe(); setMine({ news_emails: !!value }); save(); }
      return ok(!!(mine() && mine().news_emails));
    },
    agreed: function () { var s = mine() || {}; return ok({ terms_version: s.terms_version || '', over_16: !!s.over_16 }); },
    nearbyNotify: function (value) {
      if (value !== undefined) { needMe(); setMine({ nearby_notify: !!value }); save(); }
      return ok(!!(mine() && mine().nearby_notify));
    }
  };

  CQ.store = store;
})();
