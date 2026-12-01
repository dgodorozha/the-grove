/* The picture on the front page: a small grove made of thread. Nothing in it has a surface. A reader is a few
   bundles of thread that follow the pose, the tree is one bundle that parts into boughs and then into twigs of a
   single thread, a leaf is a loop, and a book is a few loops laid on one another. The threads hang in space, so
   the grove can be turned: by dragging it, or with the left and right arrow keys, and a double click or the Home
   key brings back the view it opened with. Light falls from the upper left of whoever is looking, and a thread is
   paler and heavier where it faces that way. Only the ground under the tree is filled in. A few leaves are always
   on their way down, whether the grove is being turned or left alone.
   The model is made here, in the browser. No file is fetched for it. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};

  /* ------------------------------------------------------------------ a small kit for points in space */
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function unit(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function along(a, d, k) { return [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k]; }
  /* a unit vector at right angles to t, as near to `hint` as it can be */
  function square(t, hint) {
    var h = sub(hint, mul(t, dot(hint, t)));
    if (len(h) < 1e-4) { h = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; h = sub(h, mul(t, dot(h, t))); }
    return unit(h);
  }
  function turn(v, axis, ang) {
    var c = Math.cos(ang), s = Math.sin(ang), k = dot(axis, v) * (1 - c), x = cross(axis, v);
    return [v[0] * c + x[0] * s + axis[0] * k, v[1] * c + x[1] * s + axis[1] * k, v[2] * c + x[2] * s + axis[2] * k];
  }
  /* the same run of chance every time, so the grove is the same grove on every visit */
  function dice(seed) {
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function rgb(hex) { return [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255]; }

  /* ------------------------------------------------------------------ what the threads are dyed
     Each line: the colour of a thread where the light falls on it, its colour in shade, and how heavy it is. */
  var PAPER = 0, YELLOW = 1, LIME = 2, AQUA = 3, SKY = 4, WHITE = 5, PAGE = 6, WOOD = 7, LEAF1 = 8, LEAF2 = 9, LEAF3 = 10, YOUNG = 11, DENIM = 12, PINE = 13, TWIG = 14;
  var STUFF = [
    ['#FFFFFF', '#7FD3D8', 1.0],      /* heads, hands and feet */
    ['#FFEB45', '#9CCB2E', 1.0],      /* yellow */
    ['#CDF761', '#3DB05C', 1.0],      /* lime */
    ['#6AE8F3', '#2189D2', 1.0],      /* aqua */
    ['#A9CDFF', '#4A76DE', 1.0],      /* sky */
    ['#FFFFFF', '#8AD6DE', 1.0],      /* white */
    ['#FFFFFF', '#C9F2EC', 1.05],     /* the pages of a book */
    ['#B4E57F', '#17877C', 1.0],      /* the wood of the great tree */
    ['#F4F964', '#57C05C', 1.0],      /* leaves, three greens */
    ['#C6F473', '#25A77E', 1.0],
    ['#8DE8B8', '#268CBA', 1.0],
    ['#8EDCA2', '#18837B', 0.9],      /* young wood */
    ['#7AD0E5', '#2069AA', 1.0],      /* denim */
    ['#6BCF98', '#13735E', 1.0],      /* pine */
    ['#A6E38A', '#1E957F', 0.9]       /* twigs */
  ];

  /* ------------------------------------------------------------------ threads
     Everything here is thread. A thread is a row of points, and each point carries the way the thread's bundle
     faces there (which is what the light goes by), its dye, and how far it has thinned out (1 is whole). */
  var THREADS = [], GROUP = -1;
  function thread(pts, weight) { if (pts.length > 1) THREADS.push({ pts: pts, w: weight || 1, group: GROUP }); }

  /* A smooth path through points. Each point may carry numbers of its own after its place (a radius, say), which
     are eased from one point to the next. `n` steps are taken between each pair. */
  function path(pts, n) {
    var out = [], m = pts.length, s, i, k, t, q, p0, p1, p2, p3;
    function g(i) { return pts[Math.max(0, Math.min(m - 1, i))]; }
    for (s = 0; s < m - 1; s++) for (i = 0; i < n; i++) {
      t = i / n; p0 = g(s - 1); p1 = g(s); p2 = g(s + 1); p3 = g(s + 2); q = [];
      for (k = 0; k < p1.length; k++) q.push(k < 3 ? 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t) : p1[k] + (p2[k] - p1[k]) * (t * t * (3 - 2 * t)));
      out.push(q);
    }
    out.push(pts[m - 1].slice());
    return out;
  }
  /* Two directions across a path, carried along it without being allowed to spin. */
  function frames(P, x0) {
    var F = [], x = null, i, t;
    for (i = 0; i < P.length; i++) {
      t = unit(sub(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]));
      x = square(t, x || x0);
      F.push({ t: t, x: x, y: cross(t, x) });
    }
    return F;
  }
  /* the i-th of n places spread evenly over a disc, as seeds sit in a sunflower */
  function seat(i, n, R) { var r = Math.sqrt((i + 0.5) / n), a = i * 2.39996 + (R ? R() * 0.3 : 0); return [r * Math.cos(a), r * Math.sin(a)]; }
  function pt(p, a, b, c, d) { return [p[0], p[1], p[2], a, b == null ? 0 : b, c == null ? 0 : c, d == null ? 0 : d]; }

  /* ------------------------------------------------------------------ a person
     A person is a few bundles of thread. One runs from the crown of the head down through the body: its threads
     swell round the head, gather at the neck, fill the body, and part at the hips, half going down each leg. Two
     lesser bundles leave the chest at the shoulders and are the arms. There is no face, no hand and no shoe:
     a limb ends where its threads come together.
     Joints are given in the person's own space: x to their left, y up, z the way they face, in metres. */
  function person(o) {
    var c = Math.cos(o.yaw), s = Math.sin(o.yaw), R = dice(o.seed || 1);
    function W(p) { return [o.at[0] + c * p[0] + s * p[2], o.at[1] + p[1], o.at[2] + c * p[2] - s * p[0]]; }
    var X = [c, 0, -s], pel = W(o.pelvis), ch = W(o.chest), sh = W(o.sh), hd = W(o.head), s0 = unit(sub(ch, pel)), s1 = unit(sub(sh, ch)), up = unit(sub(hd, sh));
    var s1l = unit(sub(o.sh, o.chest)), headDye = o.hood == null ? PAPER : o.hood, n = o.threads || 42, mid = null;
    if (o.skirt) mid = { kn: mix(W(o.legL[0]), W(o.legR[0]), 0.5), an: mix(W(o.legL[1]), W(o.legR[1]), 0.5) };
    [[1, o.legL], [-1, o.legR]].forEach(function (leg) {
      var g = leg[0], hip = W(add(o.pelvis, [g * 0.082, 0, 0.012])), kn = W(leg[1][0]), an = W(leg[1][1]), toe = W(leg[1][2]), route, F, i;
      /* each point of the route: where, how wide the bundle is, how far it has become a leg (0 body, 1 leg), and its dye
         (0 head, 1 top, 2 legs, 3 foot) */
      route = [pt(along(hd, up, 0.119), 0.004, 0, 0, 1.5), pt(along(hd, up, 0.113), 0.034, 0, 0, 1.4), pt(along(hd, up, 0.095), 0.06, 0, 0, 1.2), pt(along(hd, up, 0.058), 0.086, 0, 0, 0.9), pt(along(hd, up, 0), 0.097, 0, 0, 0.55), pt(along(hd, up, -0.055), 0.086, 0, 0, 0.28), pt(along(hd, up, -0.098), 0.058, 0, 0, 0.1),
        pt(along(sh, s1, 0.04), 0.045, 0, 0.4), pt(along(sh, s1, -0.045), 0.122, 0, 1), pt(ch, 0.128, 0, 1), pt(mix(ch, pel, 0.6), 0.112, 0, 1)];
      if (o.skirt) route.push(pt(along(pel, s0, 0.03), 0.14, 0, 1), pt(mix(pel, mid.kn, 0.5), 0.152, 0, 1), pt(mid.kn, 0.142, 0, 1), pt(mix(mid.kn, mid.an, 0.5), 0.128, 0, 1), pt(mix(mid.kn, mid.an, 0.86), 0.118, 0, 1), pt(mix(mid.kn, mid.an, 0.9), 0.116, 0, 1));
      else route.push(pt(along(pel, s0, 0.03), 0.122, 0.15, 1.6), pt(mix(hip, kn, 0.12), 0.086, 1, 2), pt(mix(hip, kn, 0.55), 0.072, 1, 2), pt(kn, 0.058, 1, 2), pt(mix(kn, an, 0.45), 0.05, 1, 2), pt(an, 0.035, 1, 2.7), pt(mix(an, toe, 0.55), 0.03, 1, 3), pt(mix(an, toe, 0.9), 0.02, 1, 3), pt(toe, 0.004, 1, 3));
      route = path(route, 6); F = frames(route, X);
      for (i = 0; i < n; i++) (function () {
        var o2 = seat(i, n, R), ph = R() * 6.28, tw = (R() - 0.5) * 1.1, wob = 0.0025 + 0.0025 * R(), lo, ll, pts = [];
        o2 = [Math.abs(o2[0]) * g, o2[1]];                             /* this side of the body */
        lo = [(o2[0] - g * 0.42) / 0.58, o2[1]]; ll = Math.max(1, Math.sqrt(lo[0] * lo[0] + lo[1] * lo[1]));
        route.forEach(function (q, k) {
          var f = F[k], leg = q[4], r = q[3], a = k / route.length, ang = tw * a * leg + q[6], ca = Math.cos(ang), sa = Math.sin(ang);
          var ox = (1 - leg) * o2[0] * 1.22 + leg * lo[0] / ll, oy = (1 - leg) * o2[1] * 0.86 + leg * lo[1] / ll;
          var off = add(mul(f.x, (ox * ca - oy * sa) * r + wob * Math.sin(ph + a * 23)), mul(f.y, (ox * sa + oy * ca) * r + wob * Math.cos(ph * 1.7 + a * 17)));
          pts.push({ p: add(q, off), n: len(off) > 1e-5 ? unit(off) : f.x, m: q[5] < 0.5 ? headDye : q[5] < 1.5 ? o.top : q[5] < 2.65 ? o.legs : PAPER, f: 1 });
        });
        thread(pts, 1);
      })();
    });
    [[1, o.armL], [-1, o.armR]].forEach(function (arm) {
      var g = arm[0], S = W(add(add(o.sh, [g * 0.183, 0, 0]), mul(s1l, -0.032))), el = W(arm[1][0]), wr = W(arm[1][1]), tip = along(wr, unit(sub(wr, el)), 0.085), m = o.arms || 15, i;
      var route = path([pt(mix(ch, sh, 0.55), 0.028, 1), pt(mix(S, sh, 0.25), 0.05, 1), pt(mix(S, el, 0.25), 0.05, 1), pt(el, 0.04, 1), pt(mix(el, wr, 0.6), 0.034, 1), pt(wr, 0.026, 1.6), pt(mix(wr, tip, 0.55), 0.022, 2), pt(mix(wr, tip, 0.9), 0.014, 2), pt(tip, 0.003, 2)], 6), F = frames(route, s1);
      for (i = 0; i < m; i++) (function () {
        var o2 = seat(i, m, R), ph = R() * 6.28, pts = [];
        route.forEach(function (q, k) { var f = F[k], off = add(mul(f.x, o2[0] * q[3] + 0.003 * Math.sin(ph + k * 0.5)), mul(f.y, o2[1] * q[3])); pts.push({ p: add(q, off), n: len(off) > 1e-5 ? unit(off) : f.x, m: q[4] < 1.5 ? o.top : PAPER, f: 1 }); });
        thread(pts, 0.95);
      })();
    });
    if (o.book) openBook(W(o.book[0]), unit([c * o.book[1][0] + s * o.book[1][2], o.book[1][1], c * o.book[1][2] - s * o.book[1][0]]), unit([c * o.book[2][0] + s * o.book[2][2], o.book[2][1], c * o.book[2][2] - s * o.book[2][0]]), o.book[3], o.book[4]);
  }

  /* ------------------------------------------------------------------ books
     A leaf of a book is one loop of thread, and a book is a few of them. */
  function leafOf(cn, x, y, hx, hy, dye, n, weight) {
    var pts = [], k = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]], s, i, t;
    for (s = 0; s < 4; s++) for (i = 0; i < 5; i++) { t = i / 5; pts.push({ p: add(add(cn, mul(x, (k[s][0] + (k[s + 1][0] - k[s][0]) * t) * hx)), mul(y, (k[s][1] + (k[s + 1][1] - k[s][1]) * t) * hy)), n: n, m: dye, f: 1 }); }
    pts.push(pts[0]);
    thread(pts, weight || 0.95);
  }
  function closedBook(cn, yaw, w, d, t, cover) {
    var X = [Math.cos(yaw), 0, -Math.sin(yaw)], Z = cross(X, [0, 1, 0]), i, k = Math.max(3, Math.round(t / 0.009));
    for (i = 0; i <= k; i++) leafOf([cn[0], cn[1] + 0.004 + t * i / k, cn[2]], X, Z, w / 2 - (i > 0 && i < k ? 0.006 : 0), d / 2 - (i > 0 && i < k ? 0.006 : 0), i === 0 || i === k ? cover : PAGE, [0, 1, 0]);
  }
  /* open, its leaves fanned to either side of the spine: `up` runs up the page and `face` is the way the pages look */
  function openBook(cn, up, face, cover, open) {
    var side = cross(up, face), w = 0.15, h = 0.112, half = (open || 2.55) / 2;
    [1, -1].forEach(function (g) {
      var i, a, dir, nn;
      for (i = 0; i < 5; i++) {
        a = half - i * 0.085; dir = add(mul(side, g * Math.sin(a)), mul(face, Math.cos(a))); nn = add(mul(face, Math.sin(a)), mul(side, -g * Math.cos(a)));
        leafOf(add(cn, mul(dir, w / 2)), dir, up, w / 2, h - (i ? 0.004 : 0), i === 0 ? cover : PAGE, nn);
      }
    });
  }

  /* A leaf: one thread run out along one edge and back along the other. `whole` (1 if it is not given) is how far
     it has yet to thin out: at 0 it is gone. */
  function leaf(base, d, nn, L, dye, whole) {
    var side = cross(d, nn), pts = [], n = 6, j, u, w, f = whole == null ? 1 : whole;
    for (j = 0; j <= n; j++) { u = j / n; w = 0.25 * L * Math.sin(Math.PI * Math.pow(u, 0.72)); pts.push({ p: add(along(base, d, L * u), mul(side, w)), n: nn, m: dye, f: f }); }
    for (j = n - 1; j >= 0; j--) { u = j / n; w = 0.25 * L * Math.sin(Math.PI * Math.pow(u, 0.72)); pts.push({ p: add(along(base, d, L * u), mul(side, -w)), n: nn, m: dye, f: f }); }
    thread(pts, 0.9 * Math.min(1, f * 1.6));
  }

  /* ------------------------------------------------------------------ a tree
     A tree is one bundle of thread. Every thread comes in along the ground as a root and turns up into the trunk.
     Boughs peel away from the trunk at their own heights, each taking the threads on its side of it, and at each
     fork after that the threads are shared out again, until a twig is a single thread. A leaf is that thread
     run out along one edge of the leaf and back along the other. */
  function tree(o) {
    var R = dice(o.seed), N = o.threads, at = o.at, strands = [], i, leaves = 0;
    function W(p) { return add(at, p); }
    function girth(n) { return o.thread * Math.sqrt(n) * 1.08; }
    for (i = 0; i < N; i++) strands.push({ off: seat(i, N, R), pts: [], ph: R() * 6.28 });
    var H = o.fork, RT = girth(N), trunk = path([pt(W([0, 0.015, 0]), RT * 1.55), pt(W([0.008, 0.16, 0]), RT * 1.12), pt(W([0.028, H * 0.5, 0.014]), RT), pt(W([-0.004, H * 0.85, 0.004]), RT * 0.98), pt(W([-0.012, H + 0.02, 0]), RT * 0.96)], 9), TF = frames(trunk, [1, 0, 0]);
    function onTrunk(s, k) {                                         /* where a thread lies at the k-th step up the trunk */
      var q = trunk[k], f = TF[k], tw = o.twist * k / trunk.length, ct = Math.cos(tw), st = Math.sin(tw), ox = s.off[0] * ct - s.off[1] * st, oy = s.off[0] * st + s.off[1] * ct, w = 0.003 * Math.sin(s.ph + k * 0.7);
      return { p: add(q, add(mul(f.x, ox * q[3] + w), mul(f.y, oy * q[3]))), n: unit(add(mul(f.x, ox), mul(f.y, oy + 1e-4))), m: o.wood, f: 1, o: [ox, oy] };
    }
    /* a bough: these threads, from this place, heading this way. `r0` is how wide they lie as they set off, and
       `t0` the way their parent was running, which they keep to for the first of the bough. */
    function bough(ids, p, t0, d, L, depth, x0, r0) {
      var n = ids.length, last = n <= 1 || depth > 8, d1 = unit(add(add(d, [(R() - 0.5) * 0.4, (R() - 0.2) * 0.3, (R() - 0.5) * 0.4]), [0, o.lift, 0]));
      var e = along(along(p, t0, L * 0.16), unit(add(mul(d, 0.7), mul(d1, 0.3))), L * 0.5), tip = along(e, d1, L * 0.42), kids = last ? 0 : (n >= 3 && R() < (depth < 2 ? 0.55 : 0.22) ? 3 : 2), share = [], tot = 0, left = n, k, r1;
      for (k = 0; k < kids; k++) { share.push(k === 0 ? 1 : 0.45 + 0.4 * R()); tot += share[k]; }
      for (k = 0; k < kids; k++) { share[k] = k === kids - 1 ? left : Math.max(1, Math.min(left - (kids - 1 - k), Math.round(n * share[k] / tot))); left -= share[k]; }
      r1 = girth(n);
      var route = path([pt(p, r0), pt(along(p, t0, L * 0.16), r0 * 0.8 + r1 * 0.2), pt(e, r1), pt(tip, r1 * 0.94)], 5), F = frames(route, x0), end = F[F.length - 1];
      ids.forEach(function (id) {
        var s = strands[id];
        route.forEach(function (q, j) {
          if (j === 0) return;
          var f = F[j], w = 0.0028 * Math.sin(s.ph + depth * 2 + j * 0.6), off = add(mul(f.x, s.off[0] * q[3] + w), mul(f.y, s.off[1] * q[3]));
          s.pts.push({ p: add(q, off), n: n > 2 ? unit(add(mul(f.x, s.off[0]), mul(f.y, s.off[1] + 1e-4))) : f.x, m: n > 4 ? o.wood : TWIG, f: 1 });
        });
      });
      if (o.shoots && depth >= 1 && n >= 2) for (k = 1; k < route.length - 1; k += 2) if (R() < o.shoots) (function () {
        var f = F[k], a = R() * 6.28, out = add(mul(f.x, Math.cos(a)), mul(f.y, Math.sin(a))), s2 = { pts: [], ph: R() * 6.28 };
        s2.pts.push({ p: add(route[k], mul(out, route[k][3] * 0.9)), n: out, m: TWIG, f: 1 });
        twig(s2, s2.pts[0].p, unit(add(add(mul(out, 0.8), mul(f.t, 0.6)), [0, -0.15, 0])), f.x);
        thread(s2.pts, 0.9);
      })();
      if (!kids) { ids.forEach(function (id) { twig(strands[id], tip, d1, end.x); }); return; }
      /* share the threads out: each bough takes those lying on its own side of the bundle */
      var q0 = turn(end.x, end.t, R() * 6.28), pool = ids.slice();
      for (k = 0; k < kids; k++) (function () {
        var lead = k === 0, q = turn(q0, end.t, k * 2 * Math.PI / Math.max(1, kids - 1) + (R() - 0.5) * 0.7), sp = lead ? 0.1 + 0.2 * R() : 0.5 + 0.4 * R(), dir = unit(add(mul(d1, Math.cos(sp)), mul(q, Math.sin(sp)))), side = [dot(q, end.x), dot(q, end.y)], mine, cx = 0, cy = 0, far = 1e-6, r = route[route.length - 1][3];
        if (dir[1] < -0.1) dir = unit([dir[0], -0.1, dir[2]]);
        pool.sort(function (a, b) { return (strands[b].off[0] * side[0] + strands[b].off[1] * side[1]) - (strands[a].off[0] * side[0] + strands[a].off[1] * side[1]); });
        mine = lead && kids > 1 ? pool.splice(pool.length - share[k], share[k]) : pool.splice(0, share[k]);
        mine.forEach(function (id) { cx += strands[id].off[0]; cy += strands[id].off[1]; }); cx /= mine.length; cy /= mine.length;
        mine.forEach(function (id) { var s = strands[id]; s.off = [s.off[0] - cx, s.off[1] - cy]; far = Math.max(far, Math.sqrt(s.off[0] * s.off[0] + s.off[1] * s.off[1])); });
        mine.forEach(function (id) { var s = strands[id]; s.off = mine.length > 1 ? [s.off[0] / far, s.off[1] / far] : [0, 0]; });
        bough(mine, add(tip, add(mul(end.x, cx * r), mul(end.y, cy * r))), end.t, dir, L * (lead ? 0.8 + 0.12 * R() : 0.62 + 0.2 * R()), depth + 1, end.x, Math.max(o.thread, far * r));
      })();
    }
    /* a twig: one thread runs on, sags a little, and carries leaves in turn to either side and one at its end */
    function twig(s, p, d, x) {
      var L = o.twig * (0.6 + 0.8 * R()), q = turn(x, d, R() * 6.28), pos = p, dir = d, steps = 6, j, count = o.leaves, base, ld, nn;
      for (j = 1; j <= steps; j++) {
        dir = unit(add(add(dir, mul(q, 0.1 * Math.sin(j * 0.9 + s.ph))), [0, -0.045, 0])); pos = along(pos, dir, L / steps);
        s.pts.push({ p: pos, n: q, m: TWIG, f: 1 - 0.35 * j / steps });
        if (count && j >= 2 && (j % 2 === 0 || j === steps)) {
          base = pos; nn = turn(square(dir, [0, 1, 0]), dir, (R() - 0.5) * 1.4);
          ld = j === steps ? unit(add(dir, mul(q, 0.15))) : unit(add(add(mul(dir, 0.5), mul(turn(q, dir, j * 2.4), 0.85)), [0, -0.1, 0]));
          leaf(base, ld, nn, o.leaf * (0.8 + 0.4 * R()), o.dyes[Math.floor(R() * o.dyes.length)]); leaves++;
        }
      }
    }
    /* which bough each thread will leave by: the boughs take their share in turn, lowest first, from their own side */
    var pool = strands.map(function (s, j) { return j; }), tot = 0, order = o.limbs.map(function (l, j) { return j; }).sort(function (a, b) { return (o.limbs[b][4] || 0) - (o.limbs[a][4] || 0); }), plan = [];
    o.limbs.forEach(function (l) { tot += l[3] * l[3]; });
    order.forEach(function (li, rank) {
      var l = o.limbs[li], az = l[0] * Math.PI / 180, el = l[1] * Math.PI / 180, d = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], top = TF[TF.length - 1], side = [dot(d, top.x), dot(d, top.y)];
      var cnt = rank === order.length - 1 ? pool.length : Math.max(1, Math.min(pool.length - (order.length - 1 - rank), Math.round(N * l[3] * l[3] / tot)));
      /* undo the trunk's twist at the height it leaves, so that it takes the threads that are really on its side there */
      var hgt = H - (l[4] || 0), kk = trunk.length - 1, j; for (j = 0; j < trunk.length; j++) if (trunk[j][1] - at[1] >= hgt) { kk = j; break; }
      var tw = o.twist * kk / trunk.length, ct = Math.cos(tw), st = Math.sin(tw);
      pool.sort(function (a, b) { var A = strands[a].off, B = strands[b].off; return ((B[0] * ct - B[1] * st) * side[0] + (B[0] * st + B[1] * ct) * side[1]) - ((A[0] * ct - A[1] * st) * side[0] + (A[0] * st + A[1] * ct) * side[1]); });
      plan.push({ ids: pool.splice(0, cnt), k: kk, d: d, L: l[2] * o.scale });
    });
    /* the roots, then the trunk as far as each thread's bough */
    plan.forEach(function (b) {
      b.ids.forEach(function (id) {
        var s = strands[id], a = Math.atan2(s.off[1], s.off[0]), far = Math.sqrt(s.off[0] * s.off[0] + s.off[1] * s.off[1]), k;
        if (o.roots) (function () {
          var a2 = a - 0.75 * Math.sin(o.roots * a + 0.6) / o.roots, reach = RT * (1.2 + (2.2 + 2.4 * R()) * far * (0.75 + 0.5 * Math.sin(o.roots * a + 2))), j, t, rr, bend = (R() - 0.5) * 0.5;
          for (j = 0; j < 7; j++) { t = 1 - j / 7; rr = RT * 1.55 * far + t * t * reach; s.pts.push({ p: W([Math.cos(a2 + bend * t * t) * rr, 0.012 + 0.006 * (1 - t), -Math.sin(a2 + bend * t * t) * rr]), n: [0, 1, 0], m: o.wood, f: 1 - 0.55 * t }); }
        })();
        for (k = 0; k <= b.k; k++) s.pts.push(onTrunk(s, k));
      });
    });
    plan.forEach(function (b) {
      var top = TF[b.k], r = trunk[b.k][3], cx = 0, cy = 0, far = 1e-6;
      b.ids.forEach(function (id) { var s = strands[id], q = onTrunk(s, b.k); s.at = q.o; cx += q.o[0]; cy += q.o[1]; }); cx /= b.ids.length; cy /= b.ids.length;
      b.ids.forEach(function (id) { var s = strands[id]; s.off = [s.at[0] - cx, s.at[1] - cy]; far = Math.max(far, Math.sqrt(s.off[0] * s.off[0] + s.off[1] * s.off[1])); });
      b.ids.forEach(function (id) { var s = strands[id]; s.off = b.ids.length > 1 ? [s.off[0] / far, s.off[1] / far] : [0, 0]; });
      bough(b.ids, add(trunk[b.k], add(mul(top.x, cx * r), mul(top.y, cy * r))), top.t, b.d, b.L, 1, top.x, Math.max(o.thread, far * r));
    });
    strands.forEach(function (s) { thread(s.pts, o.weight || 1); });
    return leaves;
  }

  /* ------------------------------------------------------------------ leaves on their way down
     A few leaves are always falling. Each has a round of its own: it lets go somewhere in the crown, comes down
     slowly, swinging from side to side and turning as it comes, lies on the grass for a while, thins out and is
     gone, and then another lets go. `t` is the time in seconds, and the same time always gives the same leaves. */
  var LOOSE = 20;
  function chance(i, c, k) { var x = (i * 73856093) ^ (c * 19349663) ^ (k * 83492791); x = Math.imul(x ^ (x >>> 15), 0x2C1B3C6D); x = Math.imul(x ^ (x >>> 12), 0x297A2D39); x ^= x >>> 15; return (x >>> 0) / 4294967296; }
  function looseLeaf(i, t) {
    var P = 14 + 8 * chance(i, 0, 1), tau = t + chance(i, 0, 2) * P, c = Math.floor(tau / P), u = tau - c * P, k, j, a, r, x, z, clear;
    for (k = 0; k < 6; k++) {                                         /* somewhere to land where nobody is sitting */
      a = chance(i, c, 10 + k) * 6.283; r = 0.45 + 1.75 * Math.sqrt(chance(i, c, 20 + k)); x = TREE[0] + r * Math.cos(a); z = TREE[2] + r * Math.sin(a); clear = true;
      for (j = 0; j < SEATS.length; j++) if ((x - SEATS[j][0]) * (x - SEATS[j][0]) + (z - SEATS[j][1]) * (z - SEATS[j][1]) < SEATS[j][2] * SEATS[j][2]) clear = false;
      if (clear) break;
    }
    var h0 = 2.0 + chance(i, c, 3), v = Math.max(0.24 + 0.12 * chance(i, c, 4), h0 / (P - 6)), F = h0 / v, swing = 0.07 + 0.11 * chance(i, c, 5), w = 1.2 + 0.8 * chance(i, c, 6), ea = chance(i, c, 7) * 6.283, e = [Math.cos(ea), 0, Math.sin(ea)];
    var psi = chance(i, c, 8) * 6.283, L = 0.12 + 0.04 * chance(i, c, 30), dye = [LEAF1, LEAF2, LEAF3, LEAF1][Math.floor(chance(i, c, 31) * 4)], y = 0.012, s = 0, tilt = 0, whole, near, nn, d;
    if (u < F) {                                                      /* in the air: it settles as it nears the grass */
      near = Math.max(0, Math.min(1, (F - u) / 0.8)); near = near * near * (3 - 2 * near);
      y += v * (F - u); s = swing * Math.sin(w * (u - F)) * near; tilt = 2.2 * Math.cos(w * (u - F)) * near; psi += (chance(i, c, 9) - 0.5) * 1.2 * (u - F); whole = Math.min(1, u / 0.7);
    } else whole = Math.max(0, Math.min(1, (P - u) / 1.6));           /* on the grass, and at the last going */
    nn = unit([e[0] * tilt, 1, e[2] * tilt]); d = square(nn, [Math.cos(psi), 0, Math.sin(psi)]); L *= 0.55 + 0.45 * whole;
    return { base: along([x + e[0] * s, y, z + e[2] * s], d, -L / 2), d: d, nn: nn, L: L, dye: dye, whole: whole, air: u < F };
  }
  /* those leaves as threads, at a given time */
  function loose(t) {
    var kept = THREADS, group = GROUP, i, q, out;
    THREADS = []; GROUP = -1;
    for (i = 0; i < LOOSE; i++) { q = looseLeaf(i, t); leaf(q.base, q.d, q.nn, q.L, q.dye, q.whole); }
    out = THREADS; THREADS = kept; GROUP = group;
    return out;
  }

  /* Threads as the graphics card wants them. A thread is drawn as a ribbon, so each of its points is set down
     twice, once for either edge. `P` is where the point is; `Q` the way the thread runs there, which edge this is,
     and the way its bundle faces; `M` its dye, its weight and how whole it is. The threads follow one another in
     one long strip, joined by slivers of no size. `spans` lists them: where each begins and how many points it has. */
  function pack(threads) {
    var total = 0, v = 0, points = 0;
    threads.forEach(function (t) { total += t.pts.length * 2 + 2; });
    var P = new Float32Array(total * 3), Q = new Int8Array(total * 8), M = new Uint8Array(total * 4), spans = new Int32Array(threads.length * 2);
    function put(q, tan, side, w) {
      P[v * 3] = q.p[0]; P[v * 3 + 1] = q.p[1]; P[v * 3 + 2] = q.p[2];
      Q[v * 8] = Math.round(tan[0] * 127); Q[v * 8 + 1] = Math.round(tan[1] * 127); Q[v * 8 + 2] = Math.round(tan[2] * 127); Q[v * 8 + 3] = side * 127;
      Q[v * 8 + 4] = Math.round(q.n[0] * 127); Q[v * 8 + 5] = Math.round(q.n[1] * 127); Q[v * 8 + 6] = Math.round(q.n[2] * 127);
      M[v * 4] = q.m; M[v * 4 + 1] = Math.round(Math.max(0, Math.min(2.55, w)) * 100); M[v * 4 + 2] = Math.round(Math.max(0, Math.min(1, q.f)) * 255);
      v++;
    }
    threads.forEach(function (t, k) {
      var n = t.pts.length, j, tan;
      for (j = 0; j < n; j++) {
        tan = unit(sub(t.pts[Math.min(n - 1, j + 1)].p, t.pts[Math.max(0, j - 1)].p));
        if (j === 0) { put(t.pts[0], tan, -1, t.w); spans[k * 2] = v; }
        put(t.pts[j], tan, -1, t.w); put(t.pts[j], tan, 1, t.w);
      }
      put(t.pts[n - 1], tan, 1, t.w);
      spans[k * 2 + 1] = n; points += n;
    });
    return { P: P, Q: Q, M: M, spans: spans, points: points, from: threads.length ? spans[0] : 0, count: threads.length ? spans[(threads.length - 1) * 2] + 2 * spans[(threads.length - 1) * 2 + 1] - spans[0] : 0 };
  }

  /* ------------------------------------------------------------------ the grove */
  var TREE = [0.15, 0, -0.25], GLADE = 2.55, SEATS = [];              /* SEATS: where somebody is sitting, and the trunk */
  function build() {
    THREADS = []; GROUP = -1;
    var leaves = 0, young = [];
    leaves += tree({ at: TREE, seed: 31, threads: 240, thread: 0.0092, fork: 1.3, twist: 0.7, lift: 0.07, twig: 0.4, roots: 7, scale: 1.05, wood: WOOD, leaves: 1, leaf: 0.13, shoots: 0.3, dyes: [LEAF1, LEAF1, LEAF2, LEAF2, LEAF3],
      limbs: [[-75, 30, 0.86, 0.5, 0.02], [30, 42, 0.8, 0.5, 0.1], [148, 34, 0.84, 0.48, 0.05], [-152, 46, 0.74, 0.42, 0.18], [85, 70, 0.72, 0.44, -0.06]] });
    /* two young trees at the edge of the glade, each a group of its own so that it can be left out when it comes round
       between the eye and the people */
    [{ at: [-2.45, 0, -1.2], seed: 7, fork: 1.0, limbs: [[30, 62, 0.5, 0.62, 0], [150, 56, 0.48, 0.6, 0.06], [-90, 60, 0.5, 0.6, 0.12]] },
      { at: [1.95, 0, -1.4], seed: 12, fork: 1.2, limbs: [[-20, 64, 0.52, 0.62, 0], [100, 56, 0.5, 0.6, 0.07], [-140, 60, 0.5, 0.6, 0.13]] }].forEach(function (y, k) {
      GROUP = k;
      leaves += tree({ at: y.at, seed: y.seed, threads: 36, thread: 0.0068, fork: y.fork, twist: 0.5, lift: 0.2, twig: 0.3, roots: 5, scale: 1, wood: YOUNG, leaves: 1, leaf: 0.11, shoots: 0.25, dyes: [LEAF2, LEAF3, LEAF1], limbs: y.limbs, weight: 0.9 });
      young.push([y.at[0], y.at[2]]);
    });
    GROUP = -1;
    var fa = unit([-0.6, 0, 0.8]), fd = unit([0.95, 0, 0.3]), pa = along(TREE, fa, 0.47), pd = along(TREE, fd, 0.44), pb = [-1.85, 0, 0.05], pe = [-0.95, 0, 1.25], pc = [1.6, 0, 0.9];
    /* reading, back against the trunk, knees up, the book propped on them */
    person({ at: pa, yaw: Math.atan2(fa[0], fa[2]), seed: 3, top: LIME, legs: DENIM, pelvis: [0, 0.10, 0], chest: [0, 0.37, -0.10], sh: [0, 0.55, -0.17], head: [0, 0.775, -0.125],
      armL: [[0.225, 0.33, -0.04], [0.165, 0.455, 0.2]], armR: [[-0.225, 0.33, -0.04], [-0.165, 0.455, 0.2]], legL: [[0.125, 0.455, 0.33], [0.135, 0.085, 0.60], [0.145, 0.09, 0.80]], legR: [[-0.135, 0.405, 0.37], [-0.155, 0.085, 0.68], [-0.175, 0.09, 0.88]],
      book: [[0, 0.545, 0.295], [0, 0.8, 0.6], [0, 0.6, -0.8], AQUA, 2.55] });
    /* reading, in a long dress and a headscarf, back against the trunk, legs out, the book held up */
    person({ at: pd, yaw: Math.atan2(fd[0], fd[2]), seed: 4, top: SKY, legs: SKY, skirt: true, hood: YELLOW, pelvis: [0, 0.10, 0], chest: [0, 0.38, -0.08], sh: [0, 0.57, -0.14], head: [0, 0.795, -0.1],
      armL: [[0.215, 0.34, 0.0], [0.16, 0.50, 0.23]], armR: [[-0.215, 0.34, 0.0], [-0.16, 0.50, 0.23]], legL: [[0.07, 0.12, 0.45], [-0.03, 0.125, 0.88], [-0.05, 0.29, 0.99]], legR: [[-0.07, 0.11, 0.45], [0.04, 0.085, 0.86], [0.06, 0.25, 0.98]],
      book: [[0, 0.59, 0.31], [0, 0.85, 0.53], [0, 0.53, -0.85], YELLOW, 2.55] });
    /* talking, sitting cross legged, one hand open */
    person({ at: pb, yaw: Math.atan2(pe[0] - pb[0], pe[2] - pb[2]), seed: 5, top: YELLOW, legs: PINE, pelvis: [0, 0.10, 0], chest: [0, 0.385, 0.03], sh: [0, 0.58, 0.055], head: [0, 0.81, 0.09],
      armL: [[0.245, 0.37, 0.14], [0.22, 0.49, 0.36]], armR: [[-0.26, 0.35, 0.11], [-0.3, 0.2, 0.28]], legL: [[0.33, 0.13, 0.25], [0.03, 0.1, 0.37], [-0.14, 0.085, 0.4]], legR: [[-0.33, 0.12, 0.25], [0.06, 0.085, 0.25], [0.23, 0.08, 0.275]] });
    /* listening, leaning back on both hands, one knee up */
    person({ at: pe, yaw: Math.atan2(pb[0] - pe[0], pb[2] - pe[2]), seed: 6, top: WHITE, legs: DENIM, pelvis: [0, 0.10, 0], chest: [0, 0.355, -0.13], sh: [0, 0.515, -0.245], head: [0, 0.745, -0.245],
      armL: [[0.235, 0.27, -0.39], [0.26, 0.04, -0.50]], armR: [[-0.235, 0.27, -0.39], [-0.26, 0.04, -0.50]], legL: [[0.12, 0.43, 0.36], [0.135, 0.085, 0.62], [0.145, 0.09, 0.82]], legR: [[-0.10, 0.125, 0.46], [-0.12, 0.085, 0.89], [-0.15, 0.25, 1.0]] });
    /* reading, lying on the front, propped on the elbows, the book open on the grass, shins in the air */
    person({ at: pc, yaw: -0.62, seed: 7, top: AQUA, legs: PINE, pelvis: [0, 0.115, 0], chest: [0, 0.21, 0.33], sh: [0, 0.34, 0.50], head: [0, 0.525, 0.61],
      armL: [[0.2, 0.05, 0.56], [0.1, 0.045, 0.79]], armR: [[-0.2, 0.05, 0.56], [-0.1, 0.045, 0.79]], legL: [[0.10, 0.075, -0.46], [0.11, 0.47, -0.54], [0.11, 0.62, -0.66]], legR: [[-0.10, 0.075, -0.46], [-0.04, 0.43, -0.66], [-0.03, 0.57, -0.79]],
      book: [[0, 0.02, 1.02], [0, 0, 1], [0, 1, 0], LIME, 2.95] });
    /* books left on the grass */
    closedBook([-1.25, 0, -0.45], 0.5, 0.2, 0.27, 0.045, AQUA); closedBook([-1.26, 0.05, -0.44], 0.2, 0.185, 0.25, 0.04, YELLOW); closedBook([-1.24, 0.095, -0.45], 0.9, 0.17, 0.23, 0.032, LIME);
    closedBook([-0.15, 0, 1.5], -0.4, 0.2, 0.27, 0.04, YELLOW);
    closedBook([0.6, 0, 1.35], 0.3, 0.19, 0.26, 0.04, SKY); closedBook([0.61, 0.045, 1.34], -0.25, 0.175, 0.24, 0.034, AQUA);
    /* leaves that have come down already */
    var R = dice(5), dyes = [LEAF1, LEAF2, LEAF3, LEAF1], i;
    for (i = 0; i < 26; i++) (function () {
      var la = R() * 6.283, lr = 0.5 + 2.0 * Math.sqrt(R()), ly = R() * 6.283;
      leaf([TREE[0] + lr * Math.cos(la), 0.012, TREE[2] + lr * Math.sin(la)], unit([Math.cos(ly), 0.04, Math.sin(ly)]), [0, 1, 0], 0.12 + R() * 0.05, dyes[i % 4]);
    })();
    SEATS = [[TREE[0], TREE[2], 0.34], [pa[0], pa[2], 0.42], [pd[0], pd[2], 0.42], [pb[0], pb[2], 0.45], [pe[0], pe[2], 0.45], [pc[0], pc[2], 0.5], [pd[0] + 0.5, pd[2] + 0.2, 0.4], [pe[0] - 0.4, pe[2] - 0.5, 0.4]];
    /* The glade: the one thing here that is solid. A disc of deep colour on the ground, banded from green through
       teal to blue, soft at its edge, and deeper where the tree and the people shade it. */
    var GP = [], GC = [], bands = [[0, '#0B5A2C'], [0.3, '#0A6748'], [0.55, '#0A5F6C'], [0.8, '#11507E'], [1, '#0C5F58']].map(function (b) { return [b[0], rgb(b[1])]; });
    var shades = [[TREE[0], TREE[2], 1.4, 0.55], [pb[0], pb[2], 0.55, 0.4], [pe[0], pe[2], 0.6, 0.4], [pc[0], pc[2] + 0.1, 0.8, 0.4], [pa[0] - 0.2, pa[2] + 0.3, 0.55, 0.3], [pd[0] + 0.35, pd[2] + 0.3, 0.65, 0.3]], deep = rgb('#02321F');
    function ground(x, z) {
      var r = Math.sqrt(x * x + z * z) / GLADE, sx = Math.max(0, Math.min(1, (x * 0.8 + z * 0.6) / GLADE * 0.5 + 0.5)), k = 0, c, q, sh = 0, dx, dz, a;
      while (k < bands.length - 2 && sx > bands[k + 1][0]) k++;
      c = mix(bands[k][1], bands[k + 1][1], (sx - bands[k][0]) / (bands[k + 1][0] - bands[k][0]));
      for (q = 0; q < shades.length; q++) { dx = x - shades[q][0]; dz = z - shades[q][1]; sh += shades[q][3] * Math.exp(-(dx * dx + dz * dz) / (shades[q][2] * shades[q][2])); }
      c = mix(c, deep, Math.min(0.75, sh));
      a = r < 0.7 ? 1 : Math.max(0, 1 - (r - 0.7) / 0.3); a = a * a * (3 - 2 * a);
      GP.push(x, 0, z); GC.push(c[0], c[1], c[2], a * 0.92);
    }
    var rings = 22, seg = 64, r1, r2, a1, a2, j;
    for (i = 0; i < rings; i++) for (j = 0; j < seg; j++) {
      r1 = GLADE * i / rings; r2 = GLADE * (i + 1) / rings; a1 = 2 * Math.PI * j / seg; a2 = 2 * Math.PI * (j + 1) / seg;
      ground(r1 * Math.cos(a1), r1 * Math.sin(a1)); ground(r2 * Math.cos(a1), r2 * Math.sin(a1)); ground(r2 * Math.cos(a2), r2 * Math.sin(a2));
      if (i) { ground(r1 * Math.cos(a1), r1 * Math.sin(a1)); ground(r2 * Math.cos(a2), r2 * Math.sin(a2)); ground(r1 * Math.cos(a2), r1 * Math.sin(a2)); }
    }
    /* everything that always shows first, then each young tree, so that each is one run of the strip */
    var sorted = THREADS.filter(function (t) { return t.group < 0; }), runs = [], first = 0, packed;
    young.forEach(function (y, k) { sorted = sorted.concat(THREADS.filter(function (t) { return t.group === k; })); });
    packed = pack(sorted);
    [-1].concat(young.map(function (y, k) { return k; })).forEach(function (g) {
      var n = sorted.filter(function (t) { return t.group === g; }).length, from, to;
      if (!n) return;
      from = packed.spans[first * 2]; to = packed.spans[(first + n - 1) * 2] + 2 * packed.spans[(first + n - 1) * 2 + 1];
      runs.push([from, to - from, g]); first += n;
    });
    THREADS = [];
    return { P: packed.P, Q: packed.Q, M: packed.M, spans: packed.spans, runs: runs, threads: sorted.length, points: packed.points, leaves: leaves, young: young, GP: new Float32Array(GP), GC: new Float32Array(GC) };
  }

  /* ------------------------------------------------------------------ the view
     The eye looks a little down on the glade, from a distance set by the shape of the picture: a wide panel is
     filled from the grass to the lower boughs, a narrow one shows the whole tree. `shift` moves the scene sideways
     without bending it, which leaves room for the words on a wide panel. What comes back is the two tables of
     sixteen numbers the graphics card wants: the scene as the eye sees it, and the eye's lens. */
  var FOV = 24 * Math.PI / 180, LIGHT = unit([-0.5, 0.7, 0.5]), REST = 0, TILT = 0.21;
  function camera(w, h, yaw, pitch, shift) {
    var asp = w / h, wide = Math.max(0, Math.min(1, (asp - 1.15) / 0.7)), reach = 2.3 + 0.35 * wide;
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    /* the eye looks at a point on the trunk, lower down the higher the eye is lifted, so that the people nearest it stay in the picture */
    var tall = Math.max(1.56, reach / (asp * (1 - Math.abs(shift)))), aim = Math.min(1.5, tall - 0.88) - 1.5 * (sp - Math.sin(TILT));
    var dist = tall / Math.tan(FOV / 2), f = 1 / Math.tan(FOV / 2), near = Math.max(0.5, dist - 5), far = dist + 7;
    return {
      mv: [cy, sp * sy, -cp * sy, 0, 0, cp, sp, 0, sy, -sp * cy, cp * cy, 0, 0, -aim * cp, -aim * sp - dist, 1],
      pr: [f / asp, 0, 0, 0, 0, f, 0, 0, -shift, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0],
      dist: dist
    };
  }
  /* A young tree stands at the edge of the glade. Turned far enough, it would come between the eye and the people,
     so as it comes round in front of them its threads thin out and it goes: 1 is fully drawn, 0 is gone. `at` is
     where it stands. What is measured is how far that is towards the eye, and how far to one side: a tree that
     stands well to the side of the people hides nobody, and stays. */
  function standing(at, yaw) {
    var c = Math.cos(yaw), s = Math.sin(yaw), near = Math.max(0, Math.min(1, (at[1] * c - at[0] * s - 0.6) / 0.9)), aside = Math.max(0, Math.min(1, (Math.abs(at[0] * c + at[1] * s) - 1.3) / 1.0));
    return 1 - near * near * (3 - 2 * near) * (1 - aside * aside * (3 - 2 * aside));
  }
  /* how wide a thread is drawn, in the page's pixels: a little finer on a small picture, where everything is smaller.
     EDGE is the clear space a thread keeps on either side of it, as a share of that. */
  function weightOfThread(cssWidth) { return 1.0 + 0.3 * Math.max(0, Math.min(1, (cssWidth - 380) / 520)); }
  var EDGE = 0.8;

  /* ------------------------------------------------------------------ drawing with the graphics card
     Every thread is drawn twice. First a little wider than it is and a hair further off, as nothing at all but kept
     in the way of whatever lies behind: that leaves a clear edge wherever one thread passes in front of another,
     which is what keeps a bundle of threads from running together. Then the thread itself. Last the glade, laid in
     behind everything, which shows only where nothing has been drawn. The leaves that are falling are threads like
     the rest, set down afresh for each picture. */
  var VS = 'attribute vec3 aP;attribute vec4 aT;attribute vec4 aN;attribute vec4 aM;uniform mat4 uMV;uniform mat4 uPR;uniform vec2 uPx;uniform vec4 uWide;' +
    'uniform vec3 uLit[' + STUFF.length + '];uniform vec3 uShade[' + STUFF.length + '];uniform float uHeavy[' + STUFF.length + '];uniform vec3 uLight;uniform vec2 uHaze;varying vec3 vCol;' +
    'void main(){int m=int(aM.x+.5);vec4 v=uMV*vec4(aP,1.);vec3 n=normalize(mat3(uMV)*aN.xyz);' +
    'float tone=clamp(dot(n,uLight)*.5+.5,0.,1.);tone=tone*tone*(3.-2.*tone);float haze=clamp((-v.z-uHaze.x)/(uHaze.y-uHaze.x),0.,1.);float whole=aM.z/255.;' +
    'vec4 c=uPR*v;vec4 e=uPR*(v+vec4(mat3(uMV)*aT.xyz,0.)*.02);vec2 d=(e.xy/e.w-c.xy/c.w)/uPx;float l=length(d);d=l>1e-4?d/l:vec2(1.,0.);' +
    'float w=uWide.x*(aM.y/100.)*uHeavy[m]*(.62+.6*tone)*(1.-.35*haze)*(.5+.5*whole)*uWide.w;w+=uWide.y*step(.05,w);' +
    'v.xyz*=1.+uWide.z/length(v.xyz);c=uPR*v;c.xy+=vec2(-d.y,d.x)*sign(aT.w)*.5*w*uPx*c.w;' +
    'vCol=mix(mix(uShade[m],uLit[m],tone),uShade[m],.45*haze+.3*(1.-whole));gl_Position=c;}';
  var FS = 'precision mediump float;varying vec3 vCol;void main(){gl_FragColor=vec4(vCol,1.);}';
  var GVS = 'attribute vec3 aP;attribute vec4 aC;uniform mat4 uMV;uniform mat4 uPR;varying vec4 vC;void main(){vC=aC;gl_Position=uPR*(uMV*vec4(aP,1.));}';
  var GFS = 'precision mediump float;varying vec4 vC;void main(){gl_FragColor=vec4(vC.rgb*vC.a,vC.a);}';
  var PUSH = 0.0012;                                                 /* how much further off the clear edge is set, in metres */
  function painter(canvas, model) {
    var gl = null, tries = ['webgl', 'experimental-webgl'], i;
    for (i = 0; i < tries.length && !gl; i++) { try { gl = canvas.getContext(tries[i], { alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, powerPreference: 'low-power' }); } catch (e) { gl = null; } }
    if (!gl) return null;
    function compile(vs, fs) {
      function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; }
      var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'program');
      return p;
    }
    function buffer(data) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
    function attr(p, name, buf, size, type, norm, stride, offset) { var a = gl.getAttribLocation(p, name); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, type || gl.FLOAT, !!norm, stride || 0, offset || 0); }
    var prog = compile(VS, FS), gprog = compile(GVS, GFS), U = {}, G = {};
    ['uMV', 'uPR', 'uPx', 'uWide', 'uLit', 'uShade', 'uHeavy', 'uLight', 'uHaze'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    ['uMV', 'uPR'].forEach(function (n) { G[n] = gl.getUniformLocation(gprog, n); });
    var bP = buffer(model.P), bQ = buffer(model.Q), bM = buffer(model.M), bGP = buffer(model.GP), bGC = buffer(model.GC), lP = gl.createBuffer(), lQ = gl.createBuffer(), lM = gl.createBuffer();
    var lit = [], shade = [], heavy = [];
    STUFF.forEach(function (s) { lit = lit.concat(rgb(s[0])); shade = shade.concat(rgb(s[1])); heavy.push(s[2]); });
    return {
      turns: true, least: 2, sharpest: 3,
      draw: function (yaw, pitch, shift, scale, cssWidth, clock) {
        var w = canvas.width, h = canvas.height, cam = camera(w, h, yaw, pitch, shift), fine = weightOfThread(cssWidth) * scale;
        var show = model.young.map(function (at) { return standing(at, yaw); }), falling = pack(loose(clock || 0));
        function fixed() { attr(prog, 'aP', bP, 3); attr(prog, 'aT', bQ, 4, gl.BYTE, true, 8, 0); attr(prog, 'aN', bQ, 4, gl.BYTE, true, 8, 4); attr(prog, 'aM', bM, 4, gl.UNSIGNED_BYTE, false, 4, 0); }
        function fallen(edge, push) { attr(prog, 'aP', lP, 3); attr(prog, 'aT', lQ, 4, gl.BYTE, true, 8, 0); attr(prog, 'aN', lQ, 4, gl.BYTE, true, 8, 4); attr(prog, 'aM', lM, 4, gl.UNSIGNED_BYTE, false, 4, 0); gl.uniform4f(U.uWide, fine, edge, push, 1); gl.drawArrays(gl.TRIANGLE_STRIP, falling.from, falling.count); }
        /* draw the runs that are showing by more than `over`: `edge` is the clear space to add on both sides, `push` how much further off to set it */
        function run(over, edge, push) {
          model.runs.forEach(function (r) {
            var v = r[2] < 0 ? 1 : show[r[2]];
            if (v <= over) return;
            gl.uniform4f(U.uWide, fine, edge, push, v);
            gl.drawArrays(gl.TRIANGLE_STRIP, r[0], r[1]);
          });
        }
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, lP); gl.bufferData(gl.ARRAY_BUFFER, falling.P, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, lQ); gl.bufferData(gl.ARRAY_BUFFER, falling.Q, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, lM); gl.bufferData(gl.ARRAY_BUFFER, falling.M, gl.DYNAMIC_DRAW);
        gl.uniformMatrix4fv(U.uMV, false, cam.mv); gl.uniformMatrix4fv(U.uPR, false, cam.pr); gl.uniform2f(U.uPx, 2 / w, 2 / h);
        gl.uniform3fv(U.uLit, lit); gl.uniform3fv(U.uShade, shade); gl.uniform1fv(U.uHeavy, heavy); gl.uniform3fv(U.uLight, LIGHT);
        gl.uniform2f(U.uHaze, cam.dist - 1.5, cam.dist + 3.2);
        /* the clear edges: only of what is wholly there, so that a young tree on its way out hides nothing */
        gl.colorMask(false, false, false, false); fixed(); run(0.999, 2 * EDGE * fine, PUSH); fallen(2 * EDGE * fine, PUSH);
        /* the threads */
        gl.colorMask(true, true, true, true); fallen(0, 0); fixed(); run(0.004, 0, 0);
        /* the glade, behind */
        gl.useProgram(gprog); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.ONE, gl.ONE_MINUS_DST_ALPHA, gl.ONE);
        attr(gprog, 'aP', bGP, 3); attr(gprog, 'aC', bGC, 4);
        gl.uniformMatrix4fv(G.uMV, false, cam.mv); gl.uniformMatrix4fv(G.uPR, false, cam.pr);
        gl.drawArrays(gl.TRIANGLES, 0, model.GP.length / 3);
      },
      end: function () { var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    };
  }

  /* ------------------------------------------------------------------ drawing without the graphics card
     Where the browser cannot draw in three dimensions the same threads are drawn once, as a still picture: in
     short lengths, the far ones first, each clearing its edge out of what is already there before it is drawn. */
  function sketch(canvas, model) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var dye = STUFF.map(function (s) { return [rgb(s[0]), rgb(s[1]), s[2]]; });
    return {
      turns: false, least: 1, sharpest: 2,
      draw: function (yaw, pitch, shift, scale, cssWidth) {
        var w = canvas.width, h = canvas.height, cam = camera(w, h, yaw, pitch, shift), mv = cam.mv, pr = cam.pr, P = model.P, Q = model.Q, M = model.M, spans = model.spans, fine = weightOfThread(cssWidth) * scale, edge = EDGE * fine;
        var lengths = [], k, j, v, n, vx, vy, vz, x, y, z, t, q, m, c, tone, haze, whole, far0 = cam.dist - 1.5;
        function see(px, py, pz) { vx = mv[0] * px + mv[4] * py + mv[8] * pz + mv[12]; vy = mv[1] * px + mv[5] * py + mv[9] * pz + mv[13]; vz = mv[2] * px + mv[6] * py + mv[10] * pz + mv[14]; return [((pr[0] * vx + pr[8] * vz) / -vz * 0.5 + 0.5) * w, (0.5 - pr[5] * vy / -vz * 0.5) * h, -vz]; }
        [model, pack(loose(0))].forEach(function (set) {            /* the grove, then the leaves that are in the air as it opens */
        P = set.P; Q = set.Q; M = set.M; spans = set.spans;
        for (k = 0; k < spans.length / 2; k++) {
          n = spans[k * 2 + 1];
          for (j = 0; j + 1 < n; j += 3) {                           /* a length of thread: four points, sharing one with the next */
            q = { xy: [], z: 0 }; tone = 0; whole = 0;
            for (t = j; t < Math.min(n, j + 4); t++) {
              v = spans[k * 2] + 2 * t; c = see(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); q.xy.push(c[0], c[1]); q.z += c[2];
              x = Q[v * 8 + 4] / 127; y = Q[v * 8 + 5] / 127; z = Q[v * 8 + 6] / 127;
              m = Math.max(0, Math.min(1, ((mv[0] * x + mv[4] * y + mv[8] * z) * LIGHT[0] + (mv[1] * x + mv[5] * y + mv[9] * z) * LIGHT[1] + (mv[2] * x + mv[6] * y + mv[10] * z) * LIGHT[2]) * 0.5 + 0.5));
              tone += m * m * (3 - 2 * m); whole += M[v * 4 + 2] / 255;
            }
            n = spans[k * 2 + 1]; t = q.xy.length / 2; q.z /= t; tone /= t; whole /= t; v = spans[k * 2] + 2 * j; m = dye[M[v * 4]];
            haze = Math.max(0, Math.min(1, (q.z - far0) / 4.7)); x = 0.45 * haze + 0.3 * (1 - whole);
            q.wd = fine * (M[v * 4 + 1] / 100) * m[2] * (0.62 + 0.6 * tone) * (1 - 0.35 * haze) * (0.5 + 0.5 * whole);
            c = mix(mix(m[1], m[0], tone), m[1], x); q.ink = 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ')';
            lengths.push(q);
          }
        }
        });
        lengths.sort(function (a, b) { return b.z - a.z; });
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h); ctx.lineJoin = 'round';
        function trace(q) { ctx.beginPath(); ctx.moveTo(q.xy[0], q.xy[1]); for (j = 2; j < q.xy.length; j += 2) ctx.lineTo(q.xy[j], q.xy[j + 1]); ctx.stroke(); }
        lengths.forEach(function (q) {
          ctx.globalCompositeOperation = 'destination-out'; ctx.lineCap = 'butt'; ctx.strokeStyle = '#000'; ctx.lineWidth = q.wd + 2 * edge; trace(q);
          ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'round'; ctx.strokeStyle = q.ink; ctx.lineWidth = q.wd; trace(q);
        });
        /* the glade, laid in behind */
        ctx.globalCompositeOperation = 'destination-over';
        var GP = model.GP, GC = model.GC, a, b;
        for (k = 0; k < GP.length / 9; k++) {
          a = see(GP[k * 9], GP[k * 9 + 1], GP[k * 9 + 2]); b = see(GP[k * 9 + 3], GP[k * 9 + 4], GP[k * 9 + 5]); c = see(GP[k * 9 + 6], GP[k * 9 + 7], GP[k * 9 + 8]);
          ctx.fillStyle = 'rgba(' + Math.round(GC[k * 12] * 255) + ',' + Math.round(GC[k * 12 + 1] * 255) + ',' + Math.round(GC[k * 12 + 2] * 255) + ',' + ((GC[k * 12 + 3] + GC[k * 12 + 7] + GC[k * 12 + 11]) / 3).toFixed(3) + ')';
          ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6;
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
      },
      end: function () {}
    };
  }

  /* ------------------------------------------------------------------ on the page */
  var model = null, live = null, shown = false;
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  CQ.grove = {
    /* Draw the grove on a canvas and let it be turned. `still: true` asks for the still picture. */
    mount: function (canvas, opts) {
      opts = opts || {};
      if (live) live.end();
      if (!canvas || !canvas.getContext) return;
      if (!model) model = build();
      var st = { yaw: REST, pitch: TILT, frames: 0, mode: 'none', clock: 0, falling: false }, pen = null, raf = 0, over = false, hold = null, spin = 0, glide = null, last = 0, watch = null, slow = 0, wired = false;
      var seen = true, eye = null, due = true, drawnAt = -1e9, drew = false;

      function setUp() {
        pen = null;
        /* a canvas that has been asked for three dimensions and could not manage them cannot be drawn on any other way, so a
           new one takes its place */
        if (!opts.still) { try { pen = painter(canvas, model); } catch (e) { pen = null; var fresh = canvas.cloneNode(false); if (canvas.parentNode) canvas.parentNode.replaceChild(fresh, canvas); canvas = fresh; if (wired) listen(); } }
        if (!pen) { try { pen = sketch(canvas, model); } catch (e2) { pen = null; } }
        st.mode = !pen ? 'none' : pen.turns ? 'turning' : 'still';
        canvas.setAttribute('data-grove', st.mode);
      }
      function measure() {
        /* threads are fine, so they are drawn at twice the size of the page at least and brought down, which keeps them smooth */
        var r = canvas.getBoundingClientRect(), s = Math.min(Math.max(window.devicePixelRatio || 1, pen.least || 1), pen.sharpest || 3);
        if (r.width < 2 || r.height < 2) return null;
        s = Math.min(s, Math.sqrt(4e6 / (r.width * r.height)));
        var w = Math.round(r.width * s), h = Math.round(r.height * s);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        return { scale: w / r.width, width: r.width, shift: parseFloat(window.getComputedStyle(canvas).getPropertyValue('--grove-shift')) || 0 };
      }
      function draw() {
        if (over || !pen) return;
        if (!document.documentElement.contains(canvas)) { end(); return; }
        var m = measure();
        if (!m) return;
        pen.draw(st.yaw, st.pitch, m.shift, m.scale, m.width, st.clock); st.frames++;
      }
      function frame(now) {
        raf = 0;
        var dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016), more = false, quick = !!hold, t;
        /* where drawing is slow (no graphics card to speak of), nothing moves on its own: it would only judder. What is
           timed is how long it was from one picture to the next call here */
        if (drew) slow = last && now - last > 90 ? slow + 1 : 0;
        last = now; drew = false;
        if (slow > 2) { if (glide) { st.yaw = glide.to; if (glide.tilt) st.pitch = glide.tilt[1]; } glide = null; spin = 0; st.falling = false; }
        if (glide) {
          t = Math.min(1, (now - glide.t0) / glide.ms); if (glide.t0 === 0) { glide.t0 = now; t = 0; }
          st.yaw = glide.from + (glide.to - glide.from) * (1 - Math.pow(1 - t, 3));
          if (glide.tilt) st.pitch = glide.tilt[0] + (glide.tilt[1] - glide.tilt[0]) * (1 - Math.pow(1 - t, 3));
          if (t < 1) more = true; else glide = null;
          quick = true;
        }
        else if (!hold && Math.abs(spin) > 0.02) { st.yaw += spin * dt; spin *= Math.exp(-3.2 * dt); more = true; quick = true; }
        /* the leaves come down whether or not anything else is moving, for as long as the picture is in sight */
        if (st.falling && seen) { st.clock += dt; more = true; }
        /* with only the leaves moving, thirty pictures a second are plenty */
        if (due || quick || now - drawnAt >= 30) { draw(); due = false; drawnAt = now; drew = true; }
        if (more) again(); else last = 0;
      }
      function again() { if (!raf && !over) raf = window.requestAnimationFrame(frame); }
      function ask() { due = true; again(); }
      function used() { canvas.setAttribute('data-turned', ''); }

      function down(e) {
        if (!pen || !pen.turns || (e.pointerType === 'mouse' && e.button !== 0)) return;
        hold = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; spin = 0; glide = null;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
        canvas.setAttribute('data-held', '');
      }
      function move(e) {
        if (!hold || e.pointerId !== hold.id) return;
        var dx = e.clientX - hold.x, dy = e.clientY - hold.y, dt = Math.max(1, e.timeStamp - hold.t) / 1000, turn = dx * 0.0062;
        st.yaw += turn;
        if (e.pointerType !== 'touch') st.pitch = Math.max(0.07, Math.min(0.62, st.pitch + dy * 0.003));
        spin = 0.7 * spin + 0.3 * (turn / dt);
        hold.x = e.clientX; hold.y = e.clientY; hold.t = e.timeStamp;
        if (dx || dy) used();
        ask();
      }
      function up(e) {
        if (!hold || e.pointerId !== hold.id) return;
        if (e.timeStamp - hold.t > 90 || calm()) spin = 0;
        spin = Math.max(-6, Math.min(6, spin));
        hold = null; canvas.removeAttribute('data-held');
        ask();
      }
      /* turn by a step to one side, or with no step go back to the view the picture opened with, by the shorter way round */
      function go(step) {
        var to = step ? (glide ? glide.to : st.yaw) + step * Math.PI / 12 : REST + Math.round((st.yaw - REST) / (2 * Math.PI)) * 2 * Math.PI;
        spin = 0; used();
        if (calm()) { st.yaw = to; if (!step) st.pitch = TILT; glide = null; }
        else glide = { from: st.yaw, to: to, t0: 0, ms: step ? 320 : 600, tilt: step ? null : [st.pitch, TILT] };
        ask();
      }
      function key(e) {
        if (!pen || !pen.turns || e.altKey || e.ctrlKey || e.metaKey) return;
        var step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        if (!step && e.key !== 'Home') return;
        e.preventDefault(); go(step);
      }
      function twice(e) { if (pen && pen.turns) { e.preventDefault(); go(0); } }
      function lost(e) { e.preventDefault(); pen = null; }
      /* let the leaves fall, or stop them where they are. They do not fall for a visitor who has asked for less motion,
         nor in the still picture */
      function fall(on) { st.falling = !!on && !!pen && pen.turns && !calm(); slow = 0; if (st.falling) ask(); return st.falling; }
      function found() { setUp(); ask(); }
      function end() {
        if (over) return;
        over = true;
        if (raf) window.cancelAnimationFrame(raf);
        if (watch) watch.disconnect(); else window.removeEventListener('resize', ask);
        if (eye) eye.disconnect();
        if (pen) pen.end();
        if (live === handle) live = null;
      }

      function listen() {
        canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
        canvas.addEventListener('keydown', key); canvas.addEventListener('dblclick', twice);
        canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', found);
        if (watch) watch.disconnect();
        if (window.ResizeObserver) { watch = new window.ResizeObserver(ask); watch.observe(canvas); } else if (!wired) window.addEventListener('resize', ask);
        /* nothing is drawn while the picture is scrolled out of sight */
        if (eye) eye.disconnect();
        if (window.IntersectionObserver) { eye = new window.IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; if (seen) ask(); }); eye.observe(canvas); }
        wired = true;
      }

      setUp();
      listen();
      /* the first time it is shown, the scene swings round into place, which is also how a visitor learns it turns */
      if (pen && pen.turns && !shown && !calm()) { st.yaw = REST - 0.6; st.swing = true; glide = { from: st.yaw, to: REST, t0: 0, ms: 1900 }; }
      shown = true;
      fall(opts.fall !== false);
      var handle = { end: end, state: st, fall: fall };
      live = handle;
      ask();
    },
    /* how it is drawn ('turning', 'still' or 'none'), where it is turned to, whether it swung into place, how much of
       each young tree is showing, whether the leaves are falling, the time by their clock and how high each one is */
    state: function () {
      if (!live) return null;
      var st = live.state, drop = [], i;
      for (i = 0; i < LOOSE; i++) drop.push(+looseLeaf(i, st.clock).base[1].toFixed(3));
      return { mode: st.mode, yaw: st.yaw, pitch: st.pitch, swing: !!st.swing, frames: st.frames, threads: model.threads, points: model.points, leaves: model.leaves,
        young: model.young.map(function (at) { return standing(at, st.yaw); }), falling: st.falling, clock: st.clock, drop: drop };
    },
    /* stop the leaves where they are, or let them fall again */
    fall: function (on) { return live ? live.fall(on) : false; },
    unmount: function () { if (live) live.end(); }
  };
})();
