/* Bringing a profile in from elsewhere.
   - OpenAlex: an open index of researchers and their work. Looks a person up by
     ORCID iD or by name and returns their affiliation, topics, counts and papers.
   - ROR: the open registry of research organisations, for institution pages.
   - Google Scholar has no API and does not allow automated access, so the route
     from Scholar is the export it offers its own users: BibTeX, EndNote, RefMan
     or CSV. The parsers below read all four. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var OA = 'https://api.openalex.org';
  var ROR = 'https://api.ror.org/v2/organizations';

  function getJSON(url) {
    return fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) { var e = new Error('Lookup failed (' + r.status + ').'); e.status = r.status; throw e; }
      return r.json();
    });
  }
  function withKey(url) {
    var key = (window.COLLOQUY_CONFIG || {}).openAlexKey;
    return key ? url + (url.indexOf('?') === -1 ? '?' : '&') + 'api_key=' + encodeURIComponent(key) : url;
  }
  function tail(s) { return String(s || '').replace(/^https?:\/\/[^/]+\//, ''); }

  function mapAuthor(a) {
    var i = (a.last_known_institutions && a.last_known_institutions[0]) || (a.affiliations && a.affiliations[0] && a.affiliations[0].institution) || null;
    var topics = (a.topics || []).slice(0, 4).map(function (t) { return t.display_name; }).filter(Boolean);
    return {
      openalex_id: tail(a.id), name: a.display_name || '', orcid: tail(a.orcid),
      institution: i ? { name: i.display_name || '', country_code: i.country_code || '', ror: tail(i.ror) } : null,
      works: a.works_count || 0, citations: a.cited_by_count || 0, h: (a.summary_stats && a.summary_stats.h_index) || 0, topics: topics
    };
  }
  function mapWork(w) {
    var names = (w.authorships || []).map(function (x) { return x.author && x.author.display_name; }).filter(Boolean);
    var src = w.primary_location && w.primary_location.source;
    return {
      title: w.title || w.display_name || '', authors: names.length > 6 ? names.slice(0, 6).join(', ') + ' and others' : names.join(', '),
      venue: (src && src.display_name) || '', year: w.publication_year || null, cited_by: w.cited_by_count || 0,
      doi: tail(w.doi), url: w.doi || (w.primary_location && w.primary_location.landing_page_url) || w.id || ''
    };
  }

  CQ.orcidPattern = /\b(\d{4}-\d{4}-\d{4}-\d{3}[\dXx])\b/;

  var openalex = {
    search: function (name) {
      return getJSON(withKey(OA + '/authors?search=' + encodeURIComponent(name) + '&per_page=8')).then(function (d) { return (d.results || []).map(mapAuthor); });
    },
    byOrcid: function (orcid) {
      orcid = String(orcid).toUpperCase();
      /* Ask for the record directly; if that fails for any reason, ask again through the list endpoint before giving up. */
      return getJSON(withKey(OA + '/authors/orcid:' + orcid)).then(mapAuthor).catch(function () {
        return getJSON(withKey(OA + '/authors?filter=orcid:' + orcid + '&per_page=1')).then(function (d) { return d.results && d.results[0] ? mapAuthor(d.results[0]) : null; });
      });
    },
    works: function (authorId) {
      var base = OA + '/works?filter=authorships.author.id:' + encodeURIComponent(authorId) + '&per_page=50';
      var cols = '&select=id,doi,title,display_name,publication_year,cited_by_count,primary_location,authorships';
      return getJSON(withKey(base + '&sort=publication_year:desc' + cols)).catch(function () { return getJSON(withKey(base)); })
        .then(function (d) { return (d.results || []).map(mapWork).filter(function (w) { return w.title; }); });
    }
  };

  var ror = {
    search: function (q) {
      return getJSON(ROR + '?query=' + encodeURIComponent(q)).then(function (d) {
        return (d.items || []).slice(0, 8).map(function (o) {
          var names = o.names || [];
          var shown = names.filter(function (n) { return (n.types || []).indexOf('ror_display') !== -1; })[0] || names[0] || {};
          var loc = (o.locations && o.locations[0] && o.locations[0].geonames_details) || {};
          var site = (o.links || []).filter(function (l) { return l.type === 'website'; })[0];
          var type = (o.types && o.types[0]) || 'institution';
          return { name: shown.value || '', city: loc.name || '', country: loc.country_name || '', website: site ? site.value : '', ror: tail(o.id),
            type: type === 'education' ? 'University' : type.charAt(0).toUpperCase() + type.slice(1) };
        }).filter(function (o) { return o.name; });
      });
    }
  };

  /* Google Scholar export files -------------------------------------------- */
  function cleanTex(s) {
    return String(s || '').replace(/\\&/g, '&').replace(/\\%/g, '%').replace(/\\_/g, '_').replace(/~/g, ' ')
      .replace(/\\['"`^~=.]\{?([A-Za-z])\}?/g, '$1').replace(/\\[a-zA-Z]+\s*/g, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
  }
  function flipName(n) {
    n = n.trim(); var at = n.indexOf(',');
    return at === -1 ? n : (n.slice(at + 1).trim() + ' ' + n.slice(0, at).trim()).trim();
  }
  function joinAuthors(list) {
    list = list.map(flipName).filter(Boolean);
    return list.length > 6 ? list.slice(0, 6).join(', ') + ' and others' : list.join(', ');
  }
  function yearOf(s) { var m = String(s || '').match(/(19|20)\d{2}/); return m ? Number(m[0]) : null; }

  function parseBibTeX(text) {
    var out = [], i = 0, n = text.length;
    while (i < n) {
      var at = text.indexOf('@', i); if (at === -1) break;
      var open = text.indexOf('{', at); if (open === -1) break;
      var type = text.slice(at + 1, open).trim().toLowerCase();
      var depth = 1, j = open + 1;
      while (j < n && depth > 0) { var ch = text.charAt(j); if (ch === '{') depth++; else if (ch === '}') depth--; j++; }
      var body = text.slice(open + 1, j - 1); i = j;
      if (type === 'comment' || type === 'string' || type === 'preamble') continue;
      var f = {}, k = body.indexOf(',') + 1;
      while (k > 0 && k < body.length) {
        var eq = body.indexOf('=', k); if (eq === -1) break;
        var key = body.slice(k, eq).replace(/[,\s]/g, '').toLowerCase();
        var p = eq + 1; while (p < body.length && /\s/.test(body.charAt(p))) p++;
        var val = '', c = body.charAt(p);
        if (c === '{') { var d = 1, s = p + 1; p++; while (p < body.length && d > 0) { var x = body.charAt(p); if (x === '{') d++; else if (x === '}') d--; p++; } val = body.slice(s, p - 1); }
        else if (c === '"') { var e = p + 1, dq = 0; p++; while (p < body.length && !(body.charAt(p) === '"' && dq === 0)) { var y = body.charAt(p); if (y === '{') dq++; else if (y === '}') dq--; p++; } val = body.slice(e, p); p++; }
        else { var st = p; while (p < body.length && body.charAt(p) !== ',') p++; val = body.slice(st, p); }
        if (key) f[key] = val;
        var comma = body.indexOf(',', p); if (comma === -1) break; k = comma + 1;
      }
      var title = cleanTex(f.title); if (!title) continue;
      out.push({ title: title, authors: joinAuthors(cleanTex(f.author).split(/\s+and\s+/)), venue: cleanTex(f.journal || f.booktitle || f.publisher || f.school || f.institution || ''), year: yearOf(f.year),
        doi: (f.doi || '').trim(), url: f.doi ? 'https://doi.org/' + f.doi.trim() : (f.url || '').trim() });
    }
    return out;
  }

  function parseCSVRows(text) {
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (q) { if (c === '"') { if (text.charAt(i + 1) === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text.charAt(i + 1) === '\n') i++; row.push(cell); cell = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
      else cell += c;
    }
    row.push(cell); if (row.length > 1 || row[0] !== '') rows.push(row);
    return rows;
  }
  function parseCSV(text) {
    var rows = parseCSVRows(text.replace(/^\uFEFF/, '')); if (rows.length < 2) return [];
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    function col(names) { for (var i = 0; i < names.length; i++) { var at = head.indexOf(names[i]); if (at !== -1) return at; } return -1; }
    var cT = col(['title']), cA = col(['authors', 'author']), cP = col(['publication', 'journal', 'venue', 'source']), cY = col(['year']), cPub = col(['publisher']);
    if (cT === -1) return [];
    return rows.slice(1).map(function (r) {
      return { title: (r[cT] || '').trim(), authors: cA === -1 ? '' : joinAuthors(String(r[cA] || '').split(/\s*;\s*/)), venue: ((cP !== -1 && r[cP]) || (cPub !== -1 && r[cPub]) || '').trim(), year: cY === -1 ? null : yearOf(r[cY]), doi: '', url: '' };
    }).filter(function (x) { return x.title; });
  }

  /* RefMan (.ris) and EndNote (.enw) are both one tag per line. */
  function parseTagged(text, kind) {
    var out = [], cur = null;
    function push() { if (cur && cur.title) { cur.authors = joinAuthors(cur._a); delete cur._a; out.push(cur); } cur = null; }
    text.split(/\r?\n/).forEach(function (line) {
      var m = kind === 'ris' ? line.match(/^([A-Z][A-Z0-9])\s{2}-\s?(.*)$/) : line.match(/^%(.)\s(.*)$/);
      if (!m) return;
      var tag = m[1], v = m[2].trim();
      if ((kind === 'ris' && tag === 'TY') || (kind === 'enw' && tag === '0')) { push(); cur = { title: '', _a: [], venue: '', year: null, doi: '', url: '' }; return; }
      if (!cur) cur = { title: '', _a: [], venue: '', year: null, doi: '', url: '' };
      if (kind === 'ris') {
        if (tag === 'TI' || tag === 'T1') cur.title = v; else if (tag === 'AU' || tag === 'A1') cur._a.push(v);
        else if (tag === 'JO' || tag === 'T2' || tag === 'JF' || (tag === 'PB' && !cur.venue)) cur.venue = v;
        else if (tag === 'PY' || tag === 'Y1') cur.year = yearOf(v); else if (tag === 'DO') cur.doi = v; else if (tag === 'UR') cur.url = v; else if (tag === 'ER') push();
      } else {
        if (tag === 'T') cur.title = v; else if (tag === 'A') cur._a.push(v); else if (tag === 'J' || tag === 'B' || (tag === 'I' && !cur.venue)) cur.venue = v;
        else if (tag === 'D') cur.year = yearOf(v); else if (tag === 'R') cur.doi = v; else if (tag === 'U') cur.url = v;
      }
    });
    push();
    return out;
  }

  var scholar = {
    parse: function (text) {
      text = String(text || '');
      var t = text.replace(/^\uFEFF/, '').trim();
      if (/^@\w+\s*\{/m.test(t) && t.charAt(0) === '@') return parseBibTeX(t);
      if (/^TY\s{2}-/m.test(t)) return parseTagged(t, 'ris');
      if (/^%0\s/m.test(t)) return parseTagged(t, 'enw');
      if (/^@\w+\s*\{/m.test(t)) return parseBibTeX(t);
      return parseCSV(t);
    },
    profileUrl: function (s) {
      s = String(s || '').trim(); if (!s) return '';
      if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
      return /^https?:\/\/scholar\.google\.[a-z.]+\/citations\?/i.test(s) ? s : '';
    }
  };

  CQ.importers = { openalex: openalex, ror: ror, scholar: scholar };
})();
