/* The Grove on Supabase: the hosted half of the data layer.

   js/store.js keeps one object in memory with everything the pages show, and every page reads from it.
   In local mode that object lives in the visitor's browser. In hosted mode this file fills it from the
   database when the site opens (a mirror), and after every change it sends the database exactly the rows
   that were added, changed or removed. What a member may change is decided by the database itself, by
   the rules in supabase/schema.sql, and not by anything in this file.

   It is switched on by mode: 'supabase' in js/config.js and does nothing otherwise. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var cfg = window.COLLOQUY_CONFIG || {};
  if (cfg.mode !== 'supabase') return;

  var sb = null, session = null, hooks = null, queue = Promise.resolve(), lastPull = 0, newest = '', own = false;
  /* live is the object the pages are reading from. shadow is what the database is known to hold, row by row.
     The two always come from the same reading of the database, which is what makes it safe to send only
     the difference between them. waiting counts changes that have been made on the page and not yet sent. */
  var live = null, shadow = {}, waiting = 0;
  /* What the project says about itself (the settings table). photos is where members' photos are kept once
     Cloudinary is connected: empty until then, and photos go to Supabase storage. */
  var site = { photos: '' };

  /* The tables, parents before children. cols says how each column travels:
       s text ('' when empty)      fk a link to another record (null in the database, '' in the browser)
       d a date, the same          t a moment in time          j anything structured
       n a number or nothing       b true or false
     ro: columns the database sets, read but never sent. parent: a link that removes this row when the row it
     points to is removed, so the browser does not ask for it to be removed a second time. */
  function vals(o) { return Object.keys(o || {}).map(function (k) { return o[k]; }); }
  function byId(rows) { var o = {}; rows.forEach(function (r) { o[r.id] = r; }); return o; }
  function pairs(a, b) { return { key: [a, b], cols: (function () { var c = {}; c[a] = 's'; c[b] = 's'; return c; })(), wrap: function (p) { var r = {}; r[a] = p[0]; r[b] = p[1]; return r; }, unwrap: function (r) { return [r[a], r[b]]; } }; }
  function table(name, cols, spec) { spec = spec || {}; spec.name = name; spec.cols = cols; spec.key = spec.key || ['id']; return spec; }
  function pairTable(name, a, b, field, parent) {
    var p = pairs(a, b);
    return table(name, p.cols, { key: p.key, parent: parent, rows: function (db) { return (db[field] || []).map(p.wrap); }, build: function (db, rows) { db[field] = rows.map(p.unwrap); } });
  }
  var T = [
    table('institutions', { id: 's', name: 's', short: 's', city: 's', country: 's', type: 's', website: 's', ror: 's', brand: 's', brand_fg: 's', groups: 'j', added_by: 'fk' },
      { rows: function (db) { return vals(db.institutions); }, build: function (db, rows) { db.institutions = byId(rows); } }),
    table('profiles', { id: 's', name: 's', title: 's', institution_id: 'fk', fields: 'j', bio: 's', orcid: 's', orcid_verified: 'b', scholar_url: 's', website: 's', openalex_id: 's', metrics: 'j', imported: 'j', cover: 's', cover_x: 'n', cover_y: 'n', sample: 'b', joined: 't' },
      { ro: ['orcid_verified', 'sample'], rows: function (db) { return vals(db.profiles); }, build: function (db, rows) { db.profiles = byId(rows); } }),
    /* A member's own settings and what they agreed to when they joined. The database writes the times itself. */
    table('member_settings', { profile_id: 's', nearby_notify: 'b', news_emails: 'b', terms_version: 's', over_16: 'b' }, { key: ['profile_id'], mine: true, parent: ['profile_id', 'profiles'],
      rows: function (db) { var s = db.meId && db.memberSettings ? db.memberSettings[db.meId] : null; return s ? [{ profile_id: db.meId, nearby_notify: !!s.nearby_notify, news_emails: !!s.news_emails, terms_version: s.terms_version || '', over_16: !!s.over_16 }] : []; },
      build: function (db, rows) {
        var r = rows.filter(function (x) { return x.profile_id === db.meId; })[0];
        db.memberSettings = {};
        if (r) db.memberSettings[db.meId] = { nearby_notify: !!r.nearby_notify, news_emails: !!r.news_emails, terms_version: r.terms_version || '', over_16: !!r.over_16 };
      } }),
    pairTable('follows', 'follower_id', 'followed_id', 'follows'),
    table('publications', { id: 's', profile_id: 's', title: 's', authors: 's', venue: 's', year: 'n', cited_by: 'n', doi: 's', url: 's', source: 's', retracted: 'b' },
      { ro: ['retracted'], parent: ['profile_id', 'profiles'], rows: function (db) { return db.pubs; }, build: function (db, rows) { db.pubs = rows; } }),
    /* A member's work experience. start and end are the first day of a month; a role with no end is one held now. */
    table('experience', { id: 's', profile_id: 's', role: 's', organisation: 's', institution_id: 'fk', place: 's', start: 'd', end: 'd', about: 's', created_at: 't' },
      { parent: ['profile_id', 'profiles'], rows: function (db) { return db.experience || []; }, build: function (db, rows) { db.experience = rows; } }),
    table('labs', { id: 's', kind: 's', name: 's', institution_id: 'fk', brand: 's', brand_fg: 's', focus: 's', about: 's', website: 's', lead_id: 'fk', sample: 'b', added_by: 'fk', created_at: 't' },
      { ro: ['sample'], rows: function (db) { return vals(db.labs); }, build: function (db, rows) { db.labs = byId(rows); } }),
    pairTable('lab_members', 'lab_id', 'profile_id', 'labMembers', ['lab_id', 'labs']),
    table('posts', { id: 's', author_id: 's', kind: 's', body: 's', paper: 'j', created_at: 't' },
      { rows: function (db) { return db.posts; }, build: function (db, rows) { rows.forEach(function (r) { r.likes = []; }); db.posts = rows; } }),
    table('post_likes', { post_id: 's', profile_id: 's' }, { key: ['post_id', 'profile_id'], parent: ['post_id', 'posts'],
      rows: function (db) { var out = []; db.posts.forEach(function (p) { (p.likes || []).forEach(function (who) { out.push({ post_id: p.id, profile_id: who }); }); }); return out; },
      build: function (db, rows) { var posts = byId(db.posts); rows.forEach(function (r) { if (posts[r.post_id]) posts[r.post_id].likes.push(r.profile_id); }); } }),
    table('comments', { id: 's', post_id: 's', author_id: 's', body: 's', created_at: 't' }, { parent: ['post_id', 'posts'], rows: function (db) { return db.comments; }, build: function (db, rows) { db.comments = rows; } }),
    table('communities', { id: 's', name: 's', theme: 's', description: 's', created_by: 'fk', institution_id: 'fk', department: 's', private: 'b' },
      { rows: function (db) { return vals(db.communities); }, build: function (db, rows) { rows.forEach(function (r) { r.channels = []; }); db.communities = byId(rows); } }),
    table('channels', { id: 's', community_id: 's', name: 's', topic: 's', position: 'n' }, { parent: ['community_id', 'communities'],
      rows: function (db) { var out = []; vals(db.communities).forEach(function (c) { (c.channels || []).forEach(function (ch, i) { out.push({ id: ch.id, community_id: c.id, name: ch.name, topic: ch.topic, position: i }); }); }); return out; },
      build: function (db, rows) { rows.sort(function (a, b) { return a.position - b.position; }).forEach(function (r) { var c = db.communities[r.community_id]; if (c) c.channels.push({ id: r.id, name: r.name, topic: r.topic }); }); } }),
    pairTable('memberships', 'community_id', 'profile_id', 'memberships', ['community_id', 'communities']),
    /* Requests to join a private community. Only the person asking and whoever started the community can see one. */
    table('community_requests', { community_id: 's', profile_id: 's', created_at: 't' }, { key: ['community_id', 'profile_id'], mine: true, parent: ['community_id', 'communities'],
      rows: function (db) { return db.requests || []; }, build: function (db, rows) { db.requests = rows; } }),
    table('channel_messages', { id: 's', channel_id: 's', author_id: 's', body: 's', created_at: 't' }, { parent: ['channel_id', 'channels'], live: true, rows: function (db) { return db.cmessages; }, build: function (db, rows) { db.cmessages = rows; } }),
    table('conversations', { id: 's', a: 's', b: 's' }, { mine: true, live: true, rows: function (db) { return db.conversations; }, build: function (db, rows) { db.conversations = rows; } }),
    table('direct_messages', { id: 's', conversation_id: 's', sender_id: 's', body: 's', created_at: 't', read_at: 't' }, { mine: true, live: true, parent: ['conversation_id', 'conversations'], rows: function (db) { return db.dms; }, build: function (db, rows) { db.dms = rows; } }),
    /* The outside sources, and what they fill. The pages read these and never write them: the function called
       sources does (SETUP.md, Sources). source, source_key and fetched_at on an entry are its doing too. */
    table('sources', { id: 's', name: 's', url: 's', credit: 's', fills: 's', enabled: 'b', ok_at: 't', rows: 'n', note: 's' }, { rows: function (db) { return db.sources; }, build: function (db, rows) { db.sources = rows; } }),
    table('preprints', { id: 's', subject: 's', title: 's', authors: 's', summary: 's', category: 's', posted: 'd', url: 's', source: 'fk' }, { rows: function (db) { return db.preprints; }, build: function (db, rows) { db.preprints = rows; } }),
    /* News on the Feed, which the function called news keeps current (SETUP.md, News on the Feed). */
    table('news', { id: 's', title: 's', summary: 's', url: 's', posted: 'd', publisher: 's', institution_id: 'fk', source: 'fk' }, { rows: function (db) { return db.news; }, build: function (db, rows) { db.news = rows; } }),
    table('conferences', { id: 's', name: 's', full: 's', field: 's', start: 'd', end: 'd', place: 's', url: 's', deadline: 's', due: 'd', checked: 'd', added_by: 'fk', source: 'fk', source_key: 's', fetched_at: 't' }, { ro: ['source', 'source_key', 'fetched_at'], rows: function (db) { return db.conferences; }, build: function (db, rows) { db.conferences = rows; } }),
    pairTable('conference_attendees', 'conference_id', 'profile_id', 'attending', ['conference_id', 'conferences']),
    table('opportunities', { id: 's', kind: 's', area: 's', owner_id: 'fk', title: 's', funder: 's', about: 's', detail: 's', place: 's', closes: 'd', start: 'd', end: 'd', url: 's', checked: 'd', created_at: 't', source: 'fk', source_key: 's', fetched_at: 't' },
      { ro: ['checked', 'source', 'source_key', 'fetched_at'], rows: function (db) { return db.opps; }, build: function (db, rows) { db.opps = rows; } }),
    pairTable('opportunity_interest', 'opportunity_id', 'profile_id', 'oppUsers', ['opportunity_id', 'opportunities']),
    table('datasets', { id: 's', owner_id: 's', kind: 's', title: 's', about: 's', format: 's', size: 's', licence: 's', year: 'n', url: 's', created_at: 't', source: 'fk', source_key: 's', fetched_at: 't' }, { ro: ['source', 'source_key', 'fetched_at'], rows: function (db) { return db.datasets; }, build: function (db, rows) { db.datasets = rows; } }),
    pairTable('dataset_users', 'dataset_id', 'profile_id', 'datasetUsers', ['dataset_id', 'datasets']),
    /* Events that members post. Those The Grove lists itself are in js/events.js and not in the database. */
    table('events', { id: 's', owner_id: 's', title: 's', host: 's', kind: 's', field: 's', start: 'd', end: 'd', time: 's', place: 's', attend: 's', about: 's', url: 's', created_at: 't' },
      { parent: ['owner_id', 'profiles'], rows: function (db) { return db.events || []; }, build: function (db, rows) { db.events = rows; } }),
    /* Views: questions from members, and the views researchers give on them, kept in answers. edited_at is written by
       the database when either is changed. */
    table('questions', { id: 's', author_id: 's', title: 's', details: 's', topic: 's', created_at: 't', edited_at: 't' },
      { ro: ['edited_at'], optional: true, parent: ['author_id', 'profiles'], rows: function (db) { return db.questions || []; }, build: function (db, rows) { db.questions = rows; } }),
    table('answers', { id: 's', question_id: 's', author_id: 's', body: 's', created_at: 't', edited_at: 't' },
      { ro: ['edited_at'], optional: true, parent: ['question_id', 'questions'], rows: function (db) { return db.answers || []; }, build: function (db, rows) { db.answers = rows; } })
  ];
  function byName(n) { return T.filter(function (t) { return t.name === n; })[0]; }

  /* A value as the database keeps it, and as the pages expect it. */
  function out(kind, v) {
    if (kind === 'fk' || kind === 'd' || kind === 't') return v ? v : null;
    if (kind === 'j') return v === undefined ? null : v;
    if (kind === 'n') return v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v);
    if (kind === 'b') return !!v;
    return v === null || v === undefined ? '' : String(v);
  }
  function back(kind, v) {
    if (kind === 'fk' || kind === 'd') return v || '';
    if (kind === 't') return v ? new Date(v).toISOString() : null;
    if (kind === 'b') return !!v;
    if (kind === 's') return v === null || v === undefined ? '' : v;
    return v === undefined ? null : v;
  }
  function sendable(t) { return Object.keys(t.cols).filter(function (c) { return !(t.ro && t.ro.indexOf(c) !== -1); }); }
  function encode(t, obj) { var r = {}; sendable(t).forEach(function (c) { r[c] = out(t.cols[c], obj[c]); }); return r; }
  function decode(t, row) { var o = {}; Object.keys(t.cols).forEach(function (c) { o[c] = back(t.cols[c], row[c]); }); return o; }
  function keyOf(t, row) { return t.key.map(function (k) { return row[k]; }).join('\u0001'); }
  function index(t, list) { var m = {}; list.forEach(function (o) { var r = encode(t, o); m[keyOf(t, r)] = r; }); return m; }

  /* Errors the pages can show as they are. */
  function fail(e, what) {
    var m = e && e.message ? String(e.message) : '', code = e && (e.code || e.status);
    var text = /Failed to fetch|NetworkError|Load failed|network|abort/i.test(m) ? 'The Grove could not be reached. Check your connection and try again.' :
      code === '42501' || /row-level security|permission denied/i.test(m) ? 'That is not yours to change.' :
      code === '23514' ? 'That is longer than The Grove can keep. Shorten it and try again.' :
      code === '23505' ? 'That is already there.' :
      (what || 'That could not be saved.') + (m ? ' (' + m + ')' : '');
    var err = new Error(text); err.colloquy = true; err.cause = e; return err;
  }
  function run(q, what) { return q.then(function (r) { if (r.error) throw fail(r.error, what); return r.data; }, function (e) { throw fail(e, what); }); }

  /* Reading: every row of a table. The API gives so many rows in one answer and no more (a thousand, unless
     the project's settings say otherwise), so the first answer also says how many rows there are, and the
     rest are asked for until all of them have arrived. */
  function readAll(t, filter) {
    var cols = Object.keys(t.cols).map(function (c) { return '"' + c + '"'; }).join(','), all = [], size = 1000, total = null;
    function page(from) {
      var q = sb.from(t.name).select(cols, from ? undefined : { count: 'exact' });
      if (filter) q = filter(q);
      t.key.forEach(function (k) { q = q.order(k); });
      return q.range(from, from + size - 1).then(function (r) {
        /* A table added after the site first went up (optional) that the project does not have yet, or that the
           database's web interface has not picked up yet, is left empty rather than stopping the whole site. */
        if (r.error && t.optional && /^(PGRST205|42P01)$/.test(String(r.error.code || ''))) { if (window.console) console.warn('The Grove: ' + t.name + ' is not on the project yet, so it is left empty.'); return all; }
        if (r.error) throw fail(r.error, 'The Grove could not be loaded.');
        var rows = r.data || [];
        if (!from && typeof r.count === 'number') total = r.count;
        all = all.concat(rows);
        var more = rows.length > 0 && (total === null ? rows.length === size : all.length < total);
        return more ? page(all.length) : all;
      }, function (e) { throw fail(e, 'The Grove could not be loaded.'); });
    }
    return page(0);
  }
  function emptyDb() {
    return { version: 2, meId: null, profiles: {}, pubs: [], experience: [], institutions: {}, follows: [], posts: [], comments: [], communities: {}, memberships: [], requests: [], cmessages: [], conversations: [], dms: [],
      conferences: [], attending: [], labs: {}, labMembers: [], datasets: [], datasetUsers: [], opps: [], oppUsers: [], events: [], memberSettings: {}, sources: [], preprints: [], news: [],
      questions: [], answers: [] };
  }
  function note(rows) { rows.forEach(function (r) { if (r.created_at && r.created_at > newest) newest = r.created_at; }); }
  /* Everything: the public tables for anyone, and for a member their own conversations and settings as well. */
  function pull() {
    var signedIn = !!session;
    /* Which profile belongs to whoever signed in: the one tied to their account, if they have made one. */
    var mine = signedIn ? run(sb.from('profiles').select('id').eq('user_id', session.user.id).maybeSingle(), 'The Grove could not be loaded.').then(function (row) { return row ? row.id : null; }) : Promise.resolve(null);
    /* The project's settings. A project set up before there were any simply has none. */
    var settings = sb.from('settings').select('key,value').then(function (r) {
      var out = {}; if (!r.error) (r.data || []).forEach(function (row) { out[row.key] = row.value; });
      return out;
    }, function () { return {}; });
    return Promise.all([mine, settings].concat(T.map(function (t) { return t.mine && !signedIn ? Promise.resolve([]) : readAll(t); }))).then(function (r) {
      var db = emptyDb(), fresh = {};
      db.meId = r[0] || null;
      T.forEach(function (t, i) {
        var rows = r[i + 2].map(function (row) { return decode(t, row); });
        if (t.live) note(rows);
        t.build(db, rows);
      });
      if (db.meId && db.profiles[db.meId] && session.user.email) db.profiles[db.meId].email = session.user.email;
      T.forEach(function (t) { fresh[t.name] = index(t, t.rows(db)); });
      return { db: db, shadow: fresh, site: { photos: CLOUD.test(String(r[1].photos_base || '')) ? r[1].photos_base : '' } };
    });
  }
  /* Put a reading of the database in place, for the pages and for the next comparison together. */
  function commit(x) { live = x.db; shadow = x.shadow; site = x.site || site; lastPull = Date.now(); if (hooks) hooks.set(x.db); return x.db; }

  /* Photos. An address counts as a member's photo only if it is in one of the two places The Grove keeps them:
     the project's own storage, or its Cloudinary account under colloquy/covers/<the account>. */
  var CLOUD = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/$/;
  function inStorage(url) { return url.indexOf(cfg.supabaseUrl.replace(/\/$/, '') + '/storage/v1/object/public/covers/') === 0; }
  function atCloudinary(url, account) {
    if (!site.photos || url.indexOf(site.photos) !== 0) return false;
    var m = /^v\d+\/colloquy\/covers\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp)$/.exec(url.slice(site.photos.length));
    return !!m && (!account || m[1] === account);
  }
  /* The photos function on the project: it checks who is asking and keeps or removes that member's one photo
     at Cloudinary. What it says when it refuses is written to be shown as it is. */
  function photosCall(method, body, what) {
    return sb.functions.invoke('photos', { method: method, body: body }).then(function (r) {
      if (!r.error) return r.data || {};
      var answer = r.error.context;
      if (r.error.name === 'FunctionsHttpError' && answer && typeof answer.json === 'function') {
        return answer.json().then(function (d) { return d && d.error ? String(d.error) : what; }, function () { return what; }).then(function (said) { throw fail({ message: '' }, said); });
      }
      throw fail({ message: 'network' }, what);
    }, function (e) { throw fail(e, what); });
  }

  /* Writing: compare what the pages now hold with what the database is known to hold, and send the difference. */
  function push(db) {
    var adds = [], changes = [], removes = [], next = {}, gone = {};
    T.forEach(function (t) {
      var now = index(t, t.rows(db)), was = shadow[t.name] || {};
      next[t.name] = now;
      var add = Object.keys(now).filter(function (k) { return !was[k]; }).map(function (k) { return now[k]; });
      if (add.length) adds.push({ t: t, rows: add });
      Object.keys(now).forEach(function (k) {
        if (!was[k]) return;
        var patch = {}, any = false;
        sendable(t).forEach(function (c) { if (JSON.stringify(now[k][c]) !== JSON.stringify(was[k][c])) { patch[c] = now[k][c]; any = true; } });
        if (any) changes.push({ t: t, row: now[k], patch: patch });
      });
      var del = Object.keys(was).filter(function (k) { return !now[k]; }).map(function (k) { return was[k]; });
      if (del.length) removes.push({ t: t, rows: del });
    });
    if (!adds.length && !changes.length && !removes.length) return Promise.resolve();
    /* Parents are removed first; a row that goes with its parent is not asked for again. */
    removes.forEach(function (x) { gone[x.t.name] = {}; x.rows.forEach(function (r) { gone[x.t.name][keyOf(x.t, r)] = true; }); });
    removes.forEach(function (x) { if (x.t.parent) x.rows = x.rows.filter(function (r) { return !(gone[x.t.parent[1]] || {})[r[x.t.parent[0]]]; }); });
    var jobs = [];
    adds.forEach(function (x) { chunks(x.rows, 400).forEach(function (part) {
      jobs.push(function () { return run(sb.from(x.t.name).insert(part.map(function (r) { return stripNulls(x.t, r); }), { defaultToNull: false })); });
    }); });
    changes.forEach(function (x) { jobs.push(function () { return run(match(sb.from(x.t.name).update(x.patch), x.t, x.row)); }); });
    removes.forEach(function (x) {
      if (!x.rows.length) return;
      if (x.t.key.length === 1) chunks(x.rows, 100).forEach(function (part) { jobs.push(function () { return run(sb.from(x.t.name).delete().in(x.t.key[0], part.map(function (r) { return r[x.t.key[0]]; }))); }); });
      else x.rows.forEach(function (r) { jobs.push(function () { return run(match(sb.from(x.t.name).delete(), x.t, r)); }); });
    });
    return jobs.reduce(function (p, job) { return p.then(job); }, Promise.resolve()).then(function () { shadow = next; }, function (e) {
      /* Something was refused or lost on the way. Take the database's word for what is there now, then say so. */
      return pull().then(function (x) { commit(x); window.setTimeout(function () { hooks.emit('remote'); }, 0); }, function () { /* offline: the next load will put it right */ }).then(function () { throw e; });
    });
  }
  /* A moment in time left empty is left out, so that the database fills in its own. */
  function stripNulls(t, r) { var o = {}; Object.keys(r).forEach(function (c) { if (!(t.cols[c] === 't' && r[c] === null && c !== 'read_at')) o[c] = r[c]; }); return o; }
  function chunks(list, n) { var out = [], i; for (i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; }
  function match(q, t, row) { t.key.forEach(function (k) { q = q.eq(k, row[k]); }); return q; }
  function inTurn(job) { var p = queue.then(job, job); queue = p.then(function () {}, function () {}); return p; }

  /* New messages, asked for a little at a time while the page is open, so that a conversation moves without
     the whole of The Grove being fetched again. */
  function poll(db) {
    if (document.hidden || !sb) return Promise.resolve(false);
    /* Two minutes of overlap, because the time on a message comes from the device that sent it. */
    var since = new Date((newest ? Date.parse(newest) : Date.now()) - 120000).toISOString();
    var tables = T.filter(function (t) { return t.live && (session || !t.mine); });
    return Promise.all(tables.map(function (t) {
      return t.name === 'conversations' ? readAll(t) : readAll(t, function (q) { return q.gt('created_at', since); });
    })).then(function (r) {
      var changed = false;
      tables.forEach(function (t, i) {
        var have = shadow[t.name] || (shadow[t.name] = {}), list = t.rows(db);
        r[i].map(function (row) { return decode(t, row); }).forEach(function (o) {
          var row = encode(t, o), k = keyOf(t, row);
          if (have[k]) return;
          have[k] = row; list.push(o); changed = true;
        });
        note(list);
      });
      return changed;
    }, function () { return false; });
  }

  /* No request waits for ever. One that has had no answer in twenty seconds is given up (two minutes for a
     photo on its way up), so that a lost connection is reported and never leaves the page waiting. */
  function patientFetch(input, init) {
    init = init || {};
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var upload = /\/storage\/v1\/object\/|\/functions\/v1\/photos/.test(url) && /^(POST|PUT)$/i.test(init.method || '');
    var ctl = new AbortController(), outer = init.signal;
    var timer = window.setTimeout(function () { ctl.abort(); }, upload ? 120000 : 20000);
    if (outer) { if (outer.aborted) ctl.abort(); else outer.addEventListener('abort', function () { ctl.abort(); }, { once: true }); }
    return window.fetch(input, Object.assign({}, init, { signal: ctl.signal })).then(function (r) { window.clearTimeout(timer); return r; }, function (e) { window.clearTimeout(timer); throw e; });
  }

  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (window.supabase && window.supabase.createClient) return res();
      var s = document.createElement('script'); s.src = src; s.onload = function () { res(); }; s.onerror = function () { rej(new Error('The connection to The Grove could not be started.')); };
      document.head.appendChild(s);
    });
  }
  function siteUrl() { return window.location.origin + window.location.pathname; }
  /* What is known about whoever signed in, before they have a profile: their email, or the ORCID iD that
     orcid.org vouched for. */
  function who() {
    if (!session) return null;
    var u = session.user, orcid = '', name = '';
    (u.identities || []).forEach(function (i) {
      if (cfg.orcidProvider && i.provider === cfg.orcidProvider) { var d = i.identity_data || {}; orcid = String(d.sub || d.provider_id || i.id || '').toUpperCase(); name = d.name || d.full_name || [d.given_name, d.family_name].filter(Boolean).join(' ') || ''; }
    });
    if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid)) orcid = '';
    return { email: u.email || '', orcid: orcid, name: name };
  }

  CQ.backend = {
    /* Start: the library, whoever is already signed in on this device, then everything else. */
    init: function (h) {
      hooks = h;
      if (!cfg.supabaseUrl || !cfg.supabaseKey) return Promise.reject(new Error('The Grove is not connected yet: js/config.js needs the address and the key of the Supabase project.'));
      return loadScript('js/vendor/supabase.js?v=2.120.0').then(function () {
        sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'colloquy.auth' }, global: { fetch: patientFetch } });
        /* A sign in that was refused at orcid.org or expired comes back as a note in the address. */
        var note = /error_description=([^&]+)/.exec(window.location.hash + '&' + window.location.search.slice(1));
        if (note) { CQ.backend.problem = decodeURIComponent(note[1].replace(/\+/g, ' ')); try { window.history.replaceState(null, '', siteUrl()); } catch (e) { /* the address stays as it is */ } }
        return sb.auth.getSession();
      }).then(function (r) {
        session = r && r.data ? r.data.session : null;
        sb.auth.onAuthStateChange(function (event, s) {
          var before = session && session.user.id, after = s && s.user.id;
          session = s;
          /* Signed in or out in another tab: fetch again as the new person. Not from inside this callback. */
          if (before !== after && event !== 'INITIAL_SESSION' && !own) window.setTimeout(function () { CQ.backend.reload(true).then(function () { hooks.emit('auth'); hooks.emit('remote'); }); }, 0);
        });
        return pull();
      }).then(function (x) {
        var db = commit(x);
        window.setInterval(function () { inTurn(function () { return poll(live); }).then(function (changed) { if (changed) hooks.emit('remote'); }); }, 20000);
        document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - lastPull > 300000) CQ.backend.reload().then(function () { hooks.emit('remote'); }); });
        return db;
      });
    },
    /* Read everything again. A reading that arrives while a change is still waiting to be sent is set aside,
       because the page already holds something newer than it. After signing in or out it is always used. */
    reload: function (always) { return inTurn(function () { return pull().then(function (x) { return waiting && !always ? live : commit(x); }); }); },
    /* Moving from page to page fetches everything again if what is held is more than a minute old, so that
       other people's posts and changes appear without the page being reloaded. */
    freshen: function () {
      if (Date.now() - lastPull < 60000 || document.hidden) return;
      lastPull = Date.now();
      CQ.backend.reload().then(function () { hooks.emit('remote'); }, function () { /* offline: what is held stays */ });
    },
    push: function (db) {
      waiting++;
      function done() { waiting--; }
      var p = inTurn(function () {
        /* The page was read afresh after this change was made (someone signed in or out, or an earlier change was refused). */
        if (db !== live) throw fail({ message: '' }, 'That could not be saved because the page had just been refreshed. Try again.');
        return push(db);
      });
      p.then(done, done);
      return p;
    },
    who: who,
    signedIn: function () { return !!session; },

    /* Email: a short code is sent, and typing it in signs the person in. The link in the same email does too. */
    /* While The Grove takes no new members (CQ.JOINING_OPEN), a code goes only to an address that has an account. */
    sendCode: function (email) {
      return run(sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: CQ.JOINING_OPEN === true, emailRedirectTo: siteUrl() } }), 'The email could not be sent.').catch(function (e) {
        var c = e.cause || {}, m = c.message || '', code = c.code || '';
        if (code === 'otp_disabled' || code === 'signup_disabled' || /signups? not allowed|sign ?ups? (are )?disabled/i.test(m)) throw fail({ message: '' }, 'There is no account for that address. The Grove is in pre-launch and is not taking new members yet.');
        /* Until the project sends through its own mail provider, Supabase sends only to the project's own team. */
        if (code === 'email_address_not_authorized' || /not authorized/i.test(m)) throw fail({ message: '' }, 'The Grove cannot send email to that address yet. Its email is still being set up.');
        if (code === 'email_address_invalid') throw fail({ message: '' }, 'That address was not accepted. Check it and try again.');
        if (code === 'over_email_send_rate_limit' || /email rate limit/i.test(m)) throw fail({ message: '' }, 'The Grove has sent as many emails as it can for now. Try again in an hour.');
        if (/rate limit|only request this after|security purposes/i.test(m)) throw fail({ message: '' }, 'Too many emails have been asked for just now. Wait a minute and try again.');
        throw e;
      });
    },
    verifyCode: function (email, code) {
      own = true;
      return sb.auth.verifyOtp({ email: email, token: String(code).replace(/\s+/g, ''), type: 'email' }).then(function (r) {
        if (r.error) throw fail({ message: '' }, /expired|invalid/i.test(r.error.message || '') ? 'That code is not right or has expired. Check it, or ask for a new one.' : 'The code could not be checked.');
        session = r.data.session;
        return CQ.backend.reload(true);
      }).then(function (db) { own = false; return db; }, function (e) { own = false; throw e; });
    },
    /* ORCID: the browser goes to orcid.org and comes back signed in. */
    signInWithOrcid: function () {
      if (!cfg.orcidProvider) return Promise.reject(fail({ message: '' }, 'Signing in with ORCID is not switched on.'));
      return run(sb.auth.signInWithOAuth({ provider: cfg.orcidProvider, options: { redirectTo: siteUrl(), scopes: 'openid' } }), 'orcid.org could not be reached.');
    },
    signOut: function () {
      own = true;
      function after() { session = null; return CQ.backend.reload(true).then(function (db) { own = false; return db; }, function (e) { own = false; throw e; }); }
      return sb.auth.signOut().then(after, after);
    },
    /* Removing an account. The photos in the member's folder go first, while they can still be reached as that
       member, then the account, which takes the profile and everything attached to it. If the photo on the
       profile cannot be removed, nothing is removed, so that it is never left behind where anyone can open it. */
    deleteAccount: function () {
      own = true;
      var folder = session ? session.user.id : '', me = live && live.meId ? live.profiles[live.meId] : null;
      var cover = me && me.cover ? String(me.cover) : '', shown = !!(cover && inStorage(cover));
      function stop() { return fail({ message: '' }, 'Your photo could not be removed, so your account has been left as it is. Try again in a moment.'); }
      /* The photo at Cloudinary, when photos are kept there. */
      function elsewhere() {
        if (!site.photos || !folder) return Promise.resolve();
        return photosCall('DELETE', undefined, '').then(function () {}, function () { if (atCloudinary(cover)) throw stop(); });
      }
      /* The files in the member's folder, or null if the folder could not be read. */
      function held() {
        return sb.storage.from('covers').list(folder, { limit: 100 }).then(function (r) {
          return r.error ? null : (r.data || []).filter(function (f) { return f && f.name; }).map(function (f) { return folder + '/' + f.name; });
        }, function () { return null; });
      }
      function stored() {
        if (!folder) return Promise.resolve();
        return held().then(function (names) {
          if (names === null) { if (shown) throw stop(); return null; }
          if (!names.length) return null;
          /* Removed, then looked at again: the account goes only once the folder is seen to be empty. */
          return sb.storage.from('covers').remove(names).then(held, held).then(function (still) { if (still === null || still.length) throw stop(); });
        });
      }
      return elsewhere().then(stored).then(function () { return run(sb.rpc('delete_account'), 'The account could not be removed.'); })
        .then(function () { return sb.auth.signOut({ scope: 'local' }); })
        .then(function () { session = null; return CQ.backend.reload(true); }).then(function (db) { own = false; return db; }, function (e) { own = false; throw e; });
    },

    /* The photo across the top of a profile. With Cloudinary connected it goes there, through the photos
       function. Otherwise it goes to the project's own file storage, in the folder that belongs to the member. */
    uploadCover: function (dataUrl) {
      if (!session) return Promise.reject(fail({ message: '' }, 'Sign in first.'));
      var m = /^data:(image\/(jpeg|png|webp));base64,(.+)$/.exec(dataUrl), bin = atob(m[3]), bytes = new Uint8Array(bin.length), i;
      for (i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      if (site.photos) {
        return photosCall('POST', new Blob([bytes], { type: m[1] }), 'The photo could not be kept.').then(function (d) {
          var url = String(d.url || '');
          if (!atCloudinary(url, session.user.id)) throw fail({ message: '' }, 'The photo could not be kept.');
          return url;
        });
      }
      var path = session.user.id + '/cover-' + Date.now().toString(36) + '.' + (m[2] === 'jpeg' ? 'jpg' : m[2]);
      return run(sb.storage.from('covers').upload(path, new Blob([bytes], { type: m[1] }), { contentType: m[1], cacheControl: '31536000', upsert: false }), 'The photo could not be kept.')
        .then(function () { return sb.storage.from('covers').getPublicUrl(path).data.publicUrl; });
    },
    /* Removes the file behind an address that a profile no longer uses. replacedBy is the address that took its
       place, if one did. */
    removeCover: function (url, replacedBy) {
      url = String(url || '');
      if (!session) return Promise.resolve();
      if (atCloudinary(url)) {
        /* A member has one photo at Cloudinary, so a new one there has already taken the place of the old one. */
        if (!atCloudinary(url, session.user.id) || (replacedBy && atCloudinary(String(replacedBy)))) return Promise.resolve();
        return photosCall('DELETE', undefined, '').then(function () {}, function () { /* the file stays; the profile no longer points to it */ });
      }
      var at = inStorage(url) ? url.split('/storage/v1/object/public/covers/')[1] : '';
      if (!at || at.indexOf(session.user.id + '/') !== 0) return Promise.resolve();
      return sb.storage.from('covers').remove([decodeURIComponent(at)]).then(function () {}, function () { /* the file stays; the profile no longer points to it */ });
    },
    /* Whether an address is one of The Grove's own cover photos, so that nothing else is ever shown as one. */
    isCover: function (url) { url = String(url || ''); return !/["'<>\s]/.test(url) && (inStorage(url) || atCloudinary(url)); },
    /* Where new photos go: 'cloudinary' once it is connected, the project's own storage until then. */
    photosAt: function () { return site.photos ? 'cloudinary' : 'storage'; },
    /* Asks the sources function to look something up in an outside source, for a page that wants it now. */
    find: function (what, q) {
      var sorry = 'That could not be looked up just now. Try again in a moment.';
      return sb.functions.invoke('sources?find=' + encodeURIComponent(what) + '&q=' + encodeURIComponent(q), { method: 'GET' }).then(function (r) {
        if (!r.error) return r.data || {};
        var answer = r.error.context;
        if (r.error.name === 'FunctionsHttpError' && answer && typeof answer.json === 'function') {
          return answer.json().then(function (d) { return d && d.error ? String(d.error) : sorry; }, function () { return sorry; }).then(function (said) { throw fail({ message: '' }, said); });
        }
        throw fail({ message: 'network' }, sorry);
      });
    }
  };
})();
