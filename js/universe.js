/* The research universe in Analytics: papers from every field, placed by what they are about, with the work listed on
   The Grove among them. tools/universe/build.py makes the map every week from OpenAlex and publishes it on the
   universe-data branch of the repository; this file loads it, draws it with WebGL, and answers the pointer and the
   keyboard.

   What it keeps from the knowledge graph (js/knowledge.js, which still builds The Grove's own graph, and is drawn in
   its place when the map cannot be loaded): every paper, preprint and dataset listed on The Grove, and the members who
   wrote, shared or use them, each placed among the papers it is most like, with lines to what it is joined to when it
   is chosen; the panel of everything a choice joins; Show your own work; finding by name; the keyboard; and the same
   figures as tables.

   What the map adds, after the LLM Universe: continents to show alone, filters (peer reviewed venues, rising stars,
   outliers, sparse regions, an organisation), the years to play through, and brightness that compares each paper
   with its own cohort. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = function (s) { return CQ.esc(s); };
  var num = function (n) { return CQ.num(n); };

  var CFG = window.COLLOQUY_CONFIG || {};
  var DATA = CFG.universeData || 'https://raw.githubusercontent.com/dgodorozha/the-grove/universe-data/';
  var OA = 'https://api.openalex.org';
  /* The flags in points.bin, as tools/universe/build.py writes them. */
  var PEER = 1, REPO = 2, RETRACTED = 4, OUTLIER = 8, OPEN = 16, REVIEW = 64;
  var NONE16 = 65535, NONE32 = 4294967295;
  /* One colour per continent, by its id in the data: twelve hues spaced round the wheel at about the same lightness,
     and a pale grey for mathematics. The names on the map, the list and every tooltip say the same, so colour is
     never the only way to tell continents apart. */
  var COLOURS = { medicine: '#7783FF', life: '#9ADB45', mind: '#F475D4', ecology: '#0FD3C3', earth: '#FD9F07', physics: '#02CCF2',
    chemistry: '#FE6C8F', engineering: '#EEC804', computing: '#BF82FF', maths: '#D9DFE5', economics: '#04D989', society: '#FF8D65', humanities: '#41A3FE' };
  var SKY = '#03100A';
  var GROVE = { paper: '#D28E05', preprint: '#338CED', dataset: '#E24D8B', person: '#E3EEE7' };
  var LAYERS = [['paper', 'Papers'], ['preprint', 'Preprints'], ['dataset', 'Datasets'], ['person', 'People']];

  /* Words --------------------------------------------------------------------------------------- */
  function fold(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function clip(s, n) { s = String(s || ''); return s.length <= n ? s : s.slice(0, n - 1).replace(/[\s,;:.]+\S*$/, '') + '…'; }
  function plural(n, one, many) { return CQ.plural(n, one, many); }
  function rgb(hex) { return [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255]; }
  function lighter(hex, t) { return 'rgb(' + rgb(hex).map(function (v) { return Math.round((v + (1 - v) * t) * 255); }).join(',') + ')'; }
  function colourOf(c) { var k = U && U.meta.continents[c]; return (k && COLOURS[k.id]) || '#D9DFE5'; }
  /* A paper's citations against its cohort, in words: 'top 1% of its cohort'. */
  function cohort(p) {
    if (p === 255) return '';
    var top = Math.max(1, Math.ceil((1 - p / 254) * 100));
    return top <= 50 ? 'top ' + top + '% of its cohort' : 'in the lower half of its cohort';
  }
  var STOP = {};
  ('the of and in for on with to an by from at as is are be this that its their using based via into between among under over than or not ' +
   'new study analysis effect effects case use toward towards within during after before through about against across can how what when why ' +
   'non two one three first results result approach method methods model models paper review data').split(' ').forEach(function (w) { STOP[w] = 1; });
  function tokens(s) {
    var out = [], parts = fold(s).split(/[^a-z0-9]+/);
    for (var i = 0; i < parts.length; i++) {
      var w = parts[i];
      if (w.length < 3 || STOP[w] || /^\d+$/.test(w)) continue;
      if (w.length > 4 && w.charAt(w.length - 1) === 's' && w.charAt(w.length - 2) !== 's') w = w.slice(0, -1);
      out.push(w);
    }
    return out;
  }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* Loading ----------------------------------------------------------------------------------------- */
  var U = null, loading = null, textLoading = null, orgsLoading = null;
  function fail(message, notReady) { var e = new Error(message); e.notReady = !!notReady; return e; }
  function gunzip(url, tick) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw fail('The map could not be loaded (' + r.status + ').');
      if (typeof DecompressionStream === 'undefined') throw fail('This browser cannot open the map, because it cannot unpack compressed files. A recent browser can.');
      var body = r.body;
      if (tick && typeof TransformStream !== 'undefined') body = body.pipeThrough(new TransformStream({ transform: function (c, ctl) { tick(c.byteLength); ctl.enqueue(c); } }));
      return new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    });
  }
  function json(buf) { return JSON.parse(new TextDecoder().decode(buf)); }
  function fileUrl(f) { return DATA + f.name + '?v=' + encodeURIComponent(f.sha || ''); }
  function load(progress) {
    if (U) return Promise.resolve(U);
    if (!loading) {
      loading = fetch(DATA + 'manifest.json', { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw fail('The map has not been published yet.', true);
        return r.json();
      }).then(function (man) {
        if (!man.files || !man.files.meta || !man.files.points) throw fail('The map has not been built yet.', true);
        var f = man.files, total = (f.meta.bytes + f.points.bytes) || 1, got = 0;
        var tick = function (n) { got += n; if (progress) progress(Math.min(1, got / total)); };
        return Promise.all([gunzip(fileUrl(f.meta), tick).then(json), gunzip(fileUrl(f.points), tick)]).then(function (r) { U = prepare(man, r[0], r[1]); return U; });
      });
      loading.catch(function () { loading = null; });
    }
    return loading;
  }
  function loadText() {
    if (U.text) return Promise.resolve(U.text);
    if (!textLoading) {
      textLoading = gunzip(fileUrl(U.man.files.text)).then(json).then(function (t) { U.text = t; return t; });
      textLoading.catch(function () { textLoading = null; });
    }
    return textLoading;
  }
  function loadOrgs() {
    if (U.orgs) return Promise.resolve(U.orgs);
    if (!orgsLoading) {
      orgsLoading = gunzip(fileUrl(U.man.files.orgs)).then(function (buf) {
        var count = new DataView(buf).getUint32(0, true);
        U.orgs = { off: new Uint32Array(buf, 4, count + 1), data: new Uint8Array(buf, 4 + 4 * (count + 1)) };
        return U.orgs;
      });
      orgsLoading.catch(function () { orgsLoading = null; });
    }
    return orgsLoading;
  }
  /* points.bin: four bytes giving the length of a JSON header, the header (how many points, and where each column
     starts), then the columns. */
  function prepare(man, meta, buf) {
    var hl = new DataView(buf).getUint32(0, true), head = json(buf.slice(4, 4 + hl)), base = 4 + hl, n = head.n, col = {};
    var T = { u8: Uint8Array, u16: Uint16Array, u32: Uint32Array };
    head.cols.forEach(function (c) { col[c[0]] = new T[c[1]](buf, base + c[2], n); });
    var ew = meta.extent.w, eh = meta.extent.h, x = new Float32Array(n), y = new Float32Array(n), pos = new Uint16Array(2 * n), cont = new Uint8Array(n), fc = {};
    Object.keys(meta.fields).forEach(function (f) { fc[f] = meta.fields[f].c; });
    for (var i = 0; i < n; i++) {
      var px = col.x[i], py = col.y[i];
      pos[2 * i] = px; pos[2 * i + 1] = py;
      x[i] = px / 65535 * ew; y[i] = py / 65535 * eh;
      var c = fc[col.field[i]]; cont[i] = c === undefined ? 0 : c;
    }
    var built = Number(String(meta.built || '').slice(0, 4)) || new Date().getFullYear();
    var u = { man: man, meta: meta, n: n, ew: ew, eh: eh, x: x, y: y, pos: pos, cont: cont, field: col.field, sub: col.sub, topic: col.topic,
      year: col.year, pct: col.pct, flags: col.flags, cites: col.cites, inst: col.inst, y0: meta.years[0], y1: meta.years[1], built: built, risingFrom: built - 1,
      vis: new Uint8Array(n), text: null, orgs: null };
    u.grid = grid(u);
    return u;
  }
  function rising(u, i) { return u.year[i] >= u.risingFrom && u.pct[i] >= 242 && u.pct[i] !== 255; }
  /* A grid over the map, for finding the dot under the pointer. */
  function grid(u) {
    var gw = 256, cs = u.ew / gw, gh = Math.max(1, Math.ceil(u.eh / cs) + 1), cells = gw * gh, n = u.n, i;
    var start = new Uint32Array(cells + 1), cell = new Uint32Array(n), items = new Uint32Array(n);
    for (i = 0; i < n; i++) { var c = Math.min(gh - 1, Math.floor(u.y[i] / cs)) * gw + Math.min(gw - 1, Math.floor(u.x[i] / cs)); cell[i] = c; start[c + 1]++; }
    for (i = 0; i < cells; i++) start[i + 1] += start[i];
    var at = start.slice(0, cells);
    for (i = 0; i < n; i++) items[at[cell[i]]++] = i;
    return { gw: gw, gh: gh, cs: cs, start: start, items: items };
  }
  function nearest(u, wx, wy, rw, ok) {
    var g2 = u.grid, cs = g2.cs, best = -1, bd = rw * rw;
    var x0 = Math.max(0, Math.floor((wx - rw) / cs)), x1 = Math.min(g2.gw - 1, Math.floor((wx + rw) / cs));
    var y0 = Math.max(0, Math.floor((wy - rw) / cs)), y1 = Math.min(g2.gh - 1, Math.floor((wy + rw) / cs));
    for (var cy = y0; cy <= y1; cy++) for (var cx = x0; cx <= x1; cx++) {
      var c = cy * g2.gw + cx;
      for (var p = g2.start[c]; p < g2.start[c + 1]; p++) {
        var i = g2.items[p], dx = u.x[i] - wx, dy = u.y[i] - wy, d = dx * dx + dy * dy;
        if (d < bd && ok(i)) { bd = d; best = i; }
      }
    }
    return best;
  }
  /* The papers nearest a place on the map, nearest first. */
  function around(u, wx, wy, k, ok) {
    var found = [], r = u.grid.cs * 1.5;
    while (found.length < k && r < Math.max(u.ew, u.eh)) {
      found = [];
      var g2 = u.grid, cs = g2.cs;
      var x0 = Math.max(0, Math.floor((wx - r) / cs)), x1 = Math.min(g2.gw - 1, Math.floor((wx + r) / cs)), y0 = Math.max(0, Math.floor((wy - r) / cs)), y1 = Math.min(g2.gh - 1, Math.floor((wy + r) / cs));
      for (var cy = y0; cy <= y1; cy++) for (var cx = x0; cx <= x1; cx++) {
        var c = cy * g2.gw + cx;
        for (var p = g2.start[c]; p < g2.start[c + 1]; p++) { var i = g2.items[p]; if (ok(i)) found.push(i); }
      }
      r *= 2;
    }
    found.sort(function (a, b) { return (u.x[a] - wx) * (u.x[a] - wx) + (u.y[a] - wy) * (u.y[a] - wy) - (u.x[b] - wx) * (u.x[b] - wx) - (u.y[b] - wy) * (u.y[b] - wy); });
    return found.slice(0, k);
  }
  function orgMembers(k) {
    var o = U.orgs, d = o.data, out = new Uint8Array(U.n), last = -1, v = 0, shift = 0;
    for (var p = o.off[k]; p < o.off[k + 1]; p++) {
      var b = d[p];
      v += (b & 0x7F) * Math.pow(2, shift);
      if (b & 0x80) { shift += 7; continue; }
      last = last + 1 + v; if (last < U.n) out[last] = 1;
      v = 0; shift = 0;
    }
    return out;
  }

  /* The Grove's own work on the map --------------------------------------------------------------------------- */
  /* Each output is placed among the papers whose titles share its most distinctive words (a word shared by fewer
     papers counts for more), at the densest spot among the closest of them; each member among their own work. */
  var placed = {};
  /* The index of title words is built a slice at a time, so that the page stays responsive while it is made. */
  var indexing = null;
  function buildIndex() {
    if (U.index) return Promise.resolve(U.index);
    if (indexing) return indexing;
    indexing = new Promise(function (resolve) {
      var t = U.text.titles, n = t.length, map = new Map(), lens = new Uint8Array(n), total = 0, i = 0;
      (function slice() {
        var stop = Math.min(n, i + 12000);
        for (; i < stop; i++) {
          var w = tokens(t[i]), seen = {}, c = 0;
          for (var j = 0; j < w.length; j++) {
            if (seen[w[j]]) continue;
            seen[w[j]] = 1; c++;
            var list = map.get(w[j]); if (!list) map.set(w[j], list = []);
            list.push(i);
          }
          lens[i] = Math.min(255, c); total += c;
        }
        if (i < n) return setTimeout(slice, 0);
        U.index = { map: map, lens: lens, avg: total / Math.max(1, n), score: new Float32Array(n) };
        resolve(U.index);
      })();
    });
    return indexing;
  }
  function index() { return U.index; }
  function similar(text, k) {
    var ix = index(), n = U.n, sc = ix.score, touched = [], seen = {};
    tokens(text).forEach(function (w) {
      if (seen[w]) return; seen[w] = 1;
      var list = ix.map.get(w);
      if (!list || list.length > n * 0.04) return;
      var idf = Math.log(1 + (n - list.length + 0.5) / (list.length + 0.5));
      for (var p = 0; p < list.length; p++) { var d = list[p]; if (!sc[d]) touched.push(d); sc[d] += idf; }
    });
    var ranked = touched.map(function (d) { return { i: d, raw: sc[d], s: sc[d] / (0.6 + 0.4 * ix.lens[d] / ix.avg) }; });
    touched.forEach(function (d) { sc[d] = 0; });
    ranked.sort(function (a, b) { return b.s - a.s; });
    return ranked.slice(0, k);
  }
  function densest(list, R, xOf, yOf, wOf) {
    var best = null, bw = -1, R2 = R * R;
    list.forEach(function (a) {
      var w = 0;
      list.forEach(function (b) { var dx = xOf(a) - xOf(b), dy = yOf(a) - yOf(b); if (dx * dx + dy * dy <= R2) w += wOf(b); });
      if (w > bw) { bw = w; best = a; }
    });
    var sx = 0, sy = 0, sw = 0, near = [];
    list.forEach(function (b) { var dx = xOf(best) - xOf(b), dy = yOf(best) - yOf(b); if (dx * dx + dy * dy <= R2) { sx += xOf(b) * wOf(b); sy += yOf(b) * wOf(b); sw += wOf(b); near.push(b); } });
    return { x: sx / sw, y: sy / sw, near: near };
  }
  function jitter(key, spot) {
    var h = hash(key), a = (h % 6283) / 1000, r = (0.002 + ((h >>> 13) % 1000) / 1000 * 0.004) * Math.max(U.ew, U.eh);
    spot.x = Math.max(0, Math.min(U.ew, spot.x + Math.cos(a) * r)); spot.y = Math.max(0, Math.min(U.eh, spot.y + Math.sin(a) * r));
    return spot;
  }
  function placeOutput(o) {
    var text = [o.title, o.about || '', o.summary || '', o.topicName || '', o.subject || ''].join(' ');
    var top = similar(text, 24);
    if (!top.length || top[0].raw < 7.5) return null;
    var spot = densest(top, 0.035 * Math.max(U.ew, U.eh), function (a) { return U.x[a.i]; }, function (a) { return U.y[a.i]; }, function (a) { return a.s; });
    spot.near = spot.near.sort(function (a, b) { return b.s - a.s; }).map(function (a) { return a.i; }).slice(0, 8);
    return jitter(o.key, spot);
  }
  function placeGrove() {
    if (!g || !U || !U.text || !U.index) return;
    g.nodes.forEach(function (n) {
      if (!n.out || placed[n.key] !== undefined) return;
      placed[n.key] = placeOutput(n.out);
    });
    g.nodes.forEach(function (n) {
      if (n.kind !== 'person' || !n.member) return;
      var spots = n.links.map(function (e) { var o = e.a === n ? e.b : e.a; return o.out ? placed[o.key] : null; }).filter(Boolean);
      if (spots.length) {
        var s = densest(spots, 0.05 * Math.max(U.ew, U.eh), function (a) { return a.x; }, function (a) { return a.y; }, function () { return 1; });
        placed[n.key] = jitter(n.key, { x: s.x, y: s.y, near: [] });
        return;
      }
      /* No work placed: by the research areas they list, where an area names a topic or subfield on the map. */
      var best = null;
      (n.member.fields || []).forEach(function (f) {
        var q = fold(f).trim(); if (q.length < 3) return;
        U.meta.subfields.concat(U.meta.topics).forEach(function (row) {
          if (fold(row[0]).indexOf(q) !== -1 && (!best || row[2] > best[2])) best = row;
        });
      });
      placed[n.key] = best ? jitter(n.key, { x: best[3], y: best[4], near: [] }) : null;
    });
  }
  function spotOf(n) { return n && placed[n.key] ? placed[n.key] : null; }
  function layerOf(n) { return n.out ? n.out.kind : n.kind; }
  function yearOf(n) { var o = n.out; if (!o) return 0; return o.year || (o.posted ? Number(String(o.posted).slice(0, 4)) : 0) || 0; }

  /* What is kept while the page is drawn again: where the map is looked at from, the choice and the filters. */
  var S = { view: null, sel: null, iso: -1, peer: false, rising: false, outliers: false, gaps: false, org: -1, orgSet: null, group: null, year: Infinity, hidden: {}, rail: null };
  var g = null;
  var live = null;
  function release(l) {
    try { var ext = l.gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (e) { /* already gone */ }
  }

  /* The page ---------------------------------------------------------------------------------------------- */
  function html(graph) {
    if (S.sig !== graph.sig) { if (S.sel && S.sel.t === 'grove') S.sel = null; S.sig = graph.sig; }
    g = graph;
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var icon = '<svg class="uv-icon" viewBox="0 0 16 16" aria-hidden="true"><path class="uv-icon__play" d="M4.5 2.8v10.4L13 8z"/><path class="uv-icon__pause" d="M4 3h3v10H4zM9 3h3v10H9z"/></svg>';
    return '<section class="uv" aria-labelledby="uv-title" data-uv>' +
      '<div class="uv__head"><div><h2 id="uv-title">Research universe</h2><p>Papers from every field, placed by what they are about, with the work listed on The Grove among them.</p></div>' +
        '<p class="uv__sum" data-uv-sum>Loading the map</p></div>' +
      '<div class="uv__panel">' +
        '<details class="uv__rail" open data-uv-rail><summary>Search, continents and filters</summary><div class="uv__railin">' +
          '<div class="uv-find"><label class="sr" for="uv-find">Search the map</label>' +
            '<input id="uv-find" class="uv-input" type="search" placeholder="Search the map" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="uv-results" aria-autocomplete="list">' +
            '<ul id="uv-results" class="uv-results" role="listbox" aria-label="Matches on the map" hidden></ul></div>' +
          '<div class="uv-sec"><h3 class="uv-sec__h">Continents</h3><ul class="uv-conts" data-uv-conts></ul>' +
            '<p class="uv-sec__help">Choose a continent to show it alone, and choose it again to show them all.</p></div>' +
          '<div class="uv-sec"><h3 class="uv-sec__h">Filters</h3>' +
            check('peer', 'Peer reviewed venues only', 'Journals and conference proceedings') +
            check('rising', 'Rising stars only', '<span data-uv-rising-help>Papers from the last two years in the top 5% of their cohort</span>') +
            check('outliers', 'Hide outliers', 'Papers whose field almost none of their nearest neighbours share') +
            check('gaps', 'Show sparse regions', 'Thin patches between busy areas, where little has been written') + '</div>' +
          '<div class="uv-sec"><h3 class="uv-sec__h"><label for="uv-org">Organisation</label></h3>' +
            '<div class="uv-org"><input id="uv-org" class="uv-input" list="uv-orgs" placeholder="A university or institute" autocomplete="off" spellcheck="false">' +
            '<button type="button" class="uv-x" data-uv-org-clear aria-label="Show every organisation" hidden>×</button></div><datalist id="uv-orgs" data-uv-orgs></datalist>' +
            '<p class="uv-sec__help" data-uv-org-note>Lights up the papers with an author there.</p></div>' +
          '<div class="uv-sec"><h3 class="uv-sec__h">On The Grove</h3><div class="uv-layers" role="group" aria-label="Show or hide The Grove’s work on the map" data-uv-layers></div>' +
            '<p class="uv-sec__help" data-uv-grove-note>Placing the work listed on The Grove</p></div>' +
        '</div></details>' +
        '<div class="uv__main">' +
          '<div class="uv__stage" tabindex="0" role="group" aria-label="Map of research papers. Use the arrow keys to move around, plus and minus to zoom, 0 to see the whole map and Escape to clear the choice. The panel beside the map and the tables below it say the same in words.">' +
            '<canvas class="uv-gl" aria-hidden="true"></canvas><canvas class="uv-ov" aria-hidden="true"></canvas><div class="uv-tip" hidden></div>' +
            '<div class="uv__load" data-uv-load role="status"><span>Loading the universe</span><i><b></b></i></div>' +
            '<div class="uv__zoom"><button type="button" class="uv-btn" data-uv-zoom="1.6" aria-label="Zoom in">+</button><button type="button" class="uv-btn" data-uv-zoom="0.625" aria-label="Zoom out">−</button><button type="button" class="uv-btn uv-btn--fit" data-uv-zoom="fit">Whole map</button></div>' +
            '<p class="uv__hint">' + (coarse ? 'Tap a dot to see the paper. Pinch to zoom.' : 'Choose a dot to see the paper. Drag to move around; hold Ctrl and scroll to zoom.') + '</p>' +
          '</div>' +
          '<div class="uv__time"><button type="button" class="uv-play" data-uv-play aria-label="Play the years" aria-pressed="false">' + icon + '</button>' +
            '<label class="sr" for="uv-year">Show papers up to the year</label><input id="uv-year" class="uv-range" type="range" min="2000" max="2027" step="1" value="2027" disabled>' +
            '<output class="uv-readout" for="uv-year" data-uv-readout>All time</output></div>' +
        '</div>' +
        '<aside class="uv__side" aria-live="polite" data-uv-side></aside>' +
      '</div>' +
      '<div data-uv-table></div>' +
      '<p class="uv__note">Each dot is a paper, placed by the meaning of its title and abstract: <span data-uv-method>a sentence embedding (all-MiniLM-L6-v2) reduced to two dimensions with UMAP</span>, so that papers about similar things sit together. The papers are a random sample of English language papers from <a href="https://openalex.org/" target="_blank" rel="noopener">OpenAlex</a> (CC0) published since 2000, drawn from each of its 26 fields in proportion to how much the field publishes, with at least <span data-uv-floor>400</span> from each. Continents group OpenAlex’s fields, and the names on the map stand where each continent, subfield and topic is densest. Brightness compares a paper’s citations with papers of the same type, year and subfield (OpenAlex’s normalised citation percentile), so a new paper can shine as brightly as an old one. Rising stars are papers from the last two years in the top 5% of their cohort. An outlier is a paper whose field is shared by fewer than one in ten of its nearest neighbours. Peer reviewed venues are journals and conference proceedings; preprint servers and repositories are not. Sparse regions are patches of the map with few papers that are surrounded by busier ones. The work listed on The Grove is placed among the papers whose titles share its most distinctive words, and members sit among their own work. <span data-uv-built>The map is rebuilt every week.</span></p>' +
    '</section>';
  }
  function check(key, label, help) {
    return '<label class="uv-check"><input type="checkbox" data-uv-filter="' + key + '"' + (S[key] ? ' checked' : '') + '><span><b>' + label + '</b><small>' + help + '</small></span><em data-uv-count="' + key + '"></em></label>';
  }

  /* When the map cannot be loaded: say why, and draw The Grove's own graph in its place. */
  function fallback(box, root, e) {
    var why = e && e.notReady ? 'The universe map is not ready yet. It is built every week from OpenAlex, and the first build is on its way.' : (e && e.message ? e.message : 'The universe map could not be loaded.');
    var head = '<div class="uv-fallback"><p><b>' + esc(why) + '</b> Until it is, here is how the work listed on The Grove connects.</p></div>';
    box.outerHTML = head + CQ.kg.html(g);
    if (root.querySelector('[data-kg]')) CQ.kg.mount(root);
  }

  function mount(root) {
    var box = root.querySelector('[data-uv]');
    if (!box) return;
    var rail = box.querySelector('[data-uv-rail]');
    if (window.matchMedia && window.matchMedia('(max-width: 820px)').matches && S.rail !== true) rail.removeAttribute('open');
    rail.addEventListener('toggle', function () { S.rail = rail.open; });
    var bar = box.querySelector('[data-uv-load] b');
    load(function (p) { bar.style.width = Math.round(p * 100) + '%'; }).then(function () {
      if (document.body.contains(box)) start(box, root);
    }).catch(function (e) {
      if (window.console) console.warn(e);
      if (document.body.contains(box)) fallback(box, root, e);
    });
  }

  /* Drawing ---------------------------------------------------------------------------------------------- */
  var VS = [
    'attribute vec2 a_pos; attribute float a_col; attribute float a_pct; attribute float a_year; attribute float a_vis;',
    'uniform vec2 u_scale; uniform vec2 u_shift; uniform float u_year; uniform float u_new; uniform float u_size; uniform float u_gain; uniform float u_focus; uniform vec3 u_pal[16];',
    'varying vec4 v_col;',
    'void main() {',
    '  if (a_vis < 0.01 || a_year > u_year) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; v_col = vec4(0.0); return; }',
    '  gl_Position = vec4(a_pos * u_scale + u_shift, 0.0, 1.0);',
    '  float b = a_pct > 0.999 ? 0.3 : a_pct;',
    '  float fresh = a_year >= u_new ? 1.0 : 0.0;',
    '  float lit = a_vis > 0.99 ? u_focus : 0.0;',   /* with an organisation or a place chosen, its papers stand out */
    '  gl_PointSize = u_size * (0.7 + 1.15 * b * b) * (1.0 + 0.9 * fresh) * (1.0 + 0.45 * lit);',
    '  float a = min(1.0, (0.32 + 0.68 * b) * u_gain * a_vis * (1.0 + 0.8 * fresh) * (1.0 + 0.5 * lit));',
    '  vec3 c = mix(u_pal[int(a_col + 0.5)], vec3(1.0), 0.55 * b * b * b * b + 0.35 * fresh);',
    '  v_col = vec4(c * a, a);',
    '}'].join('\n');
  var FS = 'precision mediump float; varying vec4 v_col; void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = v_col * exp(-r * 3.0); }';
  function setupGL(canvas) {
    var gl = null;
    try { gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, depth: false, stencil: false }) || canvas.getContext('experimental-webgl'); } catch (e) { gl = null; }
    if (!gl) return null;
    function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; }
    var p = gl.createProgram();
    try { gl.attachShader(p, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FS)); } catch (e) { if (window.console) console.error(e); return null; }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    gl.useProgram(p);
    var o = { gl: gl, at: {}, un: {}, buf: {} };
    ['a_pos', 'a_col', 'a_pct', 'a_year', 'a_vis'].forEach(function (k) { o.at[k] = gl.getAttribLocation(p, k); });
    ['u_scale', 'u_shift', 'u_year', 'u_new', 'u_size', 'u_gain', 'u_focus'].forEach(function (k) { o.un[k] = gl.getUniformLocation(p, k); });
    o.un.u_pal = gl.getUniformLocation(p, 'u_pal[0]');
    function attr(name, data, size, type, norm, usage) {
      var b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW);
      gl.enableVertexAttribArray(o.at[name]); gl.vertexAttribPointer(o.at[name], size, type, norm, 0, 0);
      o.buf[name] = b;
    }
    attr('a_pos', U.pos, 2, gl.UNSIGNED_SHORT, true);
    attr('a_col', U.cont, 1, gl.UNSIGNED_BYTE, false);
    attr('a_pct', U.pct, 1, gl.UNSIGNED_BYTE, true);
    attr('a_year', U.year, 1, gl.UNSIGNED_SHORT, false);
    attr('a_vis', U.vis, 1, gl.UNSIGNED_BYTE, true, gl.DYNAMIC_DRAW);
    var pal = new Float32Array(48);
    U.meta.continents.forEach(function (c, i) { var v = rgb(COLOURS[c.id] || '#D9DFE5'); pal[3 * i] = v[0]; pal[3 * i + 1] = v[1]; pal[3 * i + 2] = v[2]; });
    gl.uniform3fv(o.un.u_pal, pal);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   /* premultiplied: dense places keep their colour */
    return o;
  }

  /* Everything that answers the pointer, the keyboard and the controls, for one drawing of the page. */
  function start(box, root) {
    var u = U, meta = u.meta;
    var stage = box.querySelector('.uv__stage'), glc = box.querySelector('.uv-gl'), ovc = box.querySelector('.uv-ov'), tip = box.querySelector('.uv-tip');
    var side = box.querySelector('[data-uv-side]'), range = box.querySelector('#uv-year'), readout = box.querySelector('[data-uv-readout]'), play = box.querySelector('[data-uv-play]');
    var find = box.querySelector('#uv-find'), results = box.querySelector('#uv-results'), orgIn = box.querySelector('#uv-org'), orgClear = box.querySelector('[data-uv-org-clear]');
    if (live && live.canvas !== glc && !document.body.contains(live.canvas)) release(live);
    var shownByYear = null, shownCount = u.n;
    computeVis();
    var G = setupGL(glc);
    if (!G) return fallback(box, root, fail('This browser cannot draw the map, because WebGL is turned off or not available.'));
    live = { canvas: glc, gl: G.gl };
    var ctx = ovc.getContext('2d');
    var W = 0, H = 0, dpr = 1, kfit = 1, view = S.view, playing = 0, frame = 0, hover = null, labelBoxes = [], keepClear = [], gaps = null;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.querySelector('[data-uv-load]').hidden = true;
    range.min = u.y0; range.max = u.y1 + 1; range.value = S.year === Infinity ? u.y1 + 1 : S.year; range.disabled = false;
    chrome();

    /* The filters: what each dot shows as (255 shown, 34 stepped back, 0 hidden), and how many are shown. */
    function groupTest() {
      var s = S.group; if (!s) return null;
      var arr = s.kind === 'continent' ? u.cont : s.kind === 'sub' ? u.sub : u.topic, v = s.i;
      return function (i) { return arr[i] === v; };
    }
    function computeVis() {
      var n = u.n, vis = u.vis, f = u.flags, cont = u.cont, iso = S.iso, peer = S.peer, ris = S.rising, out = S.outliers, org = S.orgSet, grp = groupTest();
      var span = u.y1 - u.y0 + 1, by = new Uint32Array(span + 1);
      for (var i = 0; i < n; i++) {
        var v = 255;
        if ((iso >= 0 && cont[i] !== iso) || (peer && !(f[i] & PEER)) || (out && (f[i] & OUTLIER)) || (ris && !rising(u, i))) v = 0;
        else if ((org && !org[i]) || (grp && !grp(i))) v = 34;
        vis[i] = v;
        if (v === 255) by[Math.max(0, Math.min(span - 1, u.year[i] - u.y0))]++;
      }
      for (var y = 1; y < span; y++) by[y] += by[y - 1];
      shownByYear = by; shownCount = by[span - 1];
    }
    function shownUpTo() { return S.year === Infinity ? shownCount : shownByYear[Math.max(0, Math.min(u.y1 - u.y0, S.year - u.y0))]; }
    function refresh() {
      computeVis();
      G.gl.bindBuffer(G.gl.ARRAY_BUFFER, G.buf.a_vis); G.gl.bufferSubData(G.gl.ARRAY_BUFFER, 0, u.vis);
      if (S.sel && S.sel.t === 'paper' && !ok(S.sel.i)) choose(null);
      else if (!S.sel) side.innerHTML = beginHTML();
      gaps = S.gaps ? findGaps() : null;
      tell(); later();
    }
    function ok(i) { return u.vis[i] === 255 && (S.year === Infinity || u.year[i] <= S.year); }
    function okDim(i) { return u.vis[i] > 0 && (S.year === Infinity || u.year[i] <= S.year); }
    function tell() {
      var shown = shownUpTo();
      readout.textContent = (S.year === Infinity ? 'All time' : 'Up to ' + S.year) + ', ' + plural(shown, 'paper', 'papers');
    }

    /* The view: world to screen. */
    function sx(wx) { return wx * view.k + view.x; }
    function sy(wy) { return wy * view.k + view.y; }
    function fitView(b) {
      b = b || { x0: 0, y0: 0, x1: u.ew, y1: u.eh };
      var pad = W < 560 ? 14 : 30, k = Math.min((W - 2 * pad) / Math.max(1, b.x1 - b.x0), (H - 2 * pad) / Math.max(1, b.y1 - b.y0));
      if (b.x1 - b.x0 < u.ew) k = Math.min(k, kfit * 12);
      return { k: k, x: W / 2 - (b.x0 + b.x1) / 2 * k, y: H / 2 - (b.y0 + b.y1) / 2 * k, fit: !arguments.length || b.whole };
    }
    function zoomAt(f, cx, cy) {
      var k = Math.max(kfit * 0.6, Math.min(kfit * 60, view.k * f));
      f = k / view.k;
      view = { k: k, x: cx - (cx - view.x) * f, y: cy - (cy - view.y) * f, fit: false };
      S.view = view; later();
    }
    var flight = 0;
    function fly(to) {
      if (reduce) { view = to; S.view = to.fit ? null : to; return later(); }
      var from = view, t0 = 0, id = ++flight;
      function step(t) {
        if (id !== flight) return;
        if (!t0) t0 = t;
        var p = Math.min(1, (t - t0) / 420), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        var k = Math.exp(Math.log(from.k) + (Math.log(to.k) - Math.log(from.k)) * e);
        /* the centre moves in world space, so that the zoom and the move look like one motion */
        var c0x = (W / 2 - from.x) / from.k, c0y = (H / 2 - from.y) / from.k, c1x = (W / 2 - to.x) / to.k, c1y = (H / 2 - to.y) / to.k;
        var cx = c0x + (c1x - c0x) * e, cy = c0y + (c1y - c0y) * e;
        view = { k: k, x: W / 2 - cx * k, y: H / 2 - cy * k, fit: false };
        draw();
        if (p < 1) window.requestAnimationFrame(step); else { view = to; S.view = to.fit ? null : to; draw(); }
      }
      window.requestAnimationFrame(step);
    }
    function boundsOf(test) {
      var xs = [], ys = [];
      for (var i = 0; i < u.n; i++) if (test(i)) { xs.push(u.x[i]); ys.push(u.y[i]); }
      if (!xs.length) return null;
      xs.sort(function (a, b) { return a - b; }); ys.sort(function (a, b) { return a - b; });
      var q = function (a, p) { return a[Math.max(0, Math.min(a.length - 1, Math.round(p * (a.length - 1))))]; };
      var b = { x0: q(xs, 0.04), x1: q(xs, 0.96), y0: q(ys, 0.04), y1: q(ys, 0.96) }, m = Math.max(u.ew, u.eh) * 0.02;
      if (b.x1 - b.x0 < m) { b.x0 -= m; b.x1 += m; }
      if (b.y1 - b.y0 < m) { b.y0 -= m; b.y1 += m; }
      return b;
    }

    function draw() { frame = 0; drawGL(); drawOverlay(); }
    function later() { if (!frame) frame = window.requestAnimationFrame(draw); }
    function gain(z) { return Math.max(0.45, Math.min(1, 0.62 * Math.pow(150000 / Math.max(5000, shownCount), 0.15) * Math.pow(z, 0.18))); }
    function drawGL() {
      var gl = G.gl;
      if (gl.isContextLost()) return;
      gl.viewport(0, 0, glc.width, glc.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      var z = view.k / kfit;
      gl.uniform2f(G.un.u_scale, u.ew * view.k * 2 / W, -u.eh * view.k * 2 / H);
      gl.uniform2f(G.un.u_shift, view.x * 2 / W - 1, 1 - view.y * 2 / H);
      gl.uniform1f(G.un.u_size, Math.max(1.6, Math.min(8, 2.6 * Math.pow(z, 0.38))) * dpr);
      gl.uniform1f(G.un.u_focus, S.orgSet || S.group ? 1 : 0);
      gl.uniform1f(G.un.u_gain, gain(z));
      gl.uniform1f(G.un.u_year, S.year === Infinity ? 1e5 : S.year);
      gl.uniform1f(G.un.u_new, playing && S.year !== Infinity ? S.year : 1e5);
      gl.drawArrays(gl.POINTS, 0, u.n);
    }

    /* The layer above the dots: sparse regions, The Grove's work and its lines, what is chosen, and the names. */
    var widths = {};
    function width(text, font) { var key = font + '|' + text; if (widths[key] === undefined) { ctx.font = font; widths[key] = ctx.measureText(text).width; } return widths[key]; }
    var FONT_C = '400 17px Fraunces, "Iowan Old Style", Georgia, serif', FONT_S = '500 12px "DM Sans", "Helvetica Neue", Arial, sans-serif', FONT_T = '400 11px "DM Sans", "Helvetica Neue", Arial, sans-serif', FONT_G = '500 12px "DM Sans", "Helvetica Neue", Arial, sans-serif';
    function drawOverlay() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      labelBoxes = [];
      var boxes = keepClear.slice();
      if (gaps) drawGaps();
      var lit = groveFocus(), conts = placeContinents(boxes);
      drawGrove(lit, boxes);
      drawChoice();
      drawNames(boxes, lit);
      conts.forEach(function (c) { c.ls.forEach(function (l, k) { text(l, c.x, c.y0 + c.lh / 2 + k * c.lh, c.font, c.fill, 4); }); });
    }
    function placeContinents(boxes) {
      var out = [], small = W < 560, font = small ? '400 13px Fraunces, "Iowan Old Style", Georgia, serif' : FONT_C, lh = small ? 15 : 19, grp = S.group;
      meta.continents.forEach(function (c, i) {
        if (!c.n || (S.iso >= 0 && S.iso !== i)) return;
        var ls = lines(c.name), x = sx(c.x), y = sy(c.y), w = Math.max.apply(null, ls.map(function (l) { return width(l, font); })), h = ls.length * lh;
        var tries = [[0, 0], [0, h * 0.8], [0, -h * 0.8], [w * 0.4, 0], [-w * 0.4, 0], [0, h * 1.6], [0, -h * 1.6]], b = null, k;
        for (k = 0; k < tries.length; k++) {
          var t = { x0: x + tries[k][0] - w / 2 - 3, y0: y + tries[k][1] - h / 2 - 2, x1: x + tries[k][0] + w / 2 + 3, y1: y + tries[k][1] + h / 2 + 2 };
          if (free(t, boxes)) { b = t; break; }
        }
        if (!b) return;
        boxes.push(b); labelBoxes.push({ b: b, kind: 'continent', i: i });
        ctx.textAlign = 'center';
        out.push({ ls: ls, x: (b.x0 + b.x1) / 2, y0: b.y0 + 2, lh: lh, font: font, fill: lighter(COLOURS[c.id] || '#D9DFE5', grp && grp.kind === 'continent' && grp.i === i ? 0.75 : 0.4) });
      });
      return out;
    }
    function groveFocus() {
      var n = S.sel && S.sel.t === 'grove' ? g.nodes[S.sel.i] : hover && hover.t === 'grove' ? g.nodes[hover.i] : null;
      if (!n) return null;
      var near = {}; near[n.i] = 1;
      n.links.forEach(function (e) { near[(e.a === n ? e.b : e.a).i] = 1; });
      return { n: n, near: near };
    }
    function groveShown(n) {
      if (S.hidden[layerOf(n)] || !spotOf(n)) return false;
      if (S.year !== Infinity && yearOf(n) && yearOf(n) > S.year) return false;
      return true;
    }
    function drawGrove(lit, boxes) {
      if (!g) return;
      if (lit && spotOf(lit.n)) {
        var a = spotOf(lit.n);
        ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        lit.n.links.forEach(function (e) { var o = e.a === lit.n ? e.b : e.a; if (!groveShown(o)) return; var b = spotOf(o); ctx.moveTo(sx(a.x), sy(a.y)); ctx.lineTo(sx(b.x), sy(b.y)); });
        ctx.stroke();
      }
      var order = g.nodes.filter(groveShown).sort(function (a, b) { return (a.kind === 'person' ? 1 : 0) - (b.kind === 'person' ? 1 : 0); });
      order.forEach(function (n) {
        var s = spotOf(n), x = sx(s.x), y = sy(s.y);
        if (x < -10 || y < -10 || x > W + 10 || y > H + 10) return;
        ctx.globalAlpha = lit && !lit.near[n.i] ? 0.35 : 1;
        var person = n.kind === 'person', r = person ? 5.5 : 4.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832);
        ctx.fillStyle = GROVE[layerOf(n)] || GROVE.person; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = SKY; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, r + (person ? 3.5 : 2.2), 0, 6.2832);
        ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.stroke();
        boxes.push({ x0: x - r - 3, y0: y - r - 3, x1: x + r + 3, y1: y + r + 3 });
      });
      ctx.globalAlpha = 1;
    }
    function ring(x, y, r, a) { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(255, 255, 255, ' + a + ')'; ctx.stroke(); }
    function drawChoice() {
      if (hover && hover.t === 'paper') ring(sx(u.x[hover.i]), sy(u.y[hover.i]), 6, 0.7);
      var s = S.sel;
      if (!s) return;
      if (s.t === 'paper') { ring(sx(u.x[s.i]), sy(u.y[s.i]), 8, 1); ring(sx(u.x[s.i]), sy(u.y[s.i]), 13, 0.35); }
      if (s.t === 'grove') { var p = spotOf(g.nodes[s.i]); if (p) ring(sx(p.x), sy(p.y), 12, 1); }
      if (s.t === 'gap' && gaps && gaps.list[s.i]) { var q = gaps.list[s.i]; ring(sx(q.x), sy(q.y), Math.max(12, q.r * view.k), 0.9); }
    }
    function free(b, boxes) {
      if (b.x0 < 4 || b.y0 < 4 || b.x1 > W - 4 || b.y1 > H - 4) return false;
      for (var j = 0; j < boxes.length; j++) { var o = boxes[j]; if (b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0) return false; }
      return true;
    }
    function text(t, x, y, font, fill, halo) {
      ctx.font = font; ctx.lineJoin = 'round'; ctx.textBaseline = 'middle';
      ctx.lineWidth = halo; ctx.strokeStyle = 'rgba(3, 16, 10, 0.92)'; ctx.strokeText(t, x, y);
      ctx.fillStyle = fill; ctx.fillText(t, x, y);
    }
    /* Names: every continent shown, then the largest subfields and topics that fit without touching, more as the map
       is brought closer. A chosen place and what is near a chosen piece of work come first. */
    function lines(name) {
      if (name.length < 24) return [name];
      var words = name.split(' '), best = [name], score = Infinity;
      for (var c = 1; c < words.length; c++) { var a = words.slice(0, c).join(' '), b = words.slice(c).join(' '), d = Math.abs(a.length - b.length); if (d < score) { score = d; best = [a, b]; } }
      return best;
    }
    function drawNames(boxes, lit) {
      var z = view.k / kfit, small = W < 560;
      ctx.textAlign = 'center';
      var grp = S.group;
      if (grp && grp.kind !== 'continent') placeName(grp.kind, grp.i, boxes, true);
      if (lit) {
        g.nodes.forEach(function (n) { if (lit.near[n.i] && groveShown(n)) groveName(n, boxes, n === lit.n); });
      }
      var max = small ? 10 : 30, shown = 0, subMin = u.n * 0.0035 / (z * z), topMin = u.n * 0.0014 / (z * z);
      var subs = meta.subfields, i2;
      if (z >= 1.25 || S.iso >= 0) {
        var order = subOrder();
        for (i2 = 0; i2 < order.length && shown < max; i2++) {
          var s = order[i2], row = subs[s];
          if (row[2] < (S.iso >= 0 ? subMin * 0.4 : subMin)) break;
          if (S.iso >= 0 && meta.fields[row[1]] && meta.fields[row[1]].c !== S.iso) continue;
          if (grp && grp.kind === 'sub' && grp.i === s) continue;
          if (placeName('sub', s, boxes, false)) shown++;
        }
      }
      if (z >= 2.6) {
        var tops = topOrder(), tshown = 0;
        for (i2 = 0; i2 < tops.length && tshown < (small ? 8 : 24); i2++) {
          var t = tops[i2], tr = meta.topics[t];
          if (tr[2] < topMin) break;
          if (S.iso >= 0) { var sr = subs[tr[1]]; if (sr && meta.fields[sr[1]] && meta.fields[sr[1]].c !== S.iso) continue; }
          if (grp && grp.kind === 'topic' && grp.i === t) continue;
          if (placeName('topic', t, boxes, false)) tshown++;
        }
      }
    }
    var subSorted = null, topSorted = null;
    function subOrder() { if (!subSorted) subSorted = meta.subfields.map(function (r, i) { return i; }).sort(function (a, b) { return meta.subfields[b][2] - meta.subfields[a][2]; }); return subSorted; }
    function topOrder() { if (!topSorted) topSorted = meta.topics.map(function (r, i) { return i; }).sort(function (a, b) { return meta.topics[b][2] - meta.topics[a][2]; }); return topSorted; }
    function placeName(kind, i, boxes, strong) {
      var row = kind === 'sub' ? meta.subfields[i] : meta.topics[i], font = kind === 'sub' ? FONT_S : FONT_T;
      var t = clip(row[0], 34), x = sx(row[3]), y = sy(row[4]), w = width(t, font) + 6, h = kind === 'sub' ? 16 : 14;
      if (x < -w || x > W + w || y < -h || y > H + h) return false;
      var b = { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 };
      if (!strong && !free(b, boxes)) return false;
      boxes.push(b); labelBoxes.push({ b: b, kind: kind, i: i });
      text(t, x, y, strong ? FONT_G : font, strong ? '#FFFFFF' : kind === 'sub' ? 'rgba(234, 243, 238, 0.92)' : 'rgba(190, 210, 199, 0.9)', 3);
      return true;
    }
    function groveName(n, boxes, strong) {
      var s = spotOf(n), t = clip(n.label, 40), x = sx(s.x), y = sy(s.y), w = width(t, FONT_G) + 4, h = 15;
      var spots = [[x + 11, y - h / 2], [x - 11 - w, y - h / 2], [x - w / 2, y - 22], [x - w / 2, y + 8]];
      for (var k = 0; k < spots.length; k++) {
        var b = { x0: spots[k][0], y0: spots[k][1], x1: spots[k][0] + w, y1: spots[k][1] + h };
        if (!strong && !free(b, boxes)) continue;
        boxes.push(b);
        ctx.textAlign = 'left';
        text(t, b.x0 + 2, b.y0 + h / 2, FONT_G, strong ? '#FFFFFF' : 'rgba(234, 243, 238, 0.9)', 3);
        ctx.textAlign = 'center';
        return;
      }
    }

    /* Sparse regions: a grid of how many papers are shown in each cell, smoothed; the thin cells that are closed in
       by busier ones (that cannot be reached from the edge of the map through thin cells) are the gaps. */
    function findGaps() {
      var gw = 120, cs = u.ew / gw, gh = Math.max(4, Math.ceil(u.eh / cs)), d = new Float32Array(gw * gh), i, x, y;
      for (i = 0; i < u.n; i++) {
        if (!okDim(i)) continue;
        d[Math.min(gh - 1, Math.floor(u.y[i] / cs)) * gw + Math.min(gw - 1, Math.floor(u.x[i] / cs))]++;
      }
      var tmp = new Float32Array(d.length);
      for (var pass = 0; pass < 2; pass++) {
        for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) { var s = 0, c = 0; for (var dx = -1; dx <= 1; dx++) { var xx = x + dx; if (xx < 0 || xx >= gw) continue; s += d[y * gw + xx]; c++; } tmp[y * gw + x] = s / c; }
        for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) { var s2 = 0, c2 = 0; for (var dy = -1; dy <= 1; dy++) { var yy = y + dy; if (yy < 0 || yy >= gh) continue; s2 += tmp[yy * gw + x]; c2++; } d[y * gw + x] = s2 / c2; }
      }
      var busy = [];
      for (i = 0; i < d.length; i++) if (d[i] > 0.05) busy.push(d[i]);
      if (busy.length < 50) return { list: [], cells: null };
      busy.sort(function (a, b) { return a - b; });
      var thin = busy[Math.floor(busy.length * 0.5)] * 0.12;
      var low = new Uint8Array(d.length);
      for (i = 0; i < d.length; i++) low[i] = d[i] < thin ? 1 : 0;
      var out = new Uint8Array(d.length), queue = [];
      for (x = 0; x < gw; x++) { queue.push(x, (gh - 1) * gw + x); }
      for (y = 0; y < gh; y++) { queue.push(y * gw, y * gw + gw - 1); }
      while (queue.length) {
        var q = queue.pop();
        if (out[q] || !low[q]) continue;
        out[q] = 1;
        var qx = q % gw, qy = (q - qx) / gw;
        if (qx > 0) queue.push(q - 1); if (qx < gw - 1) queue.push(q + 1); if (qy > 0) queue.push(q - gw); if (qy < gh - 1) queue.push(q + gw);
      }
      var label = new Int32Array(d.length).fill(-1), list = [];
      for (i = 0; i < d.length; i++) {
        if (!low[i] || out[i] || label[i] >= 0) continue;
        var cells = [], st = [i]; label[i] = list.length;
        while (st.length) {
          var c3 = st.pop(); cells.push(c3);
          var cx = c3 % gw, cy = (c3 - cx) / gw;
          [cx > 0 ? c3 - 1 : -1, cx < gw - 1 ? c3 + 1 : -1, cy > 0 ? c3 - gw : -1, cy < gh - 1 ? c3 + gw : -1].forEach(function (nb) { if (nb >= 0 && low[nb] && !out[nb] && label[nb] < 0) { label[nb] = list.length; st.push(nb); } });
        }
        if (cells.length < 5) { cells.forEach(function (c4) { label[c4] = -2; }); continue; }
        var mx = 0, my = 0;
        cells.forEach(function (c5) { mx += (c5 % gw + 0.5) * cs; my += (Math.floor(c5 / gw) + 0.5) * cs; });
        mx /= cells.length; my /= cells.length;
        list.push({ x: mx, y: my, r: Math.sqrt(cells.length / Math.PI) * cs, cells: cells.length, area: cells.length * cs * cs, near: nearSubs(mx, my) });
      }
      return { list: list, label: label, gw: gw, gh: gh, cs: cs, low: low, out: out };
    }
    function nearSubs(x, y) {
      var near = around(u, x, y, 60, okDim), count = {};
      near.forEach(function (i) { var s = u.sub[i]; if (s !== NONE16) count[s] = (count[s] || 0) + 1; });
      return Object.keys(count).sort(function (a, b) { return count[b] - count[a]; }).slice(0, 2).map(Number);
    }
    /* A sparse region is filled as one soft shape (a circle round each of its cells, filled together) and outlined
       with a dashed line that follows its edge (marching squares over its cells). */
    var MS = [[], [[3, 2]], [[2, 1]], [[3, 1]], [[0, 1]], [[3, 0], [2, 1]], [[0, 2]], [[3, 0]], [[3, 0]], [[0, 2]], [[0, 3], [1, 2]], [[0, 1]], [[3, 1]], [[2, 1]], [[3, 2]], []];
    function drawGaps() {
      var gp = gaps; if (!gp.list.length) return;
      var cs = gp.cs, r = cs * view.k * 0.72, inGap = function (x, y) { return x >= 0 && y >= 0 && x < gp.gw && y < gp.gh && gp.label[y * gp.gw + x] >= 0 ? 1 : 0; };
      ctx.fillStyle = 'rgba(214, 255, 228, 0.075)';
      ctx.beginPath();
      for (var c = 0; c < gp.label.length; c++) {
        if (gp.label[c] < 0) continue;
        var x = c % gp.gw, y = (c - x) / gp.gw, X = sx((x + 0.5) * cs), Y = sy((y + 0.5) * cs);
        ctx.moveTo(X + r, Y); ctx.arc(X, Y, r, 0, 6.2832);
      }
      ctx.fill();
      ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(214, 255, 228, 0.6)';
      ctx.beginPath();
      var edge = function (x, y, e) {   /* the middle of a side of the square whose top left corner is cell (x, y) */
        var px = e === 0 ? x + 1 : e === 1 ? x + 1.5 : e === 2 ? x + 1 : x + 0.5, py = e === 0 ? y + 0.5 : e === 1 ? y + 1 : e === 2 ? y + 1.5 : y + 1;
        return [sx(px * cs), sy(py * cs)];
      };
      for (var yy = -1; yy < gp.gh; yy++) for (var xx = -1; xx < gp.gw; xx++) {
        var k = inGap(xx, yy) * 8 + inGap(xx + 1, yy) * 4 + inGap(xx + 1, yy + 1) * 2 + inGap(xx, yy + 1);
        MS[k].forEach(function (seg) { var a = edge(xx, yy, seg[0]), b = edge(xx, yy, seg[1]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); });
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
    function gapAt(wx, wy) {
      if (!gaps || !gaps.list.length) return -1;
      var x = Math.floor(wx / gaps.cs), y = Math.floor(wy / gaps.cs);
      if (x < 0 || y < 0 || x >= gaps.gw || y >= gaps.gh) return -1;
      var l = gaps.label[y * gaps.gw + x];
      return l >= 0 ? l : -1;
    }
    function gapName(q) {
      var names = q.near.map(function (s) { return meta.subfields[s] ? meta.subfields[s][0] : ''; }).filter(Boolean);
      return names.length === 2 ? 'Between ' + names[0] + ' and ' + names[1] : names.length ? 'Near ' + names[0] : 'A sparse region';
    }

    /* Choosing ---------------------------------------------------------------------------------------- */
    function choose(sel, centre) {
      S.sel = sel;
      hideTip();
      if (sel && sel.t === 'group') { S.group = { kind: sel.kind, i: sel.i }; computeAndUpload(); }
      else if (S.group && (!sel || sel.t !== 'paper' || !inGroup(sel.i))) { S.group = null; computeAndUpload(); }
      side.innerHTML = sideHTML(sel);
      if (sel && sel.t === 'paper') details(sel.i);
      if (sel && centre) centreOn(sel);
      later();
    }
    function inGroup(i) { var s = S.group; return s && (s.kind === 'continent' ? u.cont[i] : s.kind === 'sub' ? u.sub[i] : u.topic[i]) === s.i; }
    function computeAndUpload() { computeVis(); G.gl.bindBuffer(G.gl.ARRAY_BUFFER, G.buf.a_vis); G.gl.bufferSubData(G.gl.ARRAY_BUFFER, 0, u.vis); gaps = S.gaps ? findGaps() : null; tell(); }
    function centreOn(sel) {
      if (sel.t === 'paper') {
        var k = Math.max(view.k, kfit * 5);
        return fly({ k: k, x: W / 2 - u.x[sel.i] * k, y: H / 2 - u.y[sel.i] * k, fit: false });
      }
      if (sel.t === 'grove') {
        var n = g.nodes[sel.i], p = spotOf(n);
        if (!p) return;
        if (S.hidden[layerOf(n)]) { S.hidden[layerOf(n)] = false; layersChrome(); }
        var spots = [p].concat(n.links.map(function (e) { return spotOf(e.a === n ? e.b : e.a); }).filter(Boolean));
        if (spots.length > 1) {
          var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
          spots.forEach(function (s) { b.x0 = Math.min(b.x0, s.x); b.x1 = Math.max(b.x1, s.x); b.y0 = Math.min(b.y0, s.y); b.y1 = Math.max(b.y1, s.y); });
          var m = Math.max(u.ew, u.eh) * 0.04; b.x0 -= m; b.x1 += m; b.y0 -= m; b.y1 += m;
          return fly(fitView(b));
        }
        var k2 = Math.max(view.k, kfit * 4);
        return fly({ k: k2, x: W / 2 - p.x * k2, y: H / 2 - p.y * k2, fit: false });
      }
      if (sel.t === 'group') { var bb = boundsOf(groupTest()); if (bb) fly(fitView(bb)); }
      if (sel.t === 'gap') { var q = gaps.list[sel.i], k3 = Math.max(view.k, Math.min(kfit * 8, Math.min(W, H) / (q.r * 6))); fly({ k: k3, x: W / 2 - q.x * k3, y: H / 2 - q.y * k3, fit: false }); }
    }

    /* The panel beside the map ---------------------------------------------------------------------------- */
    function pickPaper(i) { return '<button type="button" class="uv-link" data-uv-pick="p:' + i + '">' + esc(clip(u.text ? u.text.titles[i] : 'A paper', 110)) + '</button>'; }
    function pickGrove(n) { return '<button type="button" class="uv-link" data-uv-pick="g:' + n.i + '">' + esc(clip(n.label, 80)) + '</button>'; }
    function pickGroup(kind, i) {
      var name = kind === 'continent' ? meta.continents[i].name : kind === 'sub' ? meta.subfields[i][0] : meta.topics[i][0];
      return '<button type="button" class="uv-link" data-uv-pick="s:' + kind + ':' + i + '">' + esc(name) + '</button>';
    }
    function swatch(c) { return '<i class="uv-dot" style="background:' + colourOf(c) + '" aria-hidden="true"></i>'; }
    function groveSwatch(n) { return '<i class="uv-dot uv-dot--grove" style="background:' + (GROVE[layerOf(n)] || GROVE.person) + '" aria-hidden="true"></i>'; }
    function clearButton() { return '<p class="uv-side__end"><button type="button" class="uv-link uv-link--quiet" data-uv-pick="x">Clear the choice</button></p>'; }
    function list(label, items) { return items.length ? '<div><dt>' + esc(label) + '</dt><dd>' + items.join('') + '</dd></div>' : ''; }
    function sideHTML(sel) {
      if (!sel) return beginHTML();
      if (sel.t === 'paper') return paperHTML(sel.i);
      if (sel.t === 'grove') return groveHTML(g.nodes[sel.i]);
      if (sel.t === 'group') return groupHTML(sel.kind, sel.i);
      if (sel.t === 'gap') return gapHTML(sel.i);
      return beginHTML();
    }
    var risers = null;
    function topRisers() {
      if (risers) return risers;
      var all = [];
      for (var i = 0; i < u.n; i++) if (rising(u, i)) all.push(i);
      all.sort(function (a, b) { return u.pct[b] - u.pct[a] || u.cites[b] - u.cites[a]; });
      risers = all;
      return all;
    }
    function beginHTML() {
      var out = '<p class="uv-side__kind">Where to begin</p><h3 class="uv-side__title">' + esc(plural(u.n, 'paper', 'papers')) + ' from every field</h3>';
      var rs = topRisers().filter(ok).slice(0, 5);
      if (rs.length && u.text) out += '<dl class="uv-side__links">' + list('Rising stars', rs.map(function (i) { return '<span class="uv-row">' + swatch(u.cont[i]) + pickPaper(i) + '</span>'; })) + '</dl>';
      var mine = CQ.me && g && g.byKey['m:' + CQ.me.id];
      if (g && u.text) {
        var count = { paper: 0, preprint: 0, dataset: 0, person: 0 }, missing = 0;
        g.nodes.forEach(function (n) { if (!n.out && !(n.kind === 'person' && n.member)) return; if (spotOf(n)) count[layerOf(n)]++; else if (n.out && placed[n.key] === null) missing++; });
        var said = LAYERS.filter(function (l) { return count[l[0]]; }).map(function (l) { return plural(count[l[0]], l[1].toLowerCase().replace(/s$/, ''), l[1].toLowerCase()); });
        out += '<p class="uv-side__help">' + (said.length ? 'On the map from The Grove: ' + esc(said.join(', ')) + '.' : 'Nothing from The Grove is on the map yet.') +
          (missing ? ' ' + esc(plural(missing, 'piece of work has', 'pieces of work have')) + ' no close match among these papers, and ' + (missing === 1 ? 'is' : 'are') + ' listed in the table below.' : '') + '</p>';
        if (mine && spotOf(mine)) out += '<p><button type="button" class="uv-link uv-link--strong" data-uv-pick="own">Show your own work</button></p>';
      }
      out += '<p class="uv-side__help">Choose a dot to see the paper, or a name on the map to see what is there. Brighter dots are cited more than others of their year and subfield.</p>';
      return out;
    }
    function paperHTML(i) {
      var t = u.text, f = u.flags[i], c = u.cont[i], subRow = meta.subfields[u.sub[i]], topRow = meta.topics[u.topic[i]];
      var title = t ? esc(t.titles[i]) : 'Loading the title';
      var facts = [];
      if (t && t.authors[i]) facts.push(esc(t.authors[i]) + (u.inst[i] !== NONE32 && t.insts[u.inst[i]] ? ' (' + esc(t.insts[u.inst[i]]) + ')' : ''));
      facts.push(esc([u.year[i], plural(u.cites[i], 'citation', 'citations'), cohort(u.pct[i])].filter(Boolean).join(', ')));
      var marks = [];
      if (rising(u, i)) marks.push('<span class="uv-tag uv-tag--star">Rising star</span>');
      if (f & RETRACTED) marks.push('<span class="uv-tag uv-tag--warn">Retracted</span>');
      if (f & PEER) marks.push('<span class="uv-tag">Peer reviewed venue</span>');
      else if (f & REPO) marks.push('<span class="uv-tag">Preprint or repository</span>');
      if (f & REVIEW) marks.push('<span class="uv-tag">Review</span>');
      if (f & OPEN) marks.push('<span class="uv-tag">Open access</span>');
      if (f & OUTLIER) marks.push('<span class="uv-tag">Outlier</span>');
      var path = [pickGroup('continent', c)];
      if (subRow) path.push(pickGroup('sub', u.sub[i]));
      if (topRow) path.push(pickGroup('topic', u.topic[i]));
      var near = around(u, u.x[i], u.y[i], 9, ok).filter(function (j) { return j !== i; }).slice(0, 6);
      var id = t ? t.ids[i] : 0;
      return '<p class="uv-side__kind">' + swatch(c) + esc(meta.fields[u.field[i]] ? meta.fields[u.field[i]].name : 'Paper') + '</p>' +
        '<h3 class="uv-side__title">' + (id ? '<a href="https://openalex.org/W' + id + '" target="_blank" rel="noopener">' + title + '</a>' : title) + '</h3>' +
        '<p class="uv-side__facts">' + facts.join('<br>') + '</p>' +
        (marks.length ? '<p class="uv-tags">' + marks.join('') + '</p>' : '') +
        (f & OUTLIER ? '<p class="uv-side__help">An outlier: fewer than one in ten of its nearest neighbours share its field, so it sits among work from other fields.</p>' : '') +
        '<div data-uv-more class="uv-side__more"></div>' +
        '<dl class="uv-side__links">' + list('Where it sits', ['<span class="uv-path">' + path.join('<span aria-hidden="true">›</span>') + '</span>']) +
          list('Nearest on the map', near.map(function (j) { return '<span class="uv-row">' + swatch(u.cont[j]) + pickPaper(j) + '</span>'; })) + '</dl>' +
        clearButton();
    }
    /* Authors, venue, abstract and links, from OpenAlex when a paper is chosen (a single look up costs nothing). */
    var detailCache = {};
    function details(i) {
      if (!u.text) return;
      var id = u.text.ids[i], key = CFG.openAlexKey;
      var show = function (d) {
        var slot = side.querySelector('[data-uv-more]');
        if (!slot || !S.sel || S.sel.t !== 'paper' || S.sel.i !== i) return;
        slot.innerHTML = moreHTML(d);
      };
      if (detailCache[id]) return show(detailCache[id]);
      var url = OA + '/works/W' + id + '?select=doi,primary_location,authorships,abstract_inverted_index,open_access' + (key ? '&api_key=' + encodeURIComponent(key) : '');
      fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { detailCache[id] = d; show(d); }).catch(function () { /* the panel already says what the map knows */ });
    }
    function moreHTML(d) {
      var out = '', names = (d.authorships || []).map(function (a) { return a.author && a.author.display_name; }).filter(Boolean);
      if (names.length > 1) out += '<p class="uv-side__facts">' + esc(names.slice(0, 12).join(', ')) + (names.length > 12 ? ' and ' + num(names.length - 12) + ' more' : '') + '</p>';
      var src = d.primary_location && d.primary_location.source;
      if (src && src.display_name) out += '<p class="uv-side__facts">' + esc(src.display_name) + '</p>';
      var inv = d.abstract_inverted_index;
      if (inv) {
        var at = [];
        Object.keys(inv).forEach(function (w) { inv[w].forEach(function (p) { at[p] = w; }); });
        var abs = at.filter(Boolean).join(' ');
        if (abs) out += '<details class="uv-abs"><summary>' + esc(clip(abs, 220)) + '</summary><p>' + esc(abs) + '</p></details>';
      }
      var links = [];
      if (/^https:\/\/doi\.org\/10\./.test(d.doi || '')) links.push('<a href="' + esc(d.doi) + '" target="_blank" rel="noopener">Publisher’s page (DOI)</a>');
      var oa = d.open_access && d.open_access.oa_url;
      if (/^https?:\/\//.test(oa || '')) links.push('<a href="' + esc(oa) + '" target="_blank" rel="noopener">Free to read</a>');
      if (links.length) out += '<p class="uv-side__facts uv-side__go">' + links.join(' ') + '</p>';
      return out;
    }
    function groupHTML(kind, i) {
      var test = kind === 'continent' ? function (j) { return u.cont[j] === i; } : kind === 'sub' ? function (j) { return u.sub[j] === i; } : function (j) { return u.topic[j] === i; };
      var n = 0, rise = 0, peer = 0, best = [], j;
      for (j = 0; j < u.n; j++) {
        if (!test(j)) continue;
        n++;
        if (rising(u, j)) rise++;
        if (u.flags[j] & PEER) peer++;
        if (u.pct[j] !== 255 && okDim(j)) best.push(j);
      }
      best.sort(function (a, b) { return u.pct[b] - u.pct[a] || u.cites[b] - u.cites[a]; });
      var name, kindLine, extra = '', c;
      if (kind === 'continent') {
        var k = meta.continents[i]; c = i; name = k.name; kindLine = 'Continent';
        var fields = k.fields.map(function (f) { return meta.fields[f]; }).filter(Boolean).map(function (f) { return esc(f.name) + ' <small>' + num(f.n) + '</small>'; });
        extra = list('Its fields in OpenAlex', ['<span class="uv-names">' + fields.join(', ') + '</span>']);
        var subs = meta.subfields.map(function (r, s) { return s; }).filter(function (s) { var f = meta.fields[meta.subfields[s][1]]; return f && f.c === i; }).sort(function (a, b) { return meta.subfields[b][2] - meta.subfields[a][2]; }).slice(0, 10);
        extra += list('Largest subfields', subs.map(function (s) { return pickGroup('sub', s); }));
        if (k.total) extra += '<p class="uv-side__help">OpenAlex lists ' + num(k.total) + ' English language papers in this continent since ' + esc(meta.first_year || 2000) + '; the map shows a random ' + num(n) + ' of them.</p>';
      } else if (kind === 'sub') {
        var r = meta.subfields[i]; name = r[0]; c = meta.fields[r[1]] ? meta.fields[r[1]].c : 0; kindLine = 'Subfield of ' + (meta.fields[r[1]] ? meta.fields[r[1]].name : 'research');
        var tops = meta.topics.map(function (t, s) { return s; }).filter(function (s) { return meta.topics[s][1] === i; }).sort(function (a, b) { return meta.topics[b][2] - meta.topics[a][2]; }).slice(0, 10);
        extra = list('Its largest topics', tops.map(function (s) { return pickGroup('topic', s); }));
      } else {
        var tr = meta.topics[i], sr = meta.subfields[tr[1]]; name = tr[0]; c = sr && meta.fields[sr[1]] ? meta.fields[sr[1]].c : 0;
        kindLine = 'Topic in ' + (sr ? sr[0] : 'research');
        if (sr) extra = list('Part of', [pickGroup('sub', tr[1])]);
      }
      var facts = [plural(n, 'paper', 'papers') + ' on the map', n ? Math.round(peer / n * 100) + '% in peer reviewed venues' : '', rise ? plural(rise, 'rising star', 'rising stars') : ''].filter(Boolean);
      return '<p class="uv-side__kind">' + swatch(c) + esc(kindLine) + '</p><h3 class="uv-side__title">' + esc(name) + '</h3>' +
        '<p class="uv-side__facts">' + esc(facts.join(', ')) + '</p>' +
        (kind === 'continent' ? '<p><button type="button" class="uv-link" data-uv-pick="iso:' + i + '">' + (S.iso === i ? 'Show every continent' : 'Show this continent alone') + '</button></p>' : '') +
        '<dl class="uv-side__links">' + (u.text ? list('Most cited for their cohort', best.slice(0, 6).map(function (b) { return '<span class="uv-row">' + swatch(u.cont[b]) + pickPaper(b) + '</span>'; })) : '') + extra + '</dl>' +
        clearButton();
    }
    function gapHTML(i) {
      var q = gaps && gaps.list[i];
      if (!q) return beginHTML();
      var near = around(u, q.x, q.y, 8, ok);
      return '<p class="uv-side__kind">Sparse region</p><h3 class="uv-side__title">' + esc(gapName(q)) + '</h3>' +
        '<p class="uv-side__help">Few of the papers shown sit here, though busier areas surround it: a patch where work is thin, or a meeting point of fields that few papers reach.</p>' +
        '<dl class="uv-side__links">' + list('Its neighbours', q.near.map(function (s) { return pickGroup('sub', s); })) +
          (u.text ? list('Papers at its edge', near.map(function (j) { return '<span class="uv-row">' + swatch(u.cont[j]) + pickPaper(j) + '</span>'; })) : '') + '</dl>' + clearButton();
    }
    /* A piece of The Grove's work or a member: what it is, what it is joined to, and the papers it is most like. */
    function groveHTML(n) {
      var kg = CQ.kg, o = n.out, facts = [], title = esc(n.label);
      var link = o ? o.url : n.href || (n.journal && n.journal.url) || '';
      if (link && /^(https?:|#\/)/.test(link)) title = '<a href="' + esc(link) + '"' + (/^https?:/.test(link) ? ' target="_blank" rel="noopener"' : '') + '>' + title + '</a>';
      if (o) {
        if (o.kind === 'paper') {
          if (o.authorList) facts.push(esc(o.authorList));
          facts.push(esc([o.venue, o.year].filter(Boolean).join(', ')));
          if (o.cited) facts.push('Cited ' + plural(o.cited, 'time', 'times'));
          if (o.retracted) facts.push('<span class="uv-flag">Retracted</span>');
          if (o.alsoPreprint) facts.push('Also a preprint on arXiv');
        } else if (o.kind === 'preprint') {
          var who = o.authors.map(function (a) { return a.name; }).join(', ') + (o.more ? ' and others' : '');
          if (who) facts.push(esc(who));
          facts.push(esc(['arXiv' + (o.code ? ' ' + o.code : ''), o.posted ? 'listed ' + CQ.dateRange(o.posted) : ''].filter(Boolean).join(', ')));
        } else {
          if (o.about) facts.push(esc(clip(o.about, 220)));
          facts.push(esc([o.format, o.licence, o.size, o.year].filter(Boolean).join(', ')));
        }
      } else if (n.member) {
        if (n.sub) facts.push(esc(n.sub));
        if (n.member.fields && n.member.fields.length) facts.push('Works on ' + esc(n.member.fields.join(', ')));
      }
      var groups = {};
      n.links.forEach(function (e) { var other = e.a === n ? e.b : e.a, label = e.a === n ? e.la : e.lb; (groups[label] = groups[label] || []).push(other); });
      var order = kg.order || [];
      var lists = Object.keys(groups).sort(function (a, b) { return (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99); }).map(function (label) {
        var items = groups[label].sort(function (a, b) { return b.degree - a.degree || a.label.localeCompare(b.label); }), shown = items.slice(0, 20);
        return '<div><dt>' + esc(label) + '</dt><dd>' + shown.map(function (m) { return spotOf(m) || m.out || m.member ? pickGrove(m) : '<span class="uv-names">' + esc(clip(m.label, 80)) + '</span>'; }).join('') +
          (items.length > shown.length ? '<span class="uv-names">and ' + num(items.length - shown.length) + ' more</span>' : '') + '</dd></div>';
      }).join('');
      if (o && o.unshown && o.unshown.length) lists += list(o.kind === 'dataset' ? 'Also named' : 'Also by', ['<span class="uv-names">' + esc(o.unshown.join(', ') + (o.more ? ' and others' : '')) + '</span>']);
      var p = spotOf(n), where = '';
      if (p && p.near && p.near.length && u.text) where = list('Papers most like it on the map', p.near.slice(0, 6).map(function (j) { return '<span class="uv-row">' + swatch(u.cont[j]) + pickPaper(j) + '</span>'; }));
      else if (!p && placed[n.key] === null) where = '<p class="uv-side__help">Not on the map: too few of the papers on it share enough of its words to place it.</p>';
      return '<p class="uv-side__kind">' + groveSwatch(n) + esc(kg.kindLine ? kg.kindLine(n) : 'On The Grove') + '</p><h3 class="uv-side__title">' + title + '</h3>' +
        (facts.length ? '<p class="uv-side__facts">' + facts.filter(Boolean).join('<br>') + '</p>' : '') +
        '<dl class="uv-side__links">' + lists + where + '</dl>' + clearButton();
    }

    /* The controls ---------------------------------------------------------------------------------------- */
    function chrome() {
      var sum = box.querySelector('[data-uv-sum]');
      var groveCount = g ? g.outputs : 0;
      sum.textContent = plural(u.n, 'paper', 'papers') + ' from every field, in ' + meta.continents.length + ' continents, ' + num(meta.subfields.length) + ' subfields and ' + num(meta.topics.length) + ' topics' +
        (groveCount ? ', with the ' + plural(groveCount, 'paper, preprint or dataset', 'papers, preprints and datasets') + ' listed on The Grove among them' : '');
      box.querySelector('[data-uv-conts]').innerHTML = meta.continents.map(function (c, i) {
        return '<li><button type="button" class="uv-cont" data-uv-iso="' + i + '" aria-pressed="' + (S.iso === i) + '"' + (c.n ? '' : ' disabled') + '>' + swatch(i) + '<span>' + esc(c.name) + '</span><small>' + num(c.n) + '</small></button></li>';
      }).join('');
      var help = box.querySelector('[data-uv-rising-help]');
      if (help) help.textContent = 'Papers from ' + u.risingFrom + ' and ' + u.built + ' in the top 5% of their cohort';
      var counts = { peer: meta.stats && meta.stats.peer, rising: topRisers().length, outliers: meta.stats && meta.stats.outliers };
      Object.keys(counts).forEach(function (k2) { var el = box.querySelector('[data-uv-count="' + k2 + '"]'); if (el && counts[k2] !== undefined) el.textContent = num(counts[k2]); });
      var method = box.querySelector('[data-uv-method]');
      if (method && meta.model === 'tfidf-svd') method.textContent = 'the words they share (TF-IDF, reduced with SVD) brought down to two dimensions with UMAP';
      if (method && meta.model === 'synthetic') method.textContent = 'made up places, for working on the page';
      var floor = box.querySelector('[data-uv-floor]'); if (floor && meta.min_per_field) floor.textContent = num(meta.min_per_field);
      var built = box.querySelector('[data-uv-built]');
      if (built && meta.built) built.textContent = 'The map is rebuilt every week; this one was made on ' + CQ.dateRange(meta.built.slice(0, 10)) + '.';
      /* Organisations: The Grove's universities first, where the map has them, then the rest by size. */
      var ours = {}, rows = meta.orgs || [], byRor = {}, byName = {};
      rows.forEach(function (r, k) { if (r[1]) byRor[String(r[1]).toLowerCase()] = k; byName[fold(r[0])] = k; });
      if (g) g.nodes.forEach(function (n) {
        var inst = n.inst; if (!inst) return;
        var ror = String(inst.ror || '').replace(/\/+$/, '').split('/').pop().toLowerCase(), k = ror && byRor[ror] !== undefined ? byRor[ror] : byName[fold(inst.name)];
        if (k !== undefined) ours[k] = 1;
      });
      var first = Object.keys(ours).map(Number), rest = [];
      for (var k = 0; k < rows.length && rest.length < 2500; k++) if (!ours[k]) rest.push(k);
      box.querySelector('[data-uv-orgs]').innerHTML = first.concat(rest).map(function (k2) { return '<option value="' + esc(rows[k2][0]) + '"></option>'; }).join('');
      if (S.org >= 0 && rows[S.org]) { orgIn.value = rows[S.org][0]; orgClear.hidden = false; orgNote(); }
      layersChrome();
      table();
      tell();
    }
    function layersChrome() {
      var el = box.querySelector('[data-uv-layers]'), count = { paper: 0, preprint: 0, dataset: 0, person: 0 }, missing = 0;
      if (g) g.nodes.forEach(function (n) { if (!n.out && !(n.kind === 'person' && n.member)) return; if (spotOf(n)) count[layerOf(n)]++; else if (n.out && placed[n.key] === null) missing++; });
      el.innerHTML = LAYERS.map(function (l) {
        return '<button type="button" class="uv-chip" data-uv-layer="' + l[0] + '" aria-pressed="' + !S.hidden[l[0]] + '"><i class="uv-dot uv-dot--grove" style="background:' + GROVE[l[0]] + '" aria-hidden="true"></i><span>' + l[1] + '</span><small>' + num(count[l[0]]) + '</small></button>';
      }).join('');
      var note = box.querySelector('[data-uv-grove-note]');
      if (note) note.textContent = !u.index && g && g.outputs ? 'Placing the work listed on The Grove' : missing ? plural(missing, 'piece of work is', 'pieces of work are') + ' not on the map, having no close match among these papers.' : 'Each is placed among the papers it is most like.';
    }
    function orgNote() {
      var note = box.querySelector('[data-uv-org-note]'), row = (meta.orgs || [])[S.org];
      note.textContent = row ? plural(row[3], 'paper', 'papers') + ' on the map have an author at ' + row[0] + '.' : 'Lights up the papers with an author there.';
    }
    function setOrg(name) {
      var rows = meta.orgs || [], q = fold(name).trim(), k = -1;
      if (q) rows.some(function (r, i) { if (fold(r[0]) === q) { k = i; return true; } return false; });
      if (q && k < 0) { CQ.toast('No organisation of that name has papers on the map'); return; }
      if (k < 0) { S.org = -1; S.orgSet = null; orgIn.value = ''; orgClear.hidden = true; orgNote(); return refresh(); }
      loadOrgs().then(function () { S.org = k; S.orgSet = orgMembers(k); orgClear.hidden = false; orgNote(); refresh(); })
        .catch(function () { CQ.toast('The list of organisations could not be loaded'); });
    }
    function table() {
      var slot = box.querySelector('[data-uv-table]');
      var rows = meta.continents.map(function (c, i) {
        var peer = 0, rise = 0;
        for (var j = 0; j < u.n; j++) if (u.cont[j] === i) { if (u.flags[j] & PEER) peer++; if (rising(u, j)) rise++; }
        return '<tr><th scope="row">' + esc(c.name) + '</th><td class="num">' + num(c.n) + '</td><td class="num">' + (u.n ? (c.n / u.n * 100).toFixed(1) + '%' : '') + '</td><td class="num">' + num(rise) + '</td><td class="num">' + (c.n ? Math.round(peer / c.n * 100) + '%' : '') + '</td><td class="num">' + (c.total ? num(c.total) : '') + '</td></tr>';
      }).join('');
      var grove = '';
      if (g && u.text) {
        var items = g.nodes.filter(function (n) { return n.out; }).map(function (n) {
          var p = spotOf(n), where = placed[n.key] === null ? 'Not on the map' : 'Being placed';
          if (p) { var near = around(u, p.x, p.y, 1, okDim)[0]; if (near !== undefined && meta.topics[u.topic[near]]) where = meta.topics[u.topic[near]][0] + ', ' + (meta.subfields[u.sub[near]] ? meta.subfields[u.sub[near]][0] : ''); }
          return '<tr><th scope="row">' + esc(clip(n.label, 100)) + '</th><td>' + esc(CQ.kg.kindLine ? CQ.kg.kindLine(n) : n.kind) + '</td><td>' + esc(where) + '</td></tr>';
        }).join('');
        if (items) grove = '<h3 class="uv-table__h">The Grove’s work on the map</h3><table><thead><tr><th scope="col">Title</th><th scope="col">Kind</th><th scope="col">Where it sits</th></tr></thead><tbody>' + items + '</tbody></table>';
      }
      var open = slot.querySelector('details') && slot.querySelector('details').open;
      slot.innerHTML = '<details class="tableview uv__table"' + (open ? ' open' : '') + '><summary>Show as tables</summary>' +
        '<h3 class="uv-table__h">Continents</h3><table><thead><tr><th scope="col">Continent</th><th scope="col" class="num">Papers on the map</th><th scope="col" class="num">Share</th><th scope="col" class="num">Rising stars</th><th scope="col" class="num">In peer reviewed venues</th><th scope="col" class="num">In OpenAlex since ' + esc(meta.first_year || 2000) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        grove + '</details>';
    }

    /* Finding: places by name, The Grove's work and members, and paper titles (the most cited for their cohort first). */
    var folded = null, byPct = null, found = [], active = -1, findTimer = 0;
    function searchAll(q) {
      var f = fold(q).replace(/\s+/g, ' ').trim();
      if (f.length < 2) return [];
      var words = f.split(' '), has = function (s) { for (var w = 0; w < words.length; w++) if (s.indexOf(words[w]) === -1) return false; return true; };
      var rank = function (name) { var s = fold(name); return s === f ? 0 : s.indexOf(f) === 0 ? 1 : (' ' + s).indexOf(' ' + words[0]) !== -1 ? 2 : 3; };
      var places = [];
      meta.continents.forEach(function (c, i) { if (has(fold(c.name))) places.push({ t: 'group', kind: 'continent', i: i, name: c.name, sub: 'Continent', n: c.n, r: rank(c.name) }); });
      meta.subfields.forEach(function (r, i) { if (has(fold(r[0]))) places.push({ t: 'group', kind: 'sub', i: i, name: r[0], sub: 'Subfield', n: r[2], r: rank(r[0]) }); });
      meta.topics.forEach(function (r, i) { if (has(fold(r[0]))) places.push({ t: 'group', kind: 'topic', i: i, name: r[0], sub: 'Topic', n: r[2], r: rank(r[0]) }); });
      places.sort(function (a, b) { return a.r - b.r || b.n - a.n; });
      var grove = [];
      if (g) g.nodes.forEach(function (n) { if ((n.out || (n.kind === 'person' && n.member)) && has(fold(n.label))) grove.push({ t: 'grove', i: n.i, name: n.label, sub: n.member ? 'Member of The Grove' : 'On The Grove', r: rank(n.label) }); });
      grove.sort(function (a, b) { return a.r - b.r; });
      var papers = [];
      if (u.text) {
        if (!folded) { folded = u.text.titles.map(fold); byPct = new Uint32Array(u.n); for (var i = 0; i < u.n; i++) byPct[i] = i; byPct.sort(function (a, b) { return (u.pct[b] === 255 ? 0 : u.pct[b]) - (u.pct[a] === 255 ? 0 : u.pct[a]); }); }
        for (var p = 0; p < u.n && papers.length < 8; p++) { var j = byPct[p]; if (has(folded[j])) papers.push({ t: 'paper', i: j, name: u.text.titles[j], sub: String(u.year[j]) + ', ' + (meta.fields[u.field[j]] ? meta.fields[u.field[j]].name : '') }); }
      }
      return places.slice(0, 5).concat(grove.slice(0, 5), papers);
    }
    function showResults() {
      var head = { group: 'Places', grove: 'On The Grove', paper: 'Papers' }, last = '';
      results.innerHTML = found.map(function (r, k) {
        var h = r.t !== last ? '<li class="uv-results__h" role="presentation">' + head[r.t] + '</li>' : '';
        last = r.t;
        return h + '<li role="option" id="uv-opt-' + k + '" class="uv-result" data-uv-res="' + k + '" aria-selected="' + (k === active) + '"><b>' + esc(clip(r.name, 90)) + '</b><small>' + esc(r.sub) + '</small></li>';
      }).join('') || '<li class="uv-results__h" role="presentation">Nothing on the map matches that</li>';
      results.hidden = !find.value.trim() || find.value.trim().length < 2;
      find.setAttribute('aria-expanded', String(!results.hidden));
      if (active >= 0) find.setAttribute('aria-activedescendant', 'uv-opt-' + active); else find.removeAttribute('aria-activedescendant');
    }
    function closeResults() { results.hidden = true; find.setAttribute('aria-expanded', 'false'); find.removeAttribute('aria-activedescendant'); active = -1; }
    function takeResult(k) {
      var r = found[k]; if (!r) return;
      closeResults();
      if (r.t === 'group') choose({ t: 'group', kind: r.kind, i: r.i }, true);
      else if (r.t === 'grove') choose({ t: 'grove', i: r.i }, true);
      else choose({ t: 'paper', i: r.i }, true);
    }
    find.addEventListener('input', function () {
      clearTimeout(findTimer);
      findTimer = setTimeout(function () { found = searchAll(find.value); active = -1; showResults(); }, 110);
    });
    find.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!found.length) return;
        e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; showResults();
        var el = results.querySelector('#uv-opt-' + active); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') { e.preventDefault(); found = found.length ? found : searchAll(find.value); takeResult(active >= 0 ? active : 0); }
      else if (e.key === 'Escape') { if (!results.hidden) { e.preventDefault(); closeResults(); } }
    });
    find.addEventListener('blur', function () { setTimeout(closeResults, 150); });
    results.addEventListener('mousedown', function (e) { e.preventDefault(); });
    results.addEventListener('click', function (e) { var li = e.target.closest('[data-uv-res]'); if (li) takeResult(Number(li.getAttribute('data-uv-res'))); });

    orgIn.addEventListener('change', function () { setOrg(orgIn.value); });
    orgIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); setOrg(orgIn.value); } });
    orgClear.addEventListener('click', function () { setOrg(''); orgIn.focus(); });

    /* Clicks on the panel's controls: continents, filters, layers, zoom, play and every pick. */
    box.addEventListener('change', function (e) {
      var t = e.target;
      if (t.hasAttribute && t.hasAttribute('data-uv-filter')) { S[t.getAttribute('data-uv-filter')] = t.checked; refresh(); }
    });
    box.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-uv-iso], [data-uv-layer], [data-uv-zoom], [data-uv-pick], [data-uv-play]') : null;
      if (!t) return;
      if (t.hasAttribute('data-uv-iso')) return isolate(Number(t.getAttribute('data-uv-iso')));
      if (t.hasAttribute('data-uv-layer')) { var l = t.getAttribute('data-uv-layer'); S.hidden[l] = !S.hidden[l]; layersChrome(); if (S.sel && S.sel.t === 'grove' && S.hidden[layerOf(g.nodes[S.sel.i])]) choose(null); return later(); }
      if (t.hasAttribute('data-uv-zoom')) { var z = t.getAttribute('data-uv-zoom'); if (z === 'fit') { fly(fitView()); } else zoomAt(Number(z), W / 2, H / 2); return; }
      if (t.hasAttribute('data-uv-play')) return toggle();
      var v = t.getAttribute('data-uv-pick');
      if (v === 'x') { choose(null); stage.focus({ preventScroll: true }); return; }
      if (v === 'own') { var mine = g.byKey['m:' + CQ.me.id]; if (mine) choose({ t: 'grove', i: mine.i }, true); return; }
      var parts = v.split(':');
      if (parts[0] === 'p') choose({ t: 'paper', i: Number(parts[1]) }, true);
      else if (parts[0] === 'g') { var n = g.nodes[Number(parts[1])]; choose({ t: 'grove', i: n.i }, !!spotOf(n)); }
      else if (parts[0] === 's') choose({ t: 'group', kind: parts[1], i: Number(parts[2]) }, true);
      else if (parts[0] === 'iso') isolate(Number(parts[1]));
    });
    function isolate(i) {
      S.iso = S.iso === i ? -1 : i;
      Array.prototype.forEach.call(box.querySelectorAll('[data-uv-iso]'), function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-uv-iso')) === S.iso)); });
      if (S.group && S.group.kind === 'continent' && S.iso >= 0 && S.group.i !== S.iso) S.group = null;
      refresh();
      if (S.sel && S.sel.t === 'group') side.innerHTML = sideHTML(S.sel);
      if (S.iso >= 0) { var b = boundsOf(function (j) { return u.cont[j] === S.iso; }); if (b) fly(fitView(b)); } else fly(fitView());
    }

    /* The years: the slider, and playing them through, with each year's papers glowing as they arrive. */
    range.addEventListener('input', function () { stop(); setYear(Number(range.value)); });
    function setYear(v) {
      S.year = v > u.y1 ? Infinity : v;
      range.value = S.year === Infinity ? u.y1 + 1 : S.year;
      range.setAttribute('aria-valuetext', S.year === Infinity ? 'All time' : 'Up to ' + S.year);
      if (S.gaps) gaps = findGaps();
      if (S.sel && S.sel.t === 'paper' && !ok(S.sel.i)) choose(null);
      tell(); later();
    }
    function toggle() { if (playing) stop(); else go(); }
    function go() {
      if (S.year === Infinity || S.year >= u.y1) setYear(Math.max(u.y0, u.y1 - 26));
      play.setAttribute('aria-pressed', 'true'); play.setAttribute('aria-label', 'Pause'); play.classList.add('is-playing');
      playing = setInterval(function () {
        if (!document.body.contains(box)) return stop();
        if (S.year === Infinity) return stop();
        setYear(S.year + 1 > u.y1 ? Infinity : S.year + 1);
        if (S.year === Infinity) stop();
      }, reduce ? 900 : 620);
      later();
    }
    function stop() {
      if (playing) clearInterval(playing);
      playing = 0;
      play.setAttribute('aria-pressed', 'false'); play.setAttribute('aria-label', 'Play the years'); play.classList.remove('is-playing');
      later();
    }

    /* The tooltip: the title first, then the year, citations and cohort, the authors and where it sits. */
    function showTip(h, px, py) {
      var lines2 = [], title = '';
      if (h.t === 'paper') {
        var i = h.i, t = u.text;
        title = t ? t.titles[i] : (meta.subfields[u.sub[i]] ? meta.subfields[u.sub[i]][0] : 'A paper');
        lines2.push([u.year[i], plural(u.cites[i], 'citation', 'citations'), cohort(u.pct[i])].filter(Boolean).join(', '));
        if (t && t.authors[i]) lines2.push(t.authors[i] + (u.inst[i] !== NONE32 && t.insts[u.inst[i]] ? ' (' + t.insts[u.inst[i]] + ')' : ''));
        var where = [meta.subfields[u.sub[i]] ? meta.subfields[u.sub[i]][0] : '', meta.fields[u.field[i]] ? meta.fields[u.field[i]].name : ''].filter(Boolean).join(', ');
        var tags = [rising(u, i) ? 'Rising star' : '', u.flags[i] & RETRACTED ? 'Retracted' : '', u.flags[i] & REPO && !(u.flags[i] & PEER) ? 'Preprint' : ''].filter(Boolean);
        lines2.push(where + (tags.length ? '. ' + tags.join(', ') : ''));
      } else if (h.t === 'grove') {
        var n = g.nodes[h.i];
        title = n.label;
        lines2.push((CQ.kg.kindLine ? CQ.kg.kindLine(n) : 'On The Grove') + (yearOf(n) ? ', ' + yearOf(n) : ''));
      } else if (h.t === 'label') {
        var row = h.kind === 'continent' ? meta.continents[h.i] : h.kind === 'sub' ? meta.subfields[h.i] : meta.topics[h.i];
        title = h.kind === 'continent' ? row.name : row[0];
        lines2.push((h.kind === 'continent' ? 'Continent' : h.kind === 'sub' ? 'Subfield' : 'Topic') + ', ' + plural(h.kind === 'continent' ? row.n : row[2], 'paper', 'papers') + ' on the map');
      } else if (h.t === 'gap') {
        title = gapName(gaps.list[h.i]);
        lines2.push('Sparse region');
      }
      tip.textContent = '';
      var b = document.createElement('b'); b.textContent = clip(title, 150); tip.appendChild(b);
      lines2.forEach(function (l) { if (!l) return; var s = document.createElement('span'); s.textContent = l; tip.appendChild(s); });
      tip.hidden = false;
      var tw = tip.offsetWidth, th = tip.offsetHeight, x = px + 16, y = py + 16;
      if (x + tw > W - 8) x = px - tw - 16;
      if (y + th > H - 8) y = py - th - 16;
      tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
    }
    function hideTip() { tip.hidden = true; }

    /* What is under the pointer: a name, then The Grove's work, then a paper, then a sparse region. */
    function hit(px, py) {
      for (var k = labelBoxes.length - 1; k >= 0; k--) { var b = labelBoxes[k].b; if (px >= b.x0 && px <= b.x1 && py >= b.y0 && py <= b.y1) return { t: 'label', kind: labelBoxes[k].kind, i: labelBoxes[k].i }; }
      if (g) {
        var best = null, bd = 100;
        g.nodes.forEach(function (n) { if (!groveShown(n)) return; var s = spotOf(n), dx = sx(s.x) - px, dy = sy(s.y) - py, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = n; } });
        if (best) return { t: 'grove', i: best.i };
      }
      var wx = (px - view.x) / view.k, wy = (py - view.y) / view.k, q = gapAt(wx, wy), r = (q >= 0 ? 4 : W < 560 ? 12 : 8) / view.k;
      var i = nearest(u, wx, wy, r, ok);
      if (i >= 0) return { t: 'paper', i: i };
      if (q >= 0) return { t: 'gap', i: q };
      return null;
    }
    function same(a, b) { return a === b || (a && b && a.t === b.t && a.i === b.i && a.kind === b.kind); }

    var pointers = {}, gesture = null;
    function at(e) { var r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    ovc.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      var p = at(e); pointers[e.pointerId] = p;
      var ids = Object.keys(pointers);
      if (ids.length === 2) { var a = pointers[ids[0]], b = pointers[ids[1]]; gesture = { pinch: Math.hypot(a.x - b.x, a.y - b.y), k: view.k }; return; }
      gesture = { id: e.pointerId, from: p, vx: view.x, vy: view.y, moved: false };
      if (e.pointerType !== 'touch') { try { ovc.setPointerCapture(e.pointerId); } catch (x) { /* not every browser */ } }
    });
    ovc.addEventListener('pointermove', function (e) {
      var p = at(e);
      if (pointers[e.pointerId]) pointers[e.pointerId] = p;
      if (gesture && gesture.pinch) {
        var ids = Object.keys(pointers); if (ids.length < 2) return;
        var a = pointers[ids[0]], b = pointers[ids[1]];
        return zoomAt(gesture.k * Math.hypot(a.x - b.x, a.y - b.y) / gesture.pinch / view.k, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
      if (gesture && gesture.id === e.pointerId) {
        var dx = p.x - gesture.from.x, dy = p.y - gesture.from.y;
        if (!gesture.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        gesture.moved = true; hideTip(); stage.classList.add('is-dragging'); flight++;
        view = { k: view.k, x: gesture.vx + dx, y: gesture.vy + dy, fit: false }; S.view = view; later();
        return;
      }
      if (e.pointerType === 'mouse') {
        var h = hit(p.x, p.y);
        stage.classList.toggle('is-pointing', !!h);
        if (!same(h, hover)) { hover = h; later(); }
        if (h) showTip(h, p.x, p.y); else hideTip();
      }
    });
    function end(e) {
      delete pointers[e.pointerId];
      if (gesture && gesture.pinch) { if (!Object.keys(pointers).length) gesture = null; return; }
      if (!gesture || gesture.id !== e.pointerId) return;
      var g0 = gesture; gesture = null; stage.classList.remove('is-dragging');
      if (e.type === 'pointercancel' || g0.moved) return;
      var p = at(e), h = hit(p.x, p.y);
      if (!h) { hover = null; return choose(null); }
      if (h.t === 'label') return choose({ t: 'group', kind: h.kind, i: h.i }, true);
      choose(h, false);
      if (e.pointerType !== 'mouse') showTip(h, p.x, p.y);   /* no hover on a touch screen: the tap says what it found */
    }
    ovc.addEventListener('pointerup', end);
    ovc.addEventListener('pointercancel', end);
    ovc.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !gesture) { hover = null; hideTip(); stage.classList.remove('is-pointing'); later(); } });
    ovc.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && !e.metaKey) return;                              /* a plain wheel scrolls the page */
      e.preventDefault(); flight++;
      var p = at(e); zoomAt(Math.exp(-e.deltaY * 0.0025), p.x, p.y);
    }, { passive: false });
    ovc.addEventListener('dblclick', function (e) { var p = at(e); flight++; zoomAt(1.8, p.x, p.y); });
    stage.addEventListener('keydown', function (e) {
      if (e.target !== stage) return;
      var step = 70, k = e.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
        flight++;
        view = { k: view.k, x: view.x + (k === 'ArrowLeft' ? step : k === 'ArrowRight' ? -step : 0), y: view.y + (k === 'ArrowUp' ? step : k === 'ArrowDown' ? -step : 0), fit: false };
        S.view = view;
      } else if (k === '+' || k === '=') zoomAt(1.4, W / 2, H / 2);
      else if (k === '-' || k === '_') zoomAt(1 / 1.4, W / 2, H / 2);
      else if (k === '0') { view = fitView(); S.view = null; }
      else if (k === 'Escape') { if (S.sel) choose(null); else return; }
      else return;
      e.preventDefault(); later();
    });

    /* Size: the stage's own. Until it is moved, the whole map is in view. */
    function resize() {
      var r = stage.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
      if (!w || !h || (w === W && h === H)) return;
      var cx = W ? (W / 2 - view.x) / view.k : 0, cy = H ? (H / 2 - view.y) / view.k : 0, was = W, wasFit = kfit;
      W = w; H = h; dpr = Math.min(2, window.devicePixelRatio || 1);
      glc.width = ovc.width = Math.round(W * dpr); glc.height = ovc.height = Math.round(H * dpr);
      kfit = fitView().k;
      keepClear = Array.prototype.map.call(stage.querySelectorAll('.uv__zoom, .uv__hint'), function (el) {
        var b = el.getBoundingClientRect();
        return b.width ? { x0: b.left - r.left - 6, y0: b.top - r.top - 6, x1: b.right - r.left + 6, y1: b.bottom - r.top + 6 } : { x0: 0, y0: 0, x1: 0, y1: 0 };
      });
      if (!view || view.fit || !was) view = view && !view.fit && !was ? view : fitView();
      else { var k = view.k * kfit / wasFit; view = { k: k, x: W / 2 - cx * k, y: H / 2 - cy * k, fit: false }; }
      draw();
    }
    glc.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    glc.addEventListener('webglcontextrestored', function () { var again = setupGL(glc); if (again) { G = again; live = { canvas: glc, gl: G.gl }; later(); } });
    view = view || null;
    resize();
    if (!view) { view = fitView(); }
    if (window.ResizeObserver) new window.ResizeObserver(resize).observe(stage);
    else window.addEventListener('resize', resize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { widths = {}; later(); });
    side.innerHTML = sideHTML(S.sel);
    if (S.gaps) { gaps = findGaps(); later(); }

    /* The titles, authors and institutions come after the dots: then the tooltips have words, finding works, and The
       Grove's work can be placed. */
    loadText().then(function () {
      if (!document.body.contains(box)) return;
      chrome();
      side.innerHTML = sideHTML(S.sel);
      if (S.sel && S.sel.t === 'paper') details(S.sel.i);
      later();
      (g && g.outputs ? buildIndex() : Promise.resolve()).then(function () {
        if (!document.body.contains(box)) return;
        placeGrove();
        chrome();
        if (!S.sel || S.sel.t === 'grove') side.innerHTML = sideHTML(S.sel);
        later();
      });
    }).catch(function () {
      var note = box.querySelector('[data-uv-grove-note]'); if (note) note.textContent = 'The titles could not be loaded, so The Grove’s work cannot be placed for now.';
    });
    CQ.uv.view = function () { return { k: view.k, x: view.x, y: view.y, w: W, h: H, kfit: kfit, sel: S.sel, shown: shownUpTo() }; };   /* for the tests */
  }

  CQ.uv = { html: html, mount: mount, load: load, tokens: tokens };
})();
