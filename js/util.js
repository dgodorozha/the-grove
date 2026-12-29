/* Small helpers shared by every page. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  CQ.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); };

  CQ.uid = function (prefix) {
    return prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  };

  CQ.initials = function (name) {
    var parts = String(name || '?').trim().split(/\s+/).filter(function (w) { return /[A-Za-z\u00C0-\u017E]/.test(w.charAt(0)); });
    if (!parts.length) return '?';
    var first = parts[0].charAt(0), last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  };

  CQ.hue = function (id) {
    var h = 0, s = String(id || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997;
    return h % 6;
  };

  /* Avatar tile with initials. size: '' or 's'. */
  CQ.avatar = function (p, size, noLink) {
    var cls = 'av' + (size ? ' av--' + size : '') + ' av--' + CQ.hue(p.id);
    var inner = CQ.esc(CQ.initials(p.name));
    if (noLink) return '<span class="' + cls + '" aria-hidden="true">' + inner + '</span>';
    return '<a class="' + cls + '" href="#/u/' + CQ.esc(p.id) + '" aria-label="' + CQ.esc(p.name) + '">' + inner + '</a>';
  };
  CQ.instAvatar = function (inst, size, href) {
    var words = String(inst.name || '').replace(/\b(The|of|and|for|at|in)\b/g, ' ').trim().split(/\s+/);
    var txt = words.slice(0, 3).map(function (w) { return w.charAt(0); }).join('').toUpperCase();
    var b = CQ.brandOf(inst), style = b ? ' style="background:' + b.bg + ';color:' + b.fg + ';border-color:transparent"' : '';
    return '<a class="av av--inst' + (size ? ' av--' + size : '') + '"' + style + ' href="' + (href || '#/i/' + CQ.esc(inst.id)) + '" aria-label="' + CQ.esc(inst.name) + '">' + CQ.esc(txt) + '</a>';
  };

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }

  CQ.timeAgo = function (iso) {
    var d = new Date(iso), s = (Date.now() - d.getTime()) / 1000;
    if (s < 60) return 'now';
    if (s < 3600) return Math.floor(s / 60) + ' min';
    if (s < 86400) return Math.floor(s / 3600) + ' h';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' d';
    return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '');
  };
  CQ.clock = function (iso) { var d = new Date(iso); return two(d.getHours()) + ':' + two(d.getMinutes()); };
  CQ.dayLabel = function (iso) {
    var d = new Date(iso), now = new Date(), y = new Date(now.getTime() - 86400000);
    if (sameDay(d, now)) return 'Today';
    if (sameDay(d, y)) return 'Yesterday';
    return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
  };
  CQ.dayKey = function (iso) { var d = new Date(iso); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
  CQ.listTime = function (iso) {
    var d = new Date(iso), now = new Date();
    if (sameDay(d, now)) return CQ.clock(iso);
    if (now.getTime() - d.getTime() < 86400000 * 6) return DAYS[d.getDay()].slice(0, 3);
    return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3);
  };

  /* An institution's own colour, with text that reads on it. */
  CQ.onColour = function (hex) {
    var c = String(hex || '').replace('#', '');
    function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    var L = 0.2126 * lin(parseInt(c.slice(0, 2), 16)) + 0.7152 * lin(parseInt(c.slice(2, 4), 16)) + 0.0722 * lin(parseInt(c.slice(4, 6), 16));
    return 1.05 / (L + 0.05) >= 3 ? '#FFFFFF' : '#1F1F1F';
  };
  var HEX = /^#[0-9A-Fa-f]{6}$/;
  CQ.brandOf = function (inst) {
    if (!inst || !HEX.test(inst.brand || '')) return null;
    return { bg: inst.brand, fg: HEX.test(inst.brand_fg || '') ? inst.brand_fg : CQ.onColour(inst.brand) };
  };
  CQ.brandStyle = function (inst) { var b = CQ.brandOf(inst); return b ? ' style="--bg:' + b.bg + ';--fg:' + b.fg + '"' : ''; };

  CQ.dateRange = function (a, b) {
    function parts(v) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null; }
    var s = parts(a), e = parts(b);
    if (!s) return 'Dates to be announced';
    if (!e || (e.y === s.y && e.m === s.m && e.d === s.d)) return s.d + ' ' + MONTHS[s.m] + ' ' + s.y;
    if (s.y === e.y && s.m === e.m) return s.d + ' - ' + e.d + ' ' + MONTHS[s.m] + ' ' + s.y;
    if (s.y === e.y) return s.d + ' ' + MONTHS[s.m] + ' - ' + e.d + ' ' + MONTHS[e.m] + ' ' + s.y;
    return s.d + ' ' + MONTHS[s.m] + ' ' + s.y + ' - ' + e.d + ' ' + MONTHS[e.m] + ' ' + e.y;
  };

  /* "Machine learning" becomes "machine-learning": an area as it appears in an address, and how two
     spellings of the same area are matched. */
  var NOT_WORD = /[^a-z0-9]+/g;
  try { NOT_WORD = new RegExp('[^\\p{L}\\p{N}]+', 'gu'); } catch (e) { /* an older browser: plain letters and digits only */ }
  CQ.slug = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(NOT_WORD, '-').replace(/^-+|-+$/g, ''); };
  CQ.num = function (n) { return Number(n || 0).toLocaleString('en-GB'); };
  CQ.plural = function (n, one, many) { return CQ.num(n) + ' ' + (Number(n) === 1 ? one : many); };

  /* Escape text, then turn web addresses into links. */
  CQ.rich = function (text) {
    return CQ.esc(text).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  };

  CQ.debounce = function (fn, ms) {
    var t; return function () { var a = arguments, me = this; clearTimeout(t); t = setTimeout(function () { fn.apply(me, a); }, ms); };
  };

  /* Icons: plain line drawings. */
  var P = {
    feed: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17.5 14.3c2.5.4 4 2.3 4 5.2"/>',
    inst: '<path d="M3 10l9-6 9 6M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20h18"/>',
    hash: '<path d="M9 3L7 21M17 3l-2 18M4 8.5h17M3 15.5h17"/>',
    msg: '<path d="M4 5h16v11H9l-5 4z"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    heart: '<path d="M12 20s-7.5-4.7-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.3 12 20 12 20z"/>',
    send: '<path d="M4 12l16-8-6 16-3-6.5z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    ext: '<path d="M14 5h5v5M19 5l-8 8M11 7H5v12h12v-6"/>',
    set: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    book: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    lab: '<path d="M9 3.5h6M10 3.5v5.6L4.9 18a2 2 0 001.7 3h10.8a2 2 0 001.7-3L14 9.1V3.5M7.6 15h8.8"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    photo: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l4.8-4.6 3.4 3.2 2.6-2.4L20 17"/>',
    data: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
    ask: '<path d="M20.5 11.5a8.5 8.5 0 01-12.3 7.6L3.6 20.4l1.3-4.4A8.5 8.5 0 1120.5 11.5z"/><path d="M9.7 9.4a2.4 2.4 0 014.6 1c0 1.6-2.3 2-2.3 3.4M12 16.5h.01"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.5 10.5V7.8a3.5 3.5 0 017 0v2.7"/>'
  };
  CQ.icon = function (name) {
    return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || '') + '</svg>';
  };

  /* The mark: a quill pen. The feather is green at the tip and warms to brown towards the shaft;
     the barbs and the spine are drawn in brown ink, and the shaft and nib are brown. On a green
     panel it is drawn in a single colour instead, with the spine cut out. */
  var QUILL = {
    vane: 'M12.64 22.07L12.72 21.91L13.25 21.83L13.75 21.74L14.23 21.64L14.69 21.54L15.13 21.43L15.56 21.32L15.96 21.21L16.35 21.09L16.72 20.96L17.07 20.83L17.4 20.7L17.72 20.56L18.02 20.41L18.3 20.26L18.57 20.11L18.83 19.95L19.07 19.78L19.3 19.61L19.52 19.44L19.73 19.26L19.93 19.08L20.11 18.89L20.29 18.7L20.46 18.51L20.62 18.31L20.78 18.12L20.94 17.92L21.09 17.72L21.24 17.52L21.4 17.33L21.56 17.14L21.64 17.04L17.16 18.02L18.12 17.79L19.04 17.53L19.92 17.24L20.77 16.93L21.58 16.59L22.36 16.22L22.52 16.05L22.69 15.88L22.85 15.71L23.02 15.54L23.19 15.38L23.36 15.22L23.53 15.06L23.7 14.91L23.88 14.76L24.05 14.61L24.23 14.46L24.4 14.32L24.58 14.18L24.76 14.04L24.94 13.91L24.99 13.87L21.06 13.32L21.91 13.38L22.74 13.41L23.54 13.42L24.32 13.39L25.07 13.34L25.8 13.26L25.84 13.23L26.01 13.09L26.19 12.95L26.37 12.81L26.54 12.66L26.72 12.51L26.9 12.36L27.07 12.21L27.25 12.05L27.43 11.9L27.62 11.73L27.8 11.56L27.99 11.39L28.06 11.32L25.44 10.01L26.05 10.15L26.65 10.26L27.24 10.35L27.82 10.42L28.39 10.47L28.95 10.49L28.97 10.47L29.17 10.28L29.39 10.07L29.6 9.86L29.82 9.65L30.05 9.43L30.29 9.2L30.53 8.97L30.78 8.73L31.03 8.48L31.3 8.23L31.57 7.96L31.85 7.69L32.14 7.41L32.44 7.11L32.75 6.79L33.07 6.44L33.4 6L33.4 6L33.4 6L33.04 5.79L32.67 5.63L32.31 5.49L31.95 5.38L31.58 5.28L31.22 5.19L30.86 5.11L30.49 5.05L30.13 5L29.77 4.95L29.41 4.92L29.05 4.9L28.69 4.89L28.33 4.89L27.97 4.9L27.62 4.92L27.27 4.95L26.92 4.99L26.57 5.04L26.23 5.09L25.89 5.16L25.55 5.23L25.21 5.32L24.88 5.41L24.55 5.51L24.23 5.62L23.91 5.73L23.59 5.86L23.27 5.99L22.97 6.13L22.66 6.28L22.36 6.43L22.07 6.59L21.78 6.76L21.49 6.94L21.21 7.12L20.93 7.31L20.66 7.5L20.39 7.69L20.12 7.89L19.86 8.09L19.6 8.3L19.34 8.51L19.09 8.72L18.84 8.93L18.59 9.15L18.35 9.37L18.1 9.59L17.87 9.82L17.63 10.05L17.4 10.28L17.17 10.51L16.94 10.75L16.72 10.98L16.5 11.23L16.28 11.47L16.06 11.71L15.85 11.96L15.64 12.21L15.43 12.46L15.23 12.72L15.03 12.98L14.84 13.24L14.65 13.51L14.47 13.78L14.3 14.06L14.13 14.34L13.97 14.62L13.82 14.91L13.67 15.2L13.54 15.5L13.41 15.8L13.29 16.11L13.18 16.42L13.07 16.74L12.98 17.06L12.9 17.38L12.82 17.71L12.76 18.04L12.7 18.37L12.66 18.71L12.62 19.05L12.6 19.4L12.58 19.75L12.58 20.1L12.59 20.46L12.6 20.82L12.63 21.18L12.67 21.54L12.72 21.91Z',
    shaft: 'M14.12 20.17L12.34 24.15L10.43 29.01L9.39 32.45L9.03 33.42L8.35 34.48L7.72 35.62L7.21 36.6L7.19 36.6L7.36 35.5L7.52 34.21L7.61 32.95L7.91 31.95L9.26 28.58L11.25 23.68L13.32 19.74Z',
    spine: 'M13.41 20.54L13.75 19.9L14.1 19.26L14.46 18.64L14.83 18.02L15.21 17.41L15.6 16.81L15.99 16.21L16.4 15.63L16.82 15.06L17.26 14.5L17.7 13.95L18.16 13.42L18.62 12.9L19.1 12.39L19.6 11.9L20.1 11.42L20.62 10.96L21.15 10.52L21.7 10.09L22.26 9.68L22.83 9.28L23.42 8.91L24.03 8.56L24.65 8.22L25.28 7.91L25.93 7.62L26.6 7.35L27.28 7.1L27.98 6.87L28.69 6.67',
    barbs: 'M13.25 24.09Q15.65 22.72 17.47 21.05M13.92 23.01Q16.55 21.77 18.57 20.21M14.65 21.62Q17.35 20.59 19.46 19.23M15.37 20.24Q18.07 19.39 20.21 18.19M16.94 17.56Q19.58 17.1 21.73 16.26M17.79 16.29Q20.39 16.04 22.53 15.39M18.7 15.08Q21.24 15.03 23.36 14.58M20.68 12.83Q23.04 13.16 25.06 13.08M21.75 11.77Q23.98 12.24 25.91 12.29M25.38 8.92Q27.14 9.43 28.76 9.57M26.77 8.08Q28.39 8.47 29.91 8.51M11.49 22.81Q11.8 20.09 12.69 17.67M12.4 20.77Q12.69 18.07 13.55 15.7M13.45 18.8Q13.8 16.18 14.69 13.89M14.62 16.91Q15.07 14.39 16.01 12.23M15.88 15.1Q16.44 12.7 17.46 10.67M17.25 13.38Q17.93 11.11 19.01 9.23M18.74 11.78Q19.54 9.65 20.69 7.92M20.36 10.33Q21.3 8.38 22.53 6.83M22.12 9.07Q23.2 7.35 24.53 6.04M24.01 8.02Q25.23 6.59 26.64 5.56M26.03 7.2Q27.37 6.13 28.83 5.43'
  };
  var quills = 0;
  CQ.quill = function (o) {
    o = o || {};
    var id = 'cq-quill-' + (++quills), open = '<svg class="' + (o.cls || 'quill') + '" viewBox="5.4 3.6 30 34.6" aria-hidden="true">';
    if (o.fill) {
      return open + '<defs><mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="0" width="40" height="40"><rect width="40" height="40" fill="#fff"/><path d="' + QUILL.spine + '" fill="none" stroke="#000" stroke-width=".52" stroke-linecap="round"/></mask></defs>' +
        '<g mask="url(#' + id + ')" fill="' + o.fill + '"><path d="' + QUILL.vane + '"/><path d="' + QUILL.shaft + '"/></g></svg>';
    }
    return open + '<defs><linearGradient id="' + id + '-g" gradientUnits="userSpaceOnUse" x1="7.2" y1="36.6" x2="33.4" y2="6">' +
        '<stop offset="0" stop-color="#4A2A14"/><stop offset=".28" stop-color="#7A4A22"/><stop offset=".44" stop-color="#8C5E24"/><stop offset=".58" stop-color="#5F7A1C"/><stop offset=".74" stop-color="#128A1C"/><stop offset="1" stop-color="#2E9A05"/></linearGradient>' +
        '<clipPath id="' + id + '-c"><path d="' + QUILL.vane + '"/></clipPath></defs>' +
      '<g fill="url(#' + id + '-g)"><path d="' + QUILL.vane + '"/><path d="' + QUILL.shaft + '"/></g>' +
      '<path d="' + QUILL.barbs + '" clip-path="url(#' + id + '-c)" fill="none" stroke="#3F2A10" stroke-width=".22" stroke-linecap="round" opacity=".7"/>' +
      '<path d="' + QUILL.spine + '" fill="none" stroke="#5A3418" stroke-width=".55" stroke-linecap="round"/></svg>';
  };
  CQ.mark = function (onGreen) { return CQ.quill({ cls: 'brand__mark', fill: onGreen ? '#FFFFFF' : '' }); };
  CQ.brand = function (onGreen, href) {
    return '<a class="brand" href="' + (href || '#/') + '">' + CQ.mark(onGreen) + '<span>The Grove</span></a>';
  };
  CQ.orcidMark = '<svg class="orcid-mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#A6CE39"/><path fill="#fff" d="M7.200 6.400a1 1 0 1 1 0 2 1 1 0 0 1 0-2zM6.500 9.600h1.500v7.800H6.500zM10 9.600h3.300c3 0 4.500 1.900 4.500 3.900 0 2.100-1.700 3.900-4.500 3.900H10zm1.500 1.300v5.200h1.700c2.300 0 3-1.500 3-2.600 0-1.600-1.100-2.600-3-2.600z"/></svg>';

  /* Toasts and dialogs. */
  CQ.toast = function (msg) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3600);
  };

  var lastFocus = null;
  CQ.modal = function (title, bodyHTML) {
    var root = document.getElementById('modal-root');
    lastFocus = document.activeElement;
    root.innerHTML = '<div class="modal" data-act="modal-backdrop"><div class="modal__box" role="dialog" aria-modal="true" aria-label="' + CQ.esc(title) + '">' +
      '<button class="iconbtn modal__close" type="button" data-act="modal-close" aria-label="Close">' + CQ.icon('x') + '</button>' +
      '<h2>' + CQ.esc(title) + '</h2>' + bodyHTML + '</div></div>';
    var first = root.querySelector('input, textarea, select, .modal__box button:not(.modal__close)');
    if (first) first.focus();
    return root.querySelector('.modal__box');
  };
  CQ.closeModal = function () {
    var root = document.getElementById('modal-root');
    if (!root || !root.firstChild) return;
    root.innerHTML = '';
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { /* element has gone */ } }
  };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') CQ.closeModal(); });
})();
