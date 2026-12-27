/* The knowledge graph: every paper, preprint and dataset listed on The Grove, joined to the people, topics, venues and
   institutions that connect them. CQ.store.knowledge gives what it is drawn from; build turns that into points and
   lines, place lays them out, and mount draws them and answers the pointer and the keyboard.

   Analytics now opens on the research universe (js/universe.js), which puts the same outputs and members on a map of
   research in every field and uses build, kindLine and the order of the links from here. This graph is drawn in its
   place when the map cannot be loaded.

   What is drawn, and why:
   - Every output is a point: a paper on a member's profile or shared in a post, a preprint from arXiv, a dataset
     from Resources. Papers, preprints and datasets each have a colour; everything else is pale, and its
     shape says what it is (a circle for a person, a diamond for a topic, a square for a venue, a hexagon for an
     institution), so colour is never the only way to tell them apart.
   - A person, topic or venue is a point only where it joins two or more things. The rest are named when the output
     they belong to is chosen, so the picture shows how the work connects rather than every name on it.
   - Members are matched to the authors of members' papers by surname and first initial, and to the authors of
     preprints by full name only, because a stranger on arXiv who shares a surname and an initial is too likely. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = function (s) { return CQ.esc(s); };

  /* Words ----------------------------------------------------------------------------------- */
  function fold(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[‐-―]/g, '-'); }
  function plain(s) { return fold(s).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function clip(s, n) { s = String(s || ''); return s.length <= n ? s : s.slice(0, n - 1).replace(/[\s,;:.]+\S*$/, '') + '…'; }

  /* arXiv's subjects and categories in plain words. A category with no name of its own ('General mathematics',
     'Other statistics') is the subject itself, so an entry filed there is joined to the subject. Categories that
     share a name across archives ('Machine learning' in computer science and in statistics) are one topic, which
     belongs to both subjects. */
  var SUBJECTS = { cs: 'Computer science', econ: 'Economics', eess: 'Electrical engineering', math: 'Mathematics', physics: 'Physics', 'q-bio': 'Quantitative biology', 'q-fin': 'Quantitative finance', stat: 'Statistics' };
  var CATS = {};
  (function (lists) {
    Object.keys(lists).forEach(function (arch) {
      lists[arch].split('|').forEach(function (pair) { var at = pair.indexOf(' '); CATS[arch + '.' + pair.slice(0, at)] = pair.slice(at + 1); });
    });
  })({
    cs: 'AI Artificial intelligence|AR Hardware architecture|CC Computational complexity|CE Computational engineering, finance and science|CG Computational geometry|CL Computation and language|CR Cryptography and security|CV Computer vision and pattern recognition|CY Computers and society|DB Databases|DC Distributed, parallel and cluster computing|DL Digital libraries|DM Discrete mathematics|DS Data structures and algorithms|ET Emerging technologies|FL Formal languages and automata theory|GL |GR Graphics|GT Game theory|HC Human computer interaction|IR Information retrieval|IT Information theory|LG Machine learning|LO Logic in computer science|MA Multiagent systems|MM Multimedia|MS Mathematical software|NA Numerical analysis|NE Neural and evolutionary computing|NI Networking and internet architecture|OH |OS Operating systems|PF Performance|PL Programming languages|RO Robotics|SC Symbolic computation|SD Sound|SE Software engineering|SI Social and information networks|SY Systems and control',
    econ: 'EM Econometrics|GN |TH Theoretical economics',
    eess: 'AS Audio and speech processing|IV Image and video processing|SP Signal processing|SY Systems and control',
    math: 'AC Commutative algebra|AG Algebraic geometry|AP Analysis of PDEs|AT Algebraic topology|CA Classical analysis and ODEs|CO Combinatorics|CT Category theory|CV Complex variables|DG Differential geometry|DS Dynamical systems|FA Functional analysis|GM |GN General topology|GR Group theory|GT Geometric topology|HO History and overview of mathematics|IT Information theory|KT K-theory and homology|LO Logic|MG Metric geometry|MP Mathematical physics|NA Numerical analysis|NT Number theory|OA Operator algebras|OC Optimisation and control|PR Probability|QA Quantum algebra|RA Rings and algebras|RT Representation theory|SG Symplectic geometry|SP Spectral theory|ST Statistics theory',
    physics: 'acc-ph Accelerator physics|ao-ph Atmospheric and oceanic physics|app-ph Applied physics|atm-clus Atomic and molecular clusters|atom-ph Atomic physics|bio-ph Biological physics|chem-ph Chemical physics|class-ph Classical physics|comp-ph Computational physics|data-an Data analysis, statistics and probability|ed-ph Physics education|flu-dyn Fluid dynamics|gen-ph |geo-ph Geophysics|hist-ph History and philosophy of physics|ins-det Instrumentation and detectors|med-ph Medical physics|optics Optics|plasm-ph Plasma physics|pop-ph Popular physics|soc-ph Physics and society|space-ph Space physics',
    'q-bio': 'BM Biomolecules|CB Cell behaviour|GN Genomics|MN Molecular networks|NC Neurons and cognition|OT |PE Populations and evolution|QM Quantitative methods|SC Subcellular processes|TO Tissues and organs',
    'q-fin': 'CP Computational finance|EC Economics|GN |MF Mathematical finance|PM Portfolio management|PR Pricing of securities|RM Risk management|ST Statistical finance|TR Trading and market microstructure',
    stat: 'AP Applied statistics|CO Statistical computing|ME Statistical methodology|ML Machine learning|OT |TH Statistics theory'
  });
  /* The other archives of physics, which arXiv's listing of physics can carry, each as one topic. */
  var ARCHIVES = { 'astro-ph': 'Astrophysics', 'cond-mat': 'Condensed matter', 'gr-qc': 'General relativity and quantum cosmology', 'hep-ex': 'High energy physics', 'hep-lat': 'High energy physics',
    'hep-ph': 'High energy physics', 'hep-th': 'High energy physics', 'math-ph': 'Mathematical physics', nlin: 'Nonlinear sciences', 'nucl-ex': 'Nuclear physics', 'nucl-th': 'Nuclear physics', 'quant-ph': 'Quantum physics' };
  /* A category such as 'cs.LG' as { subject, name }; name is '' where the category is the subject itself. */
  function category(code, fallback) {
    code = String(code || '').trim();
    var arch = code.split('.')[0], subject = SUBJECTS[arch] || (ARCHIVES[arch] ? 'Physics' : '') || fallback || '';
    if (ARCHIVES[arch]) return { subject: subject, name: ARCHIVES[arch] };
    var name = CATS[code];
    return { subject: subject, name: name === undefined ? '' : name };
  }

  /* People's names ------------------------------------------------------------------------- */
  var SUFFIX = /^(jr|sr|ii|iii|iv|phd|md)\.?,?$/i;
  /* An author list as names: 'A. Okafor, C. Rivera and six others' gives two names and says there are more. */
  function namesIn(list) {
    var s = String(list || '').replace(/\bet al\.?/gi, ' and others').replace(/\s+/g, ' ').trim(), more = false;
    s = s.replace(/,?\s*(?:and|&)\s+(?:[a-z]+\s+|\d+\s+)?others?\.?\s*$/i, function () { more = true; return ''; });
    var names = s.split(/\s*(?:,|;|\s&\s|\sand\s)\s*/).map(function (x) { return x.replace(/^and\s+/i, '').trim(); }).filter(function (x) { return x && !/^others?$/i.test(x); });
    return { names: names, more: more };
  }
  /* Two keys for a name: surname and first initial ('marchetti s'), and the whole name where the first name is
     written out ('sofia marchetti'). */
  function keysOf(name) {
    var t = String(name || '').replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter(function (w) { return w && !SUFFIX.test(w); });
    if (!t.length) return { init: '', full: '' };
    var words = t.map(function (w) { return fold(w).replace(/[^a-z'-]/g, ''); }).filter(Boolean);
    if (!words.length) return { init: '', full: '' };
    var last = words[words.length - 1];
    if (words.length === 1) return { init: last, full: '' };
    var initials = /^([A-Za-z]\.?-?)+$/.test(t[0]) && t[0].replace(/[^A-Za-z]/g, '').length <= 3;
    return { init: last + ' ' + words[0].charAt(0), full: initials ? '' : words.join(' ') };
  }

  /* Building the graph ---------------------------------------------------------------------- */
  /* The kinds of point, in the order the key lists them. Outputs have colours; the rest are told apart by shape. */
  var KINDS = [
    { key: 'paper', label: 'Papers', one: 'Paper', output: true },
    { key: 'preprint', label: 'Preprints', one: 'Preprint', output: true },
    { key: 'dataset', label: 'Datasets', one: 'Dataset', output: true },
    { key: 'person', label: 'People', one: 'Person', shape: 'circle' },
    { key: 'topic', label: 'Topics', one: 'Topic', shape: 'diamond' },
    { key: 'venue', label: 'Venues', one: 'Venue', shape: 'square' },
    { key: 'place', label: 'Institutions and groups', one: 'Institution', shape: 'hexagon' }
  ];
  var KIND = {}; KINDS.forEach(function (k) { KIND[k.key] = k; });
  var NOT_VENUES = /^(|preprint|working paper|unpublished|in preparation|under review|submitted|manuscript|arxiv|ssrn|forthcoming|draft|report)$/;

  function build(src) {
    src = src || {};
    var nodes = [], byKey = {}, edges = [], edgeAt = {};
    var outputs = [], byOutput = {};
    function point(key, kind, label, extra) {
      var n = byKey[key];
      if (!n) {
        n = { key: key, kind: kind, label: label, links: [] };
        if (extra) Object.keys(extra).forEach(function (k) { n[k] = extra[k]; });
        byKey[key] = n;
      }
      return n;
    }

    /* Members, their universities and their groups. */
    var members = {}, byInit = {}, byFull = {}, institutions = {}, labs = {};
    (src.institutions || []).forEach(function (i) { institutions[i.id] = i; });
    (src.labs || []).forEach(function (l) { labs[l.id] = l; });
    (src.members || []).forEach(function (m) {
      members[m.id] = m;
      var k = keysOf(m.name);
      if (k.init) (byInit[k.init] = byInit[k.init] || []).push(m.id);
      if (k.full) (byFull[k.full] = byFull[k.full] || []).push(m.id);
    });
    function memberBy(name, strict) {
      var k = keysOf(name), hit = k.full && byFull[k.full];
      if (hit && hit.length === 1) return hit[0];
      if (strict) return '';
      hit = k.init && byInit[k.init];
      return hit && hit.length === 1 ? hit[0] : '';
    }

    /* Outputs. One that appears twice (a paper on two members' profiles, or a paper that is also a preprint) is one
       point: the same DOI, or the same title in the same year. */
    function sameAs(title, year, doi) {
      var keys = ['title:' + plain(title) + ':' + (year || '')];
      if (doi) keys.unshift('doi:' + fold(doi).replace(/^https?:\/\/(dx\.)?doi\.org\//, ''));
      return keys;
    }
    function output(kind, id, title, extra, same) {
      var o = null;
      (same || []).some(function (k) { o = byOutput[k] || null; return !!o; });
      if (!o) {
        o = { key: kind + ':' + id, kind: kind, id: id, title: String(title || '').trim() || 'Untitled', rel: [], authors: [], more: false, owners: [] };
        if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
        outputs.push(o);
        byOutput[o.key] = o;
      } else if (extra) Object.keys(extra).forEach(function (k) { if (o[k] === undefined || o[k] === '' || o[k] === null) o[k] = extra[k]; });
      (same || []).forEach(function (k) { if (!byOutput[k]) byOutput[k] = o; });
      return o;
    }
    /* rel: what joins an output to something: to whom ('m:' a member, 'a:' an author, 't:' a topic, 'v:' a venue),
       and the words for each end. */
    function relate(o, to, forOutput, forOther) {
      if (!o.rel.some(function (r) { return r.to === to && r.a === forOutput; })) o.rel.push({ to: to, a: forOutput, b: forOther });
    }
    function authorsOf(o, list, strict) {
      var parsed = namesIn(list);
      if (parsed.more) o.more = true;
      parsed.names.forEach(function (name) {
        if (o.authors.some(function (a) { return a.name === name; })) return;
        var m = memberBy(name, strict), k = keysOf(name), key = m ? 'm:' + m : (k.full || k.init) ? 'a:' + (k.full || k.init) : '';
        o.authors.push({ name: name, key: key });
        if (key) relate(o, key, 'Written by', 'Wrote');
      });
    }

    (src.papers || []).forEach(function (p) {
      var o = output('paper', p.id, p.title, { year: Number(p.year) || null, venue: String(p.venue || '').trim(), cited: Number(p.cited_by) || 0, url: p.url || (p.doi ? 'https://doi.org/' + String(p.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//, '') : ''),
        retracted: !!p.retracted, authorList: p.authors || '' }, sameAs(p.title, p.year, p.doi));
      if (o.kind !== 'paper') return;
      if (o.owners.indexOf(p.profile_id) === -1) o.owners.push(p.profile_id);
      authorsOf(o, p.authors, false);
      relate(o, 'm:' + p.profile_id, 'Written by', 'Wrote');   /* on a member's profile: theirs, whether or not the list names them */
    });
    (src.shared || []).forEach(function (s) {
      var o = output('paper', 'post:' + s.post_id, s.title, { year: Number(s.year) || null, venue: String(s.venue || '').trim(), url: s.url || '', fromFeed: true }, sameAs(s.title, s.year, ''));
      if (!o.rel.some(function (r) { return r.to === 'm:' + s.author_id; })) relate(o, 'm:' + s.author_id, 'Shared by', 'Shared');
    });
    (src.preprints || []).forEach(function (p) {
      var c = category(p.category, p.subject), o = output('preprint', p.id, p.title, { posted: p.posted || '', url: p.url || '', code: p.category || '', subject: c.subject || p.subject || '', topicName: c.name, summary: String(p.summary || '').slice(0, 600) },
        sameAs(p.title, String(p.posted || '').slice(0, 4), ''));
      if (o.kind === 'paper') { o.alsoPreprint = p.url || true; o.code = p.category; o.subject = c.subject || p.subject; o.topicName = c.name; }
      authorsOf(o, p.authors, true);
    });
    var hfCount = {};
    (src.datasets || []).forEach(function (d) {
      var hf = !d.owner_id && /^hf_/.test(String(d.source || '')), org = hf && /\//.test(d.title) ? String(d.title).split('/')[0] : '';
      var o = output('dataset', d.id, d.title, { year: Number(d.year) || null, url: d.url || '', about: d.about || '', format: d.format || '', licence: d.licence || '', what: d.kind || 'Dataset', size: d.size || '', hf: hf, org: org });
      if (d.owner_id) relate(o, 'm:' + d.owner_id, 'Shared by', 'Shared');
      if (hf) { relate(o, 'v:hugging face', 'Listed on', 'Lists'); if (org) { hfCount[org] = (hfCount[org] || 0) + 1; relate(o, 'v:hf:' + fold(org), 'Published by', 'Published'); } }
    });
    (src.datasetUsers || []).forEach(function (u) { var o = byOutput['dataset:' + u[0]]; if (o && members[u[1]]) relate(o, 'm:' + u[1], 'Used by', 'Uses'); });

    /* Venues and topics of the outputs. */
    var journals = {};
    (src.journals || []).forEach(function (j) { journals[plain(j.title)] = j; });
    outputs.forEach(function (o) {
      if (o.kind === 'paper' && !NOT_VENUES.test(plain(o.venue))) relate(o, 'v:' + plain(o.venue), 'Appeared in', 'Published');
      if (o.code || o.topicName !== undefined) {
        var t = o.topicName ? o.topicName : o.subject;
        if (t) relate(o, 't:' + plain(t), 'Filed under', 'Includes');
      }
    });

    /* How many outputs each name, topic and venue joins: what joins two or more is drawn. */
    var reach = {};
    outputs.forEach(function (o) { o.rel.forEach(function (r) { reach[r.to] = (reach[r.to] || 0) + 1; }); });
    var areaCount = {};
    Object.keys(members).forEach(function (id) { (members[id].fields || []).forEach(function (f) { var k = 't:' + plain(f); if (k !== 't:') areaCount[k] = (areaCount[k] || 0) + 1; }); });

    /* A topic of one preprint is folded into its subject, unless a member lists it as a research area. */
    outputs.forEach(function (o) {
      var instead = [];
      o.rel = o.rel.filter(function (r) {
        if (r.to.indexOf('t:') !== 0 || r.to === 't:' + plain(o.subject)) return true;
        if (reach[r.to] >= 2 || areaCount[r.to]) return true;
        o.folded = o.topicName;
        reach[r.to]--;
        if (o.subject) instead.push({ to: 't:' + plain(o.subject), a: 'Filed under', b: 'Includes' });
        return false;
      });
      instead.forEach(function (r) { if (!o.rel.some(function (x) { return x.to === r.to; })) { o.rel.push(r); reach[r.to] = (reach[r.to] || 0) + 1; } });
    });

    function drawn(to) {
      var head = to.slice(0, 2);
      if (head === 'm:') return !!members[to.slice(2)];
      if (to === 'v:hugging face') return true;
      if (to.indexOf('v:hf:') === 0) return reach[to] >= 2;
      if (head === 'v:') return reach[to] >= 2 || !!journals[to.slice(2)];
      if (head === 't:') return reach[to] >= 1;
      return reach[to] >= 2;
    }

    /* The points. */
    outputs.forEach(function (o) {
      var n = point(o.key, o.kind, o.title, { out: o });
      nodes.push(n);
    });
    function link(a, b, la, lb, kind) {
      if (!a || !b || a === b) return;
      var id = a.key < b.key ? a.key + '|' + b.key : b.key + '|' + a.key, e = edgeAt[id];
      if (e) return e;
      e = edgeAt[id] = { a: a, b: b, la: la, lb: lb, kind: kind || '' };
      edges.push(e); a.links.push(e); b.links.push(e);
      return e;
    }
    var firstName = {};
    outputs.forEach(function (o) { o.authors.forEach(function (a) { if (a.key && (!firstName[a.key] || (keysOf(a.name).full && !keysOf(firstName[a.key]).full))) firstName[a.key] = a.name; }); });
    function entity(to) {
      if (byKey[to]) return byKey[to];
      var head = to.slice(0, 2), id = to.slice(2), n;
      if (head === 'm:') {
        var m = members[id], i = institutions[m.institution_id];
        n = point(to, 'person', m.name, { member: m, href: '#/u/' + m.id, sub: [m.title, i ? i.name : ''].filter(Boolean).join(', ') });
      } else if (head === 'a:') n = point(to, 'person', firstName[to] || id, {});
      else if (to === 'v:hugging face') n = point(to, 'venue', 'Hugging Face', { repo: true, href: 'https://huggingface.co/datasets' });
      else if (to.indexOf('v:hf:') === 0) {
        var org = id.slice(3), shown = org;
        outputs.some(function (o) { if (o.org && fold(o.org) === org) { shown = o.org; return true; } return false; });
        n = point(to, 'venue', shown, { org: true, href: 'https://huggingface.co/' + encodeURIComponent(shown) });
      } else if (head === 'v:') {
        var name = id, j = journals[id];
        outputs.some(function (o) { if (o.venue && plain(o.venue) === id) { name = o.venue; return true; } return false; });
        n = point(to, 'venue', name, { journal: j || null });
      } else if (head === 't:') {
        var label = id;
        outputs.some(function (o) {
          if (o.topicName && plain(o.topicName) === id) { label = o.topicName; return true; }
          if (o.subject && plain(o.subject) === id) { label = o.subject; return true; }
          return false;
        });
        Object.keys(members).some(function (mid) { return (members[mid].fields || []).some(function (f) { if (label === id && plain(f) === id) { label = f; return true; } return false; }); });
        n = point(to, 'topic', label, {});
        n.broad = Object.keys(SUBJECTS).some(function (k) { return plain(SUBJECTS[k]) === id; }) || id === 'physics';
      }
      if (n) nodes.push(n);
      return n;
    }
    outputs.forEach(function (o) {
      var on = byKey[o.key];
      o.rel.forEach(function (r) {
        if (!drawn(r.to)) return;
        var e = entity(r.to);
        link(on, e, r.a, r.b, r.to.indexOf('t:') === 0 ? 'topic' : '');
      });
    });

    /* Members who are drawn: their universities, groups and research areas. A research area is drawn where two members
       list it, or where it is already a topic of the outputs. */
    Object.keys(members).forEach(function (id) {
      var n = byKey['m:' + id]; if (!n) return;
      var m = members[id];
      (m.fields || []).forEach(function (f) {
        var k = 't:' + plain(f);
        if (k === 't:') return;
        var shared = Object.keys(members).filter(function (o) { return byKey['m:' + o] && (members[o].fields || []).some(function (g) { return 't:' + plain(g) === k; }); }).length;
        if (byKey[k] || shared >= 2) link(n, entity(k), 'Works on', 'Members who work on it', 'area');
        else (n.areas = n.areas || []).push(f);
      });
      var i = institutions[m.institution_id];
      if (i) link(n, byKey['i:' + i.id] || (nodes.push(point('i:' + i.id, 'place', i.name, { inst: i, href: '#/i/' + i.id })), byKey['i:' + i.id]), 'At', 'Members');
    });
    (src.labMembers || []).forEach(function (lm) {
      var l = labs[lm[0]], n = byKey['m:' + lm[1]];
      if (!l || !n) return;
      var g = byKey['g:' + l.id];
      if (!g) { g = point('g:' + l.id, 'place', l.name, { lab: l, href: '#/g/' + l.id }); nodes.push(g); }
      link(n, g, 'Member of', 'Members');
      var i = institutions[l.institution_id];
      if (i) link(g, byKey['i:' + i.id] || (nodes.push(point('i:' + i.id, 'place', i.name, { inst: i, href: '#/i/' + i.id })), byKey['i:' + i.id]), 'Part of', 'Groups and labs');
    });

    /* A topic that belongs to a subject: 'Machine learning' to Computer science and to Statistics. */
    nodes.slice().forEach(function (n) {
      if (n.kind !== 'topic' || n.broad) return;
      var subjects = {};
      n.links.forEach(function (e) { var o = (e.a === n ? e.b : e.a).out; if (o && o.subject && plain(o.subject) !== plain(n.label)) subjects[o.subject] = true; });
      Object.keys(subjects).forEach(function (s) { var p = byKey['t:' + plain(s)] || entity('t:' + plain(s)); link(n, p, 'Part of', 'Includes', 'topic'); });
    });

    /* Names that are not drawn stay with the output they belong to. */
    nodes.forEach(function (n, i) {
      n.i = i;
      n.degree = n.links.length;
      n.r = size(n);
      var o = n.out;
      if (o) {
        o.unshown = o.authors.filter(function (a) { return !a.key || !byKey[a.key]; }).map(function (a) { return a.name; });
        o.venueShown = !!(o.venue && byKey['v:' + plain(o.venue)]);
      }
    });
    var counts = {};
    KINDS.forEach(function (k) { counts[k.key] = 0; });
    nodes.forEach(function (n) { counts[n.kind]++; });
    return { nodes: nodes, edges: edges, byKey: byKey, counts: counts, outputs: outputs.length, sig: nodes.length + ':' + edges.length + ':' + nodes.slice(0, 6).map(function (n) { return n.key; }).join(',') };
  }

  /* Laying it out ----------------------------------------------------------------------------- */
  /* A force layout: lines pull what they join together, every point pushes the others away (the far ones taken a
     group at a time, Barnes and Hut's way), and a weak pull towards the middle keeps separate groups in view. The
     start is fixed, so the same graph is laid out the same way every time. */
  function size(n) {
    if (n.out) return 4.5;
    var d = Math.sqrt(n.degree);
    if (n.kind === 'person') return n.member ? 6 : 4.5;
    if (n.kind === 'topic') return n.broad ? Math.min(13, 8 + d) : Math.min(9, 5 + d * 0.8);
    if (n.kind === 'venue') return n.repo ? Math.min(12, 7 + d * 0.7) : Math.min(9, 5 + d * 0.7);
    return n.lab ? 6.5 : Math.min(11, 7.5 + d * 0.6);
  }
  function place(g, aspect) {
    var nodes = g.nodes, edges = g.edges, n = nodes.length, i, k;
    if (!n) return;
    /* Shaped to the panel: on a wide panel the pull towards the middle is weaker from side to side than up and down. */
    aspect = Math.max(0.6, Math.min(2.4, aspect || 1.6));
    var GX = 0.035 / Math.sqrt(aspect), GY = 0.035 * Math.sqrt(aspect);
    var X = new Float64Array(n), Y = new Float64Array(n), VX = new Float64Array(n), VY = new Float64Array(n), Q = new Float64Array(n), R = new Float64Array(n);
    nodes.forEach(function (p, j) { p.r = size(p); R[j] = p.r + 4; Q[j] = -(36 + 10 * Math.sqrt(p.degree)); });
    /* The start: neighbours near each other, beginning from the most joined point, on a sunflower spiral. */
    var order = [], seen = new Uint8Array(n), starts = nodes.slice().sort(function (a, b) { return b.degree - a.degree || (a.key < b.key ? -1 : 1); });
    starts.forEach(function (s) {
      if (seen[s.i]) return;
      var queue = [s.i]; seen[s.i] = 1;
      while (queue.length) {
        var at = queue.shift(); order.push(at);
        nodes[at].links.map(function (e) { return e.a.i === at ? e.b.i : e.a.i; }).sort(function (a, b) { return nodes[b].degree - nodes[a].degree; }).forEach(function (j) { if (!seen[j]) { seen[j] = 1; queue.push(j); } });
      }
    });
    order.forEach(function (j, step) { var rr = 9 * Math.sqrt(0.5 + step), a = step * 2.399963229728653; X[j] = rr * Math.cos(a); Y[j] = rr * Math.sin(a); });
    var links = edges.map(function (e) {
      var a = e.a.i, b = e.b.i, da = nodes[a].degree, db = nodes[b].degree;
      var len = e.kind === 'topic' && !e.a.out && !e.b.out ? 64 : e.a.kind === 'place' || e.b.kind === 'place' ? 46 : e.kind === 'area' ? 58 : 30 + 3 * Math.min(6, Math.sqrt(Math.min(da, db)));
      return { a: a, b: b, len: len + nodes[a].r + nodes[b].r, s: 1 / Math.min(da, db), bias: da / (da + db) };
    });

    /* The far points a group at a time: a quadtree, rebuilt each step, in flat arrays. */
    var CAP = 4 * n + 8, cx0 = new Float64Array(CAP), cy0 = new Float64Array(CAP), cw = new Float64Array(CAP), cq = new Float64Array(CAP), cmx = new Float64Array(CAP), cmy = new Float64Array(CAP), cabs = new Float64Array(CAP);
    var kid = new Int32Array(CAP * 4), pt = new Int32Array(CAP), next = new Int32Array(n), cells = 0;
    function cell(x, y, w) { var c = cells++; cx0[c] = x; cy0[c] = y; cw[c] = w; pt[c] = -1; kid[4 * c] = kid[4 * c + 1] = kid[4 * c + 2] = kid[4 * c + 3] = -1; cq[c] = cmx[c] = cmy[c] = cabs[c] = 0; return c; }
    function tree() {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (i = 0; i < n; i++) { if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i]; if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i]; }
      cells = 0;
      var root = cell(x0, y0, Math.max(x1 - x0, y1 - y0) + 1);
      for (i = 0; i < n; i++) {
        next[i] = -1;
        var c = root, depth = 0;
        for (;;) {
          var leaf = kid[4 * c] < 0 && kid[4 * c + 1] < 0 && kid[4 * c + 2] < 0 && kid[4 * c + 3] < 0 && cw[c] > 0;
          if (leaf && pt[c] === -1 && cq[c] !== 1) { pt[c] = i; cq[c] = 1; break; }        /* while building, cq marks a leaf that holds a point */
          if (leaf) {                                                                       /* a leaf that holds one: split it, or, too deep, share it */
            if (depth > 28 || cells + 4 > CAP) { next[i] = next[pt[c]]; next[pt[c]] = i; break; }
            var old = pt[c]; pt[c] = -1; cq[c] = 2;                                              /* now a branch */
            var hw = cw[c] / 2, ox = X[old] >= cx0[c] + hw ? 1 : 0, oy = Y[old] >= cy0[c] + hw ? 1 : 0, oq = ox + 2 * oy;
            var nc = cell(cx0[c] + ox * hw, cy0[c] + oy * hw, hw); kid[4 * c + oq] = nc; pt[nc] = old; cq[nc] = 1;
            var oldNext = next[old]; next[old] = -1;
            while (oldNext !== -1) { var t2 = next[oldNext]; next[oldNext] = next[old]; next[old] = oldNext; oldNext = t2; }
          }
          var h = cw[c] / 2, qx = X[i] >= cx0[c] + h ? 1 : 0, qy = Y[i] >= cy0[c] + h ? 1 : 0, q = qx + 2 * qy;
          if (kid[4 * c + q] < 0) { var made = cell(cx0[c] + qx * h, cy0[c] + qy * h, h); kid[4 * c + q] = made; pt[made] = i; cq[made] = 1; break; }
          c = kid[4 * c + q]; depth++;
        }
      }
      /* Each cell's charge and its centre, the deepest first: cells are made after their parents, so in reverse order. */
      for (var c2 = cells - 1; c2 >= 0; c2--) {
        var qsum = 0, sx2 = 0, sy2 = 0, wsum = 0, j2;
        if (pt[c2] >= 0) {
          for (j2 = pt[c2]; j2 !== -1; j2 = next[j2]) { var wq = -Q[j2]; qsum += Q[j2]; sx2 += X[j2] * wq; sy2 += Y[j2] * wq; wsum += wq; }
        } else {
          for (var m2 = 0; m2 < 4; m2++) { var kc = kid[4 * c2 + m2]; if (kc < 0) continue; qsum += cq[kc]; sx2 += cmx[kc] * cabs[kc]; sy2 += cmy[kc] * cabs[kc]; wsum += cabs[kc]; }
        }
        cq[c2] = qsum; cabs[c2] = wsum; cmx[c2] = wsum ? sx2 / wsum : cx0[c2]; cmy[c2] = wsum ? sy2 / wsum : cy0[c2];
      }
      return root;
    }
    var THETA2 = 0.81, stack = new Int32Array(CAP);
    function push(root, j, alpha) {
      var top = 0; stack[top++] = root;
      while (top) {
        var c = stack[--top], dx = cmx[c] - X[j], dy = cmy[c] - Y[j], l = dx * dx + dy * dy, isLeaf = pt[c] >= 0;
        if (!isLeaf && cw[c] * cw[c] / THETA2 >= l) { for (var m = 0; m < 4; m++) if (kid[4 * c + m] >= 0) stack[top++] = kid[4 * c + m]; continue; }
        var q = cq[c];
        if (isLeaf) {
          var self = false;
          for (var p2 = pt[c]; p2 !== -1; p2 = next[p2]) if (p2 === j) { self = true; break; }
          if (self) { q -= Q[j]; if (!q) continue; }
        }
        if (l < 1) { dx = ((j * 7919) % 13 - 6) * 0.1 || 0.3; dy = ((j * 104729) % 11 - 5) * 0.1 || 0.3; l = dx * dx + dy * dy; }
        var f = q * alpha / l;
        VX[j] += dx * f; VY[j] += dy * f;
      }
    }
    /* Points that overlap are pushed apart, found with a grid. */
    function collide() {
      var size2 = 28, map = new Map();
      for (i = 0; i < n; i++) {
        var key = (Math.floor(X[i] / size2) + 32768) * 65536 + (Math.floor(Y[i] / size2) + 32768);
        var list = map.get(key); if (!list) { list = []; map.set(key, list); } list.push(i);
      }
      for (i = 0; i < n; i++) {
        var gx0 = Math.floor(X[i] / size2) + 32768, gy0 = Math.floor(Y[i] / size2) + 32768;
        for (var gx = gx0 - 1; gx <= gx0 + 1; gx++) for (var gy = gy0 - 1; gy <= gy0 + 1; gy++) {
          var near = map.get(gx * 65536 + gy); if (!near) continue;
          for (var t = 0; t < near.length; t++) {
            var j = near[t]; if (j <= i) continue;
            var dx = X[j] - X[i], dy = Y[j] - Y[i], d2 = dx * dx + dy * dy, min = R[i] + R[j];
            if (d2 >= min * min) continue;
            var l = Math.sqrt(d2);
            if (l < 0.01) { dx = 0.5; dy = 0.3; l = 0.58; }
            var mv = (min - l) / l * 0.5;
            X[i] -= dx * mv; Y[i] -= dy * mv; X[j] += dx * mv; Y[j] += dy * mv;
          }
        }
      }
    }
    var alpha = 1, ticks = 0;
    while (alpha > 0.002 && ticks < 300) {
      var root = tree();
      for (i = 0; i < n; i++) push(root, i, alpha);
      for (var e2 = 0; e2 < links.length; e2++) {
        var l2 = links[e2], dx = X[l2.b] + VX[l2.b] - X[l2.a] - VX[l2.a], dy = Y[l2.b] + VY[l2.b] - Y[l2.a] - VY[l2.a], d = Math.sqrt(dx * dx + dy * dy) || 0.5;
        var f = (d - l2.len) / d * alpha * l2.s;
        dx *= f; dy *= f;
        VX[l2.b] -= dx * l2.bias; VY[l2.b] -= dy * l2.bias; VX[l2.a] += dx * (1 - l2.bias); VY[l2.a] += dy * (1 - l2.bias);
      }
      for (i = 0; i < n; i++) { VX[i] -= X[i] * GX * alpha; VY[i] -= Y[i] * GY * alpha; VX[i] *= 0.6; VY[i] *= 0.6; X[i] += VX[i]; Y[i] += VY[i]; }
      collide();
      alpha *= 0.976; ticks++;
    }
    for (k = 0; k < 3; k++) collide();
    /* Turned so that its longest reach lies the way the panel does. */
    var mx = 0, my = 0;
    for (i = 0; i < n; i++) { mx += X[i]; my += Y[i]; }
    mx /= n; my /= n;
    var sxx = 0, syy = 0, sxy = 0;
    for (i = 0; i < n; i++) { var ax = X[i] - mx, ay = Y[i] - my; sxx += ax * ax; syy += ay * ay; sxy += ax * ay; }
    var turn = (aspect >= 1 ? 0 : Math.PI / 2) - 0.5 * Math.atan2(2 * sxy, sxx - syy), c = Math.cos(turn), s = Math.sin(turn);
    nodes.forEach(function (p, j) { var ax = X[j] - mx, ay = Y[j] - my; p.x = ax * c - ay * s; p.y = ax * s + ay * c; });
    g.placed = aspect;
  }

  /* Drawing ----------------------------------------------------------------------------------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function shapeOf(n) {
    if (n.out || n.kind === 'person') return 'circle';
    return KIND[n.kind].shape;
  }
  function markup(n) {
    var r = n.r, shape = shapeOf(n);
    if (shape === 'circle') return '<circle class="kg-mark" r="' + r + '"/>' + (n.member ? '<circle class="kg-halo" r="' + (r + 3.5) + '"/>' : '');
    if (shape === 'diamond') { var d = r * 1.25; return '<path class="kg-mark" d="M0 ' + (-d) + 'L' + d + ' 0L0 ' + d + 'L' + (-d) + ' 0Z"/>'; }
    if (shape === 'square') return '<rect class="kg-mark" x="' + (-r) + '" y="' + (-r) + '" width="' + 2 * r + '" height="' + 2 * r + '" rx="1.5"/>';
    var pts = [];
    for (var k = 0; k < 6; k++) { var a = Math.PI / 3 * k - Math.PI / 2; pts.push((r * 1.12 * Math.cos(a)).toFixed(2) + ' ' + (r * 1.12 * Math.sin(a)).toFixed(2)); }
    return '<path class="kg-mark" d="M' + pts.join('L') + 'Z"/>';
  }
  /* A key swatch: the shape, or the colour, of each kind. */
  function swatch(kind) {
    var k = KIND[kind];
    if (k.output) return '<svg class="kg-key kg-key--' + kind + '" viewBox="-6 -6 12 12" aria-hidden="true"><circle r="4.5"/></svg>';
    var inner = k.shape === 'circle' ? '<circle r="4.5"/>' : k.shape === 'diamond' ? '<path d="M0 -5.2L5.2 0L0 5.2L-5.2 0Z"/>' : k.shape === 'square' ? '<rect x="-4" y="-4" width="8" height="8" rx="1"/>' :
      '<path d="M0 -5L4.33 -2.5L4.33 2.5L0 5L-4.33 2.5L-4.33 -2.5Z"/>';
    return '<svg class="kg-key kg-key--shape" viewBox="-6 -6 12 12" aria-hidden="true">' + inner + '</svg>';
  }
  function kindLine(n) {
    if (n.out) {
      var o = n.out;
      if (o.kind === 'paper') return o.fromFeed && !o.owners.length ? 'Paper shared in the feed' : 'Paper';
      if (o.kind === 'preprint') return 'Preprint' + (o.subject ? ' in ' + o.subject : '');
      return (o.what || 'Dataset') + (o.hf ? ' on Hugging Face' : '');
    }
    if (n.kind === 'person') return n.member ? 'Member of The Grove' : 'Author';
    if (n.kind === 'topic') return n.broad ? 'Subject' : 'Topic';
    if (n.kind === 'venue') return n.repo ? 'Repository' : n.org ? 'Publisher on Hugging Face' : 'Journal or conference';
    if (n.lab) return n.lab.kind || 'Group';
    return 'Institution';
  }

  /* What is kept while the same graph stays in view: where it is looked at from, what is chosen and what is hidden. */
  var keep = { sig: '', view: null, sel: -1, hidden: {} };
  var g = null;

  function html(graph) {
    g = graph;
    if (!graph.outputs) {
      return '<section class="kg kg--empty"><div class="empty"><b>Nothing to draw yet</b><p>The graph fills as members add papers to their profiles and share data, and as preprints arrive from arXiv.</p></div></section>';
    }
    var c = graph.counts, joined = graph.nodes.length - graph.outputs;
    var legend = KINDS.filter(function (k) { return c[k.key]; }).map(function (k) {
      return '<button class="kg-chip" type="button" data-kg-kind="' + k.key + '" aria-pressed="' + !keep.hidden[k.key] + '">' + swatch(k.key) + '<span>' + k.label + '</span><small>' + CQ.num(c[k.key]) + '</small></button>';
    }).join('');
    var options = graph.nodes.slice().sort(function (a, b) { return (a.out ? 1 : 0) - (b.out ? 1 : 0) || b.degree - a.degree; }).map(function (n) { return '<option value="' + esc(n.label) + '"></option>'; }).join('');
    return '<section class="kg" aria-labelledby="kg-title">' +
      '<div class="kg__head"><div><h2 id="kg-title">Knowledge graph</h2><p>Every paper, preprint and dataset listed on The Grove, joined to its authors, topics, venues and institutions.</p></div>' +
        '<p class="kg__sum">' + CQ.plural(graph.outputs, 'output', 'outputs') + ', joined by ' + CQ.plural(graph.edges.length, 'link', 'links') + ' to ' + CQ.plural(joined, 'person, topic, venue or institution', 'people, topics, venues and institutions') + '</p></div>' +
      '<div class="kg__panel" data-kg>' +
        '<div class="kg__bar"><div class="kg__key" role="group" aria-label="Show or hide each kind of point">' + legend + '</div>' +
          '<div class="kg__find"><label class="sr" for="kg-find">Find in the graph</label><input id="kg-find" class="kg-input" type="search" list="kg-names" placeholder="Find a title, person or topic" autocomplete="off" data-input="kg-find" data-change="kg-find"><datalist id="kg-names">' + options + '</datalist></div></div>' +
        '<div class="kg__body">' +
          '<div class="kg__stage" tabindex="0" role="group" aria-label="Knowledge graph of ' + esc(CQ.plural(graph.outputs, 'output', 'outputs')) + '. Use the arrow keys to move around, plus and minus to zoom, and Escape to clear the choice. The same links are listed beside the graph and in the table below it.">' +
            '<svg class="kg-svg" aria-hidden="true"></svg><div class="kg-tip" hidden></div>' +
            '<div class="kg__zoom"><button type="button" class="kg-btn" data-kg-zoom="1.5" aria-label="Zoom in">+</button><button type="button" class="kg-btn" data-kg-zoom="0.667" aria-label="Zoom out">−</button><button type="button" class="kg-btn kg-btn--fit" data-kg-zoom="fit">Whole graph</button></div>' +
            '<p class="kg__hint">' + (window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? 'Tap a point to see what it joins. Pinch to zoom.' : 'Choose a point to see what it joins. Drag to move around; hold Ctrl and scroll to zoom.') + '</p>' +
          '</div>' +
          '<aside class="kg__side" aria-live="polite" data-kg-side></aside>' +
        '</div>' +
      '</div>' +
      tableView(graph) +
      '<p class="kg__note">Papers come from members’ profiles and from posts that share them, preprints from arXiv’s daily listings, and datasets from Resources. A line joins an output to its authors, the member who shared or uses it, where it appeared and, for a preprint, the topic arXiv files it under; members are joined to their university, their groups and the research areas they list. People, topics and venues are drawn only where they join two or more things, and the rest are named when you choose an output. Authors are matched to members by surname and first initial on members’ papers, and by full name on preprints.</p>' +
    '</section>';
  }
  /* The same links as a table, for anyone who would rather read them than look for them. */
  function tableView(graph) {
    var rows = graph.nodes.slice().sort(function (a, b) {
      return KINDS.indexOf(KIND[a.kind]) - KINDS.indexOf(KIND[b.kind]) || b.degree - a.degree || a.label.localeCompare(b.label);
    }).map(function (n) {
      var near = n.links.map(function (e) { return (e.a === n ? e.b : e.a).label; });
      return '<tr><th scope="row">' + esc(clip(n.label, 90)) + '</th><td>' + esc(kindLine(n)) + '</td><td class="num">' + CQ.num(n.degree) + '</td><td>' + esc(near.slice(0, 6).map(function (x) { return clip(x, 60); }).join('; ') + (near.length > 6 ? '; and ' + (near.length - 6) + ' more' : '')) + '</td></tr>';
    }).join('');
    return '<details class="tableview kg__table"><summary>Show as a table</summary><table><thead><tr><th scope="col">Point</th><th scope="col">Kind</th><th scope="col" class="num">Links</th><th scope="col">Joined to</th></tr></thead><tbody>' + rows + '</tbody></table></details>';
  }

  /* The panel beside the graph: what is chosen, or where to begin. */
  var ORDER = ['Written by', 'Shared by', 'Used by', 'Appeared in', 'Published by', 'Listed on', 'Filed under', 'Part of', 'Includes', 'Wrote', 'Shared', 'Uses', 'Published', 'Lists', 'Works on', 'At', 'Member of', 'Members who work on it', 'Members', 'Groups and labs'];
  function pick(n) { return '<button type="button" class="kg-link" data-kg-pick="' + n.i + '">' + esc(clip(n.label, 80)) + '</button>'; }
  function sideHTML(sel) {
    if (!g) return '';
    if (sel < 0) {
      var top = g.nodes.filter(function (n) { return !n.out; }).sort(function (a, b) { return b.degree - a.degree || a.label.localeCompare(b.label); }).slice(0, 7);
      var mine = CQ.me && g.byKey['m:' + CQ.me.id];
      return '<p class="kg-side__kind">Where to begin</p><h3 class="kg-side__title">Most connected</h3>' +
        '<ol class="kg-side__top">' + top.map(function (n) { return '<li>' + swatch(n.kind) + pick(n) + '<small>' + CQ.num(n.degree) + '</small></li>'; }).join('') + '</ol>' +
        '<p class="kg-side__help">Choose any point in the graph, or one of these, to see everything it is joined to.</p>' +
        (mine ? '<p><button type="button" class="kg-link kg-link--strong" data-kg-pick="' + mine.i + '">Show your own work</button></p>' : '');
    }
    var n = g.nodes[sel], o = n.out, facts = [], title = esc(n.label);
    var link = o ? o.url : n.href || (n.journal && n.journal.url) || '';
    if (link) title = '<a href="' + esc(link) + '"' + (/^https?:/.test(link) ? ' target="_blank" rel="noopener"' : '') + '>' + title + '</a>';
    if (o) {
      if (o.kind === 'paper') {
        if (o.authorList) facts.push(esc(o.authorList));
        facts.push(esc([o.venue, o.year].filter(Boolean).join(', ')));
        if (o.cited) facts.push('Cited ' + CQ.plural(o.cited, 'time', 'times'));
        if (o.retracted) facts.push('<span class="kg-flag">Retracted</span>');
        if (o.alsoPreprint) facts.push('Also a preprint on arXiv');
      } else if (o.kind === 'preprint') {
        var who = o.authors.map(function (a) { return a.name; }).join(', ') + (o.more ? ' and others' : '');
        if (who) facts.push(esc(who));
        facts.push(esc(['arXiv' + (o.code ? ' ' + o.code : ''), o.folded || '', o.posted ? 'listed ' + CQ.dateRange(o.posted) : ''].filter(Boolean).join(', ')));
      } else {
        if (o.about) facts.push(esc(clip(o.about, 220)));
        facts.push(esc([o.format, o.licence, o.size, o.year].filter(Boolean).join(', ')));
      }
    } else if (n.member) {
      if (n.sub) facts.push(esc(n.sub));
      if (n.areas && n.areas.length) facts.push('Also works on ' + esc(n.areas.join(', ')));
    } else if (n.kind === 'person') facts.push('Named on ' + CQ.plural(n.degree, 'output', 'outputs') + ' here');
    else if (n.journal) facts.push('Listed under <a href="#/opportunities/journals">Journals</a> on The Grove');
    var groups = {};
    n.links.forEach(function (e) {
      var other = e.a === n ? e.b : e.a, label = e.a === n ? e.la : e.lb;
      (groups[label] = groups[label] || []).push(other);
    });
    var names = Object.keys(groups).sort(function (a, b) { return (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99); });
    var lists = names.map(function (label) {
      var list = groups[label].sort(function (a, b) { return b.degree - a.degree || a.label.localeCompare(b.label); }), shown = list.slice(0, 24);
      return '<div><dt>' + esc(label) + '</dt><dd>' + shown.map(pick).join('') + (list.length > shown.length ? '<span class="kg-more">and ' + CQ.num(list.length - shown.length) + ' more</span>' : '') + '</dd></div>';
    }).join('');
    if (o && o.unshown && o.unshown.length) lists += '<div><dt>' + (o.kind === 'dataset' ? 'Also named' : 'Also by') + '</dt><dd><span class="kg-names">' + esc(o.unshown.join(', ') + (o.more ? ' and others' : '')) + '</span></dd></div>';
    if (o && o.venue && !o.venueShown && o.kind === 'paper' && !NOT_VENUES.test(plain(o.venue))) lists += '<div><dt>Appeared in</dt><dd><span class="kg-names">' + esc(o.venue) + '</span></dd></div>';
    return '<p class="kg-side__kind">' + swatch(n.kind) + esc(kindLine(n)) + '</p><h3 class="kg-side__title">' + title + '</h3>' +
      (facts.length ? '<p class="kg-side__facts">' + facts.filter(Boolean).join('<br>') + '</p>' : '') +
      (lists ? '<dl class="kg-side__links">' + lists + '</dl>' : '') +
      '<p><button type="button" class="kg-link kg-link--quiet" data-kg-pick="-1">Clear the choice</button></p>';
  }

  /* Mounting: the graph is drawn into the panel and answers the pointer and the keyboard. */
  function mount(root) {
    var box = root.querySelector('[data-kg]');
    if (!box || !g || !g.nodes.length) return;
    var stage = box.querySelector('.kg__stage'), svg = box.querySelector('.kg-svg'), tip = box.querySelector('.kg-tip'), side = box.querySelector('[data-kg-side]');
    var nodes = g.nodes, edges = g.edges, W = 0, H = 0;
    if (keep.sig !== g.sig) keep = { sig: g.sig, view: null, sel: -1, hidden: keep.hidden || {} };
    var view = keep.view || { k: 1, x: 0, y: 0, fit: true };
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* The elements, made once. Positions are set in screen space, so points and words stay the same size at any zoom. */
    var parts = ['<g class="kg-edges">'];
    edges.forEach(function (e, j) { parts.push('<line class="kg-e t-' + e.a.kind + ' t-' + e.b.kind + (e.kind === 'topic' && !e.a.out && !e.b.out ? ' kg-e--tree' : '') + '" data-e="' + j + '"/>'); });
    parts.push('</g><g class="kg-nodes">');
    nodes.forEach(function (n) { parts.push('<g class="kg-n kg-n--' + n.kind + ' t-' + n.kind + (n.broad ? ' kg-n--broad' : '') + (n.member ? ' kg-n--member' : '') + '" data-n="' + n.i + '"><circle class="kg-hit" r="' + Math.max(12, n.r + 7) + '"/>' + markup(n) + '</g>'); });
    parts.push('</g><g class="kg-labels"></g><g class="kg-ring" display="none"><circle r="10"/></g>');
    svg.innerHTML = parts.join('');
    var lineEls = svg.querySelectorAll('.kg-e'), nodeEls = svg.querySelectorAll('.kg-n'), labelLayer = svg.querySelector('.kg-labels'), ring = svg.querySelector('.kg-ring'), ringCircle = ring.firstChild;
    function applyHidden() {
      KINDS.forEach(function (k) { svg.classList.toggle('no-' + k.key, !!keep.hidden[k.key]); });
      Array.prototype.forEach.call(box.querySelectorAll('[data-kg-kind]'), function (b) { b.setAttribute('aria-pressed', String(!keep.hidden[b.dataset.kgKind])); });
    }
    function visible(n) { return !keep.hidden[n.kind]; }

    /* The view: world to screen. */
    function sx(n) { return n.x * view.k + view.x; }
    function sy(n) { return n.y * view.k + view.y; }
    function bounds(list) {
      var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      list.forEach(function (n) { b.x0 = Math.min(b.x0, n.x - n.r); b.x1 = Math.max(b.x1, n.x + n.r); b.y0 = Math.min(b.y0, n.y - n.r); b.y1 = Math.max(b.y1, n.y + n.r); });
      return b;
    }
    function fitView() {
      var shown = nodes.filter(visible), b = bounds(shown.length ? shown : nodes), pad = W < 560 ? 22 : 44, foot = 44;
      var k = Math.min((W - 2 * pad) / Math.max(1, b.x1 - b.x0), (H - 2 * pad - foot) / Math.max(1, b.y1 - b.y0), 2.2);
      return { k: k, x: W / 2 - (b.x0 + b.x1) / 2 * k, y: (H - foot) / 2 - (b.y0 + b.y1) / 2 * k, fit: true };
    }
    function limits() { var f = fitView(); return [Math.min(f.k, 1) * 0.5, 8]; }
    var frame = 0;
    function draw() {
      frame = 0;
      var j, e, n;
      for (j = 0; j < edges.length; j++) { e = edges[j]; var el = lineEls[j]; el.setAttribute('x1', sx(e.a).toFixed(1)); el.setAttribute('y1', sy(e.a).toFixed(1)); el.setAttribute('x2', sx(e.b).toFixed(1)); el.setAttribute('y2', sy(e.b).toFixed(1)); }
      for (j = 0; j < nodes.length; j++) { n = nodes[j]; nodeEls[j].setAttribute('transform', 'translate(' + sx(n).toFixed(1) + ' ' + sy(n).toFixed(1) + ')'); }
      if (keep.sel >= 0) { n = nodes[keep.sel]; ring.setAttribute('display', 'inline'); ring.setAttribute('transform', 'translate(' + sx(n).toFixed(1) + ' ' + sy(n).toFixed(1) + ')'); ringCircle.setAttribute('r', n.r + 6); }
      else ring.setAttribute('display', 'none');
      labels();
    }
    function later() { if (!frame) frame = window.requestAnimationFrame(draw); }

    /* Words beside the points: the most joined first, then as many more as fit without touching. Outputs are named only
       when zoomed in, or when they are next to what is chosen. */
    var measure = document.createElement('canvas').getContext('2d'), widths = {};
    function width(text, big) {
      var key = (big ? 'b' : 'n') + text;
      if (widths[key] === undefined) { measure.font = (big ? '500 13px' : '400 12px') + ' "DM Sans", "Helvetica Neue", Arial, sans-serif'; widths[key] = measure.measureText(text).width; }
      return widths[key];
    }
    var rank = nodes.slice().sort(function (a, b) {
      function weight(n) { return n.out ? 0 : n.broad ? 1000 : n.member ? 500 : n.kind === 'place' && !n.lab ? 400 : n.lab ? 300 : 100 + n.degree; }
      return weight(b) - weight(a) || b.degree - a.degree;
    });
    var hover = -1;
    var keepClear = [];   /* the controls over the graph, in its own coordinates */
    function labels() {
      var boxes = keepClear.slice(), out = [], lit = keep.sel >= 0 ? keep.sel : hover, near = {};
      var dots = nodes.filter(function (n) { return visible(n) && !n.out; }).map(function (n) { var x = sx(n), y = sy(n), r = n.r + 1; return { i: n.i, x0: x - r, y0: y - r, x1: x + r, y1: y + r }; });
      if (lit >= 0) { near[lit] = 1; nodes[lit].links.forEach(function (e) { near[(e.a.i === lit ? e.b : e.a).i] = 1; }); }
      var list = lit >= 0 ? [nodes[lit]].concat(rank.filter(function (n) { return near[n.i] && n.i !== lit; })).concat(rank.filter(function (n) { return !near[n.i]; })) : rank;
      var max = W < 560 ? 18 : 46;
      for (var t = 0; t < list.length && out.length < max + (lit >= 0 ? 24 : 0); t++) {
        var n = list[t];
        if (!visible(n)) continue;
        var isNear = !!near[n.i];
        if (lit >= 0 && !isNear && out.length >= 10) continue;           /* with a choice made, its neighbours come first */
        if (n.out && !isNear && view.k < 2.4) continue;
        if (n.kind === 'person' && !n.member && !isNear && view.k < 1.5) continue;
        var text = clip(n.label, n.out ? 42 : 46), big = n.broad || n.i === lit, w = width(text, big) + 2, h = big ? 15 : 14;
        var x = sx(n), y = sy(n), gap = n.r + 6, spots = [[x + gap, y - h / 2], [x - gap - w, y - h / 2], [x - w / 2, y - n.r - 4 - h], [x - w / 2, y + n.r + 4],
          [x + n.r, y - n.r - h - 1], [x + n.r, y + n.r + 1], [x - n.r - w, y - n.r - h - 1], [x - n.r - w, y + n.r + 1]];
        for (var s = 0; s < spots.length; s++) {
          var b = { x0: spots[s][0], y0: spots[s][1], x1: spots[s][0] + w, y1: spots[s][1] + h };
          if (b.x0 < 4 || b.x1 > W - 4 || b.y0 < 4 || b.y1 > H - 4) continue;
          if (boxes.some(function (o) { return b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0; })) continue;
          if (!isNear && dots.some(function (o) { return o.i !== n.i && b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0; })) continue;
          boxes.push(b);
          out.push('<text class="kg-l' + (big ? ' kg-l--big' : '') + (n.i === lit ? ' kg-l--lit' : '') + (lit >= 0 && !isNear ? ' kg-l--far' : '') + '" x="' + b.x0.toFixed(1) + '" y="' + (b.y0 + h - 3.5).toFixed(1) + '">' + esc(text) + '</text>');
          break;
        }
      }
      labelLayer.innerHTML = out.join('');
    }

    /* What is chosen, and what is near it, stands out; the rest steps back. */
    edges.forEach(function (e, j) { e.j = j; });
    function light(i) {
      svg.classList.toggle('is-focused', i >= 0);
      Array.prototype.forEach.call(svg.querySelectorAll('.is-lit'), function (el) { el.classList.remove('is-lit'); });
      if (i < 0) return;
      nodeEls[i].classList.add('is-lit');
      nodes[i].links.forEach(function (e) { lineEls[e.j].classList.add('is-lit'); nodeEls[(e.a.i === i ? e.b : e.a).i].classList.add('is-lit'); });
    }
    function choose(i, centre) {
      keep.sel = i;
      hideTip();
      light(i >= 0 ? i : hover);
      side.innerHTML = sideHTML(i);
      if (i >= 0 && centre) {
        var n = nodes[i];
        if (keep.hidden[n.kind]) { keep.hidden[n.kind] = false; applyHidden(); }
        var x = sx(n), y = sy(n);
        if (x < W * 0.18 || x > W * 0.82 || y < H * 0.18 || y > H * 0.82) glide(W / 2 - n.x * view.k, H / 2 - n.y * view.k);
      }
      draw();
    }
    var gliding = 0;
    function glide(tx, ty) {
      if (reduce) { view.x = tx; view.y = ty; view.fit = false; return draw(); }
      var fx = view.x, fy = view.y, t0 = 0, id = ++gliding;
      function step(t) {
        if (id !== gliding) return;
        if (!t0) t0 = t;
        var p = Math.min(1, (t - t0) / 260), ease = 1 - Math.pow(1 - p, 3);
        view.x = fx + (tx - fx) * ease; view.y = fy + (ty - fy) * ease; view.fit = false; draw();
        if (p < 1) window.requestAnimationFrame(step);
      }
      window.requestAnimationFrame(step);
    }
    function zoomAt(f, cx, cy) {
      var lim = limits(), k = Math.max(lim[0], Math.min(lim[1], view.k * f));
      f = k / view.k;
      view.x = cx - (cx - view.x) * f; view.y = cy - (cy - view.y) * f; view.k = k; view.fit = false;
      keep.view = view; later();
    }

    /* The tooltip: the name first, then what it is. */
    function showTip(i) {
      var n = nodes[i], b = document.createElement('b'), s = document.createElement('span');
      b.textContent = clip(n.label, 110);
      s.textContent = kindLine(n) + (n.out ? (n.out.year ? ', ' + n.out.year : n.out.posted ? ', ' + CQ.dateRange(n.out.posted) : '') : ', ' + CQ.plural(n.degree, 'link', 'links'));
      tip.textContent = ''; tip.appendChild(b); tip.appendChild(s);
      tip.hidden = false;
      var x = sx(n), y = sy(n), tw = tip.offsetWidth;
      tip.style.left = Math.max(8, Math.min(W - tw - 8, x - tw / 2)) + 'px';
      tip.style.top = (y - n.r - 10 - tip.offsetHeight < 4 ? y + n.r + 10 : y - n.r - 10 - tip.offsetHeight) + 'px';
    }
    function hideTip() { tip.hidden = true; }

    /* The pointer: a point can be chosen, or dragged with a mouse; the background moves the view; two fingers zoom. */
    var pointers = {}, gesture = null;
    function at(e) { var r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function nodeOf(e) { var el = e.target.closest ? e.target.closest('.kg-n') : null; return el ? Number(el.getAttribute('data-n')) : -1; }
    svg.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      var p = at(e); pointers[e.pointerId] = p;
      var ids = Object.keys(pointers);
      if (ids.length === 2) { var a = pointers[ids[0]], b = pointers[ids[1]]; gesture = { pinch: Math.hypot(a.x - b.x, a.y - b.y), k: view.k, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; return; }
      var i = nodeOf(e);
      gesture = { id: e.pointerId, from: p, vx: view.x, vy: view.y, node: i, moved: false, touch: e.pointerType === 'touch' };
      if (e.pointerType !== 'touch') { try { svg.setPointerCapture(e.pointerId); } catch (x) { /* not every browser */ } }
    });
    svg.addEventListener('pointermove', function (e) {
      var p = at(e);
      if (pointers[e.pointerId]) pointers[e.pointerId] = p;
      if (gesture && gesture.pinch) {
        var ids = Object.keys(pointers); if (ids.length < 2) return;
        var a = pointers[ids[0]], b = pointers[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
        zoomAt(gesture.k * d / gesture.pinch / view.k, (a.x + b.x) / 2, (a.y + b.y) / 2);
        return;
      }
      if (gesture && gesture.id === e.pointerId) {
        var dx = p.x - gesture.from.x, dy = p.y - gesture.from.y;
        if (!gesture.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        gesture.moved = true; hideTip();
        if (gesture.node >= 0 && !gesture.touch) { var n = nodes[gesture.node]; n.x = (p.x - view.x) / view.k; n.y = (p.y - view.y) / view.k; stage.classList.add('is-dragging'); later(); return; }
        view.x = gesture.vx + dx; view.y = gesture.vy + dy; view.fit = false; keep.view = view; stage.classList.add('is-dragging'); later();
        return;
      }
      if (e.pointerType === 'mouse') {
        var i = nodeOf(e);
        if (i !== hover) { hover = i; if (keep.sel < 0) light(i); if (i >= 0) showTip(i); else hideTip(); later(); }
      }
    });
    function end(e) {
      delete pointers[e.pointerId];
      if (gesture && gesture.pinch) { if (!Object.keys(pointers).length) gesture = null; return; }
      if (!gesture || gesture.id !== e.pointerId) return;
      var g0 = gesture; gesture = null; stage.classList.remove('is-dragging');
      if (e.type === 'pointercancel' || g0.moved) return;
      choose(g0.node, false);
    }
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    svg.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !gesture) { hover = -1; hideTip(); if (keep.sel < 0) light(-1); later(); } });
    svg.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && !e.metaKey) return;                              /* a plain wheel scrolls the page */
      e.preventDefault();
      var p = at(e); zoomAt(Math.exp(-e.deltaY * 0.0025), p.x, p.y);
    }, { passive: false });
    svg.addEventListener('dblclick', function (e) { var p = at(e); zoomAt(1.6, p.x, p.y); });
    stage.addEventListener('keydown', function (e) {
      if (e.target !== stage) return;
      var step = 60, k = e.key;
      if (k === 'ArrowLeft') view.x += step; else if (k === 'ArrowRight') view.x -= step; else if (k === 'ArrowUp') view.y += step; else if (k === 'ArrowDown') view.y -= step;
      else if (k === '+' || k === '=') return (e.preventDefault(), zoomAt(1.4, W / 2, H / 2));
      else if (k === '-' || k === '_') return (e.preventDefault(), zoomAt(1 / 1.4, W / 2, H / 2));
      else if (k === '0') { view = fitView(); keep.view = null; return (e.preventDefault(), draw()); }
      else if (k === 'Escape') return choose(-1);
      else return;
      e.preventDefault(); view.fit = false; keep.view = view; later();
    });
    box.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-kg-pick], [data-kg-kind], [data-kg-zoom]') : null;
      if (!t) return;
      if (t.hasAttribute('data-kg-pick')) { var i = Number(t.getAttribute('data-kg-pick')); choose(i, true); if (i < 0) stage.focus({ preventScroll: true }); return; }
      if (t.hasAttribute('data-kg-kind')) {
        var kind = t.getAttribute('data-kg-kind'); keep.hidden[kind] = !keep.hidden[kind]; applyHidden();
        if (keep.sel >= 0 && keep.hidden[nodes[keep.sel].kind]) choose(-1); else draw();
        return;
      }
      var z = t.getAttribute('data-kg-zoom');
      if (z === 'fit') { view = fitView(); keep.view = null; draw(); } else zoomAt(Number(z), W / 2, H / 2);
    });
    /* Finding: the name typed, or the first that begins with it, or the first that has it. */
    function find(q, exact) {
      q = plain(q); if (!q) return -1;
      var hit = -1;
      nodes.some(function (n) { if (plain(n.label) === q) { hit = n.i; return true; } return false; });
      if (hit < 0 && !exact) nodes.some(function (n) { if (plain(n.label).indexOf(q) === 0) { hit = n.i; return true; } return false; });
      if (hit < 0 && !exact && q.length >= 3) nodes.some(function (n) { if (plain(n.label).indexOf(q) !== -1) { hit = n.i; return true; } return false; });
      return hit;
    }
    CQ.inputs['kg-find'] = function (el) { var i = find(el.value, true); if (i >= 0) choose(i, true); };
    CQ.changes['kg-find'] = function (el) { var i = find(el.value, false); if (i >= 0) choose(i, true); else if (el.value) CQ.toast('Nothing in the graph matches that'); };

    /* Size: the panel's own. Until it is moved, the whole graph is in view. */
    function resize() {
      var r = stage.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
      if (!w || !h || (w === W && h === H)) return;
      var cx = W ? (W / 2 - view.x) / view.k : 0, cy = H ? (H / 2 - view.y) / view.k : 0, was = W;
      W = w; H = h;
      if (!g.placed) place(g, W / Math.max(1, H - 44));
      keepClear = Array.prototype.map.call(stage.querySelectorAll('.kg__zoom, .kg__hint'), function (el) {
        var b = el.getBoundingClientRect();
        return b.width ? { x0: b.left - r.left - 6, y0: b.top - r.top - 6, x1: b.right - r.left + 6, y1: b.bottom - r.top + 6 } : { x0: 0, y0: 0, x1: 0, y1: 0 };
      });
      svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      if (view.fit || !was) { var f = fitView(); if (!keep.view || view.fit) view = f; }
      else { view.x = W / 2 - cx * view.k; view.y = H / 2 - cy * view.k; }
      draw();
    }
    applyHidden();
    resize();
    side.innerHTML = sideHTML(keep.sel);
    if (keep.sel >= 0) light(keep.sel);
    if (window.ResizeObserver) new window.ResizeObserver(resize).observe(stage);
    else window.addEventListener('resize', resize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { widths = {}; later(); });
    CQ.kg.view = function () { return { k: view.k, x: view.x, y: view.y, w: W, h: H, sel: keep.sel }; };   /* for the tests */
  }

  CQ.kg = { build: build, place: place, html: html, mount: mount, names: namesIn, keys: keysOf, category: category, kindLine: kindLine, swatch: swatch, order: ORDER };
})();
