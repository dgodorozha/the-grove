/* Communities with channels, direct messages, and Nearby. */
(function () {
  'use strict';
  var CQ = window.CQ = window.CQ || {};
  var esc = CQ.esc;

  function tile(name) { return '<span class="av av--s av--' + CQ.hue(name) + '" aria-hidden="true">' + esc(CQ.initials(name)) + '</span>'; }
  function withDays(list, each) {
    var last = '', out = '';
    list.forEach(function (m) {
      var k = CQ.dayKey(m.created_at);
      if (k !== last) { out += '<div class="day"><span>' + CQ.dayLabel(m.created_at) + '</span></div>'; last = k; }
      out += each(m);
    });
    return out;
  }
  function toBottom() { var s = document.getElementById('stream'); if (s) s.scrollTop = s.scrollHeight; }
  /* On a wide screen, opening a chat puts the cursor in the message box. Not on a phone, where it would raise the keyboard. */
  function focusComposer(id, opts) {
    if (opts && opts.keepScroll) return;
    var el = document.getElementById(id);
    if (el && window.matchMedia && window.matchMedia('(min-width: 861px)').matches) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
  }

  /* Communities ---------------------------------------------------------------------- */
  function streamHTML(msgs, channel) {
    if (!msgs.length) return '<div class="empty"><b>Nothing in #' + esc(channel.name) + ' yet</b><p>Start the conversation.</p></div>';
    return withDays(msgs, function (m) {
      return '<div class="msg">' + CQ.avatar(m.author, 's') + '<div class="msg__body"><a class="name" href="#/u/' + esc(m.author.id) + '">' + esc(m.author.name) + '</a><span class="t">' + CQ.clock(m.created_at) + '</span><p>' + CQ.rich(m.body) + '</p></div></div>';
    });
  }
  /* Where a community belongs: its institution and department, or its theme if it belongs to no institution. */
  function whereOf(c, long) { return [long ? c.institution_name : c.institution_short, c.department].filter(Boolean).join(', '); }
  function lock(c) { return c.private ? '<span class="lock" title="Private">' + CQ.icon('lock') + '<span class="sr">Private. </span></span>' : ''; }
  function listPane(all, current) {
    var mine = all.filter(function (c) { return c.joined || c.mine; }), others = all.filter(function (c) { return !c.joined && !c.mine; });
    function item(c) {
      var open = current && current.id === c.id;
      var sub = (whereOf(c) || c.theme) + ', ' + (c.memberCount !== null ? CQ.plural(c.memberCount, 'member', 'members') : 'private');
      return '<li><a href="#/c/' + esc(c.id) + '" aria-current="' + !!open + '">' + tile(c.name) + '<span class="row__body"><span class="row__name" style="display:block">' + lock(c) + esc(c.name) + '</span><span class="row__sub" style="display:block">' + esc(sub) + '</span></span>' +
        (c.asks ? '<span class="unread" aria-label="' + CQ.plural(c.asks, 'request', 'requests') + ' to join">' + c.asks + '</span>' : '') + '</a>' +
        (open && current.sees ? '<div class="channels">' + current.channels.map(function (ch) { return '<a href="#/c/' + esc(c.id) + '/' + esc(ch.name) + '" aria-current="' + (current.channel.id === ch.id) + '">#' + esc(ch.name) + '</a>'; }).join('') +
          (current.joined ? '<button class="linkbtn" type="button" data-act="channel-new" data-id="' + esc(c.id) + '">Add a channel</button>' : '') + '</div>' : '') + '</li>';
    }
    return '<aside class="pane-list"><div class="pane-list__head"><h1>Communities</h1><button class="btn btn--small" type="button" data-act="community-new">New</button></div>' +
      (mine.length ? '<h2>Yours</h2><ul class="cl">' + mine.map(item).join('') + '</ul>' : CQ.me ? '<div style="padding:4px 16px 12px" class="muted">You have not joined a community yet. Pick one below.</div>' : '') +
      (others.length ? '<h2>' + (CQ.me ? 'More to join' : 'All communities') + '</h2><ul class="cl">' + others.map(item).join('') + '</ul>' : '') +
      '<p style="padding:16px calc(var(--pad) - 8px) 4px"><a class="linkbtn" href="#/communities/all">Browse all by theme</a></p></aside>';
  }
  function chatPane(c, msgs) {
    var ch = c.channel, where = whereOf(c);
    return '<section class="pane-chat"><header class="chat-head"><a class="iconbtn back" href="#/communities" aria-label="All communities">' + CQ.icon('back') + '</a>' +
      '<div class="grow"><h2>#' + esc(ch.name) + '</h2><p>' + lock(c) + esc(c.name) + (where ? ', ' + esc(where) : '') + (ch.topic ? '<span class="chat-head__topic">: ' + esc(ch.topic) + '</span>' : '') + '</p></div>' +
      (c.mine && c.private ? '<button class="linkbtn' + (c.asks ? ' linkbtn--asks' : '') + '" type="button" data-act="community-asks" data-id="' + esc(c.id) + '">' + (c.asks ? CQ.plural(c.asks, 'request', 'requests') + ' to join' : 'Requests to join') + '</button>' : '') +
      '<button class="linkbtn" type="button" data-act="community-members" data-id="' + esc(c.id) + '">' + CQ.plural(c.memberCount, 'member', 'members') + '</button>' +
      (c.joined && !c.mine ? '<button class="btn btn--small btn--quiet" type="button" data-act="community-leave" data-id="' + esc(c.id) + '">Leave</button>' : '') + '</header>' +
      '<div class="stream" id="stream" tabindex="0" aria-label="Messages in #' + esc(ch.name) + '">' + streamHTML(msgs, ch) + '</div>' +
      (c.joined || c.mine ? '<form class="sendbar" data-form="channel-send"><input type="hidden" name="channel" value="' + esc(ch.id) + '"><label class="sr" for="cm-body">Message #' + esc(ch.name) + '</label><input class="input" id="cm-body" name="body" placeholder="Message #' + esc(ch.name) + '" autocomplete="off"><button class="btn" type="submit">Send</button></form>' :
        '<div class="joinbar"><span><b>' + esc(c.name) + '</b>. ' + esc(c.description) + '</span><button class="btn" type="button" data-act="community-join" data-id="' + esc(c.id) + '">Join to take part</button></div>') + '</section>';
  }
  /* A private community, to someone who is not in it: what it is for, who started it, and how to ask to join. */
  function closedPane(c) {
    var where = whereOf(c, true), by = c.by ? '<a href="#/u/' + esc(c.by.id) + '">' + esc(c.by.name) + '</a>' : 'Whoever started it';
    var act = !CQ.me ? '<button class="btn" type="button" data-act="sign-in">Sign in to ask to join</button>' :
      c.asked ? '<p class="closedpane__note">You have asked to join. ' + (c.by ? esc(c.by.name) : 'Whoever started it') + ' will see your request, and you can read the community once you are let in.</p><button class="btn btn--quiet" type="button" data-act="community-unask" data-id="' + esc(c.id) + '">Withdraw your request</button>' :
      '<button class="btn" type="button" data-act="community-ask" data-id="' + esc(c.id) + '">Ask to join</button>';
    return '<section class="pane-chat"><header class="chat-head"><a class="iconbtn back" href="#/communities" aria-label="All communities">' + CQ.icon('back') + '</a>' +
      '<div class="grow"><h2>' + esc(c.name) + '</h2><p>Private community' + (where ? ' at ' + esc(where) : '') + '</p></div></header>' +
      '<div class="stream"><div class="closedpane">' + CQ.icon('lock') + '<b>Only its members can read this community</b>' + (c.description ? '<p>' + esc(c.description) + '</p>' : '') +
        '<p>' + by + ' started it and lets people in.</p>' + act + '</div></div></section>';
  }
  var openChannel = null;
  CQ.views.communities = {
    nav: 'communities', flush: true, fixed: true,
    render: function (p) {
      return CQ.store.communities().then(function (all) {
        var id = p.id || (all.filter(function (c) { return c.joined || c.mine; })[0] || all.filter(function (c) { return c.sees; })[0] || all[0] || {}).id;
        if (!id) return '<div class="view">' + CQ.pageHead('Communities') + '<div class="empty"><b>No communities yet</b><p>Start one around your field or a method you care about.</p><button class="btn" type="button" data-act="community-new">Start a community</button></div></div>';
        return CQ.store.community(id).then(function (c) {
          if (!c) return '<div class="view">' + CQ.pageHead('Community not found') + '<div class="empty"><b>There is no community at this address</b><a class="btn" href="#/communities">All communities</a></div></div>';
          c.channel = c.channels.filter(function (ch) { return ch.name === p.channel; })[0] || c.channels[0];
          openChannel = c.channel || null;
          if (!c.sees || !c.channel) return '<div class="panes' + (p.id ? ' is-open' : '') + '">' + listPane(all, c) + closedPane(c) + '</div>';
          return CQ.store.channelMessages(c.channel.id).then(function (msgs) {
            return '<div class="panes' + (p.id ? ' is-open' : '') + '">' + listPane(all, c) + chatPane(c, msgs) + '</div>';
          });
        });
      });
    },
    mount: function (root, p, opts) { toBottom(); if (p.id) focusComposer('cm-body', opts); }
  };
  /* A community as a card: on the page of every community, and on an institution's page. */
  function actionFor(c) {
    if (c.joined || c.mine) return '<a class="btn btn--small btn--line" href="#/c/' + esc(c.id) + '">Open</a>';
    if (!c.private) return '<button class="btn btn--small" type="button" data-act="community-join" data-id="' + esc(c.id) + '">Join</button>';
    if (c.asked) return '<button class="btn btn--small btn--quiet" type="button" data-act="community-unask" data-id="' + esc(c.id) + '">Withdraw request</button>';
    return '<button class="btn btn--small" type="button" data-act="community-ask" data-id="' + esc(c.id) + '">Ask to join</button>';
  }
  function cardHTML(c, here) {
    var where = here ? c.department : whereOf(c);
    return '<li class="card"><div class="card__top">' + tile(c.name) + '<div style="min-width:0"><h3><a href="#/c/' + esc(c.id) + '">' + esc(c.name) + '</a></h3><div class="row__meta">' +
        (c.sees ? c.channels.map(function (ch) { return '#' + esc(ch.name); }).join('  ') : 'Only members can read it') + '</div></div></div>' +
      '<p>' + esc(c.description) + '</p><div class="tags">' + (c.private ? '<span class="tag tag--private">' + CQ.icon('lock') + 'Private</span>' : '') + '<span class="tag">' + esc(c.theme) + '</span>' + (where ? '<span class="tag">' + esc(where) + '</span>' : '') + '</div>' +
      '<div class="card__foot"><span class="row__meta">' + (c.asked ? 'You have asked to join' : c.memberCount !== null ? CQ.plural(c.memberCount, 'member', 'members') : c.by ? 'Started by ' + esc(c.by.name) : 'Private') + '</span>' + actionFor(c) + '</div></li>';
  }
  /* An institution's communities: those for the whole of it, then those of each department. A department has a
     page of its own at #/i/<institution>/communities/<department>. */
  CQ.instCommunitiesHTML = function (i, list, dept) {
    var depts = [], here = '#/i/' + esc(i.id) + '/communities', short = i.short || i.name;
    list.forEach(function (c) { if (c.department && depts.indexOf(c.department) === -1) depts.push(c.department); });
    depts.sort(function (a, b) { return a.localeCompare(b); });
    function cards(cs) { return '<ul class="grid">' + cs.map(function (c) { return cardHTML(c, true); }).join('') + '</ul>'; }
    function start(d, label, quiet) { return '<button class="btn' + (quiet ? ' btn--line' : '') + '" type="button" data-act="community-new" data-inst="' + esc(i.id) + '" data-dept="' + esc(d) + '">' + label + '</button>'; }
    var about = 'Anyone can read a public community and join it. A private one is read only by its members, and whoever started it lets people in.';
    if (dept) {
      var own = list.filter(function (c) { return c.department === dept; });
      return '<p class="crumbs"><a href="' + here + '">All communities at ' + esc(short) + '</a></p>' +
        '<div class="commhead"><div><h2>' + esc(dept) + '</h2><p class="muted">Communities in this department at ' + esc(short) + '. ' + about + '</p></div>' + start(dept, 'Start a community here') + '</div>' +
        (own.length ? cards(own) : '<div class="empty"><b>No communities for this department yet</b><p>Start the first. Choose private if only the people you let in should read it.</p></div>');
    }
    var whole = list.filter(function (c) { return !c.department; });
    return '<div class="commhead"><div><p class="muted">Discussions for people at ' + esc(short) + ', for the whole institution or for one department. ' + about + '</p></div>' + start('', 'Start a community') + '</div>' +
      (!list.length ? '<div class="empty"><b>No communities here yet</b><p>Start one for the whole institution or for a department. Choose private if only the people you let in should read it.</p></div>' : '') +
      (whole.length ? '<h2 class="sect">The whole institution</h2>' + cards(whole) : '') +
      depts.map(function (d) {
        return '<h2 class="sect"><a href="' + here + '/' + encodeURIComponent(d) + '">' + esc(d) + '</a></h2>' + cards(list.filter(function (c) { return c.department === d; }));
      }).join('');
  };
  /* Every community, grouped by theme. */
  CQ.views.communitiesAll = {
    nav: 'communities',
    render: function (p) {
      return CQ.store.communities().then(function (all) {
        var themes = [];
        all.forEach(function (c) { if (themes.indexOf(c.theme) === -1) themes.push(c.theme); });
        themes.sort();
        var theme = themes.indexOf(p.theme) !== -1 ? p.theme : '';
        var list = theme ? all.filter(function (c) { return c.theme === theme; }) : all;
        function tab(t, label) { return '<a href="#/communities/all' + (t ? '/' + encodeURIComponent(t) : '') + '" aria-current="' + (theme === t) + '">' + esc(label) + '</a>'; }
        return CQ.pageHead('Communities', 'Places where a field or a method is discussed', (CQ.me ? '<a class="btn btn--line" href="#/communities">Your communities</a>' : '') + '<button class="btn" type="button" data-act="community-new">Start a community</button>') +
          '<nav class="tabs" aria-label="Themes">' + tab('', 'All themes') + themes.map(function (t) { return tab(t, t); }).join('') + '</nav>' +
          '<ul class="grid">' + list.map(function (c) { return cardHTML(c, false); }).join('') + '</ul>';
      });
    }
  };
  CQ.forms['channel-send'] = function (form) {
    var f = form.elements, id = f.channel.value, body = f.body.value;
    if (!body.trim()) return;
    f.body.value = '';
    CQ.store.sendChannelMessage(id, body).then(function () { return CQ.store.channelMessages(id); }).then(function (msgs) {
      var s = document.getElementById('stream'); if (!s) return;
      s.innerHTML = streamHTML(msgs, openChannel || { name: '' }); toBottom(); f.body.focus();
    });
  };
  CQ.actions['community-join'] = function (el) { CQ.store.joinCommunity(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Joined'); }).catch(function (e) { CQ.toast(e.message); }); };
  CQ.actions['community-leave'] = function (el) {
    if (!window.confirm('Leave this community?')) return;
    CQ.store.leaveCommunity(el.dataset.id).then(function () { CQ.go('#/communities'); CQ.toast('You left the community'); });
  };
  /* Asking to join a private community, and taking the request back. */
  CQ.actions['community-ask'] = function (el) {
    CQ.store.askToJoin(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Request sent'); }).catch(function (e) { CQ.toast(e.message); });
  };
  CQ.actions['community-unask'] = function (el) {
    CQ.store.withdrawAsk(el.dataset.id).then(function () { CQ.refresh(); CQ.toast('Request withdrawn'); }).catch(function (e) { CQ.toast(e.message); });
  };
  /* Whoever started a private community sees who has asked to join, and lets them in or declines. */
  function asksHTML(c) {
    if (!c.requests.length) return '<p class="muted">Nobody is waiting. When someone asks to join, they appear here, and the number beside Communities tells you.</p>';
    return '<p class="muted" style="margin-bottom:14px">Whoever you let in can read every channel and write in them.</p><ul class="list list--tight">' + c.requests.map(function (r) {
      return CQ.personRow(r.profile, '<span class="asks__answer"><button class="btn btn--small" type="button" data-act="ask-answer" data-id="' + esc(c.id) + '" data-who="' + esc(r.profile.id) + '" data-yes="1">Let in</button>' +
        '<button class="btn btn--small btn--quiet" type="button" data-act="ask-answer" data-id="' + esc(c.id) + '" data-who="' + esc(r.profile.id) + '" data-yes="">Decline</button></span>');
    }).join('') + '</ul>';
  }
  CQ.actions['community-asks'] = function (el) {
    CQ.store.community(el.dataset.id).then(function (c) { CQ.modal('Asking to join ' + c.name, '<div data-asks-list>' + asksHTML(c) + '</div>'); });
  };
  CQ.actions['ask-answer'] = function (el) {
    var id = el.dataset.id, yes = !!el.dataset.yes;
    CQ.store.answerAsk(id, el.dataset.who, yes).then(function () { return CQ.store.community(id); }).then(function (c) {
      var box = document.querySelector('.modal [data-asks-list]'); if (box) box.innerHTML = asksHTML(c);
      CQ.toast(yes ? 'Let in' : 'Request declined'); CQ.refresh();
    }).catch(function (e) { CQ.toast(e.message); });
  };
  CQ.actions['community-members'] = function (el) {
    CQ.store.community(el.dataset.id).then(function (c) {
      CQ.modal('Members of ' + c.name, '<ul class="list list--tight" data-members>' + c.members.map(function (m) {
        return CQ.personRow(m, c.mine && c.private && CQ.me && m.id !== CQ.me.id ? '<button class="btn btn--small btn--quiet" type="button" data-act="member-remove" data-id="' + esc(c.id) + '" data-who="' + esc(m.id) + '">Remove</button>' : '');
      }).join('') + '</ul>');
    });
  };
  CQ.actions['member-remove'] = function (el) {
    if (!window.confirm('Remove this member? They will no longer be able to read the community.')) return;
    CQ.store.removeMember(el.dataset.id, el.dataset.who).then(function () {
      var row = el.closest('li'); if (row) row.remove();
      CQ.toast('Member removed'); CQ.refresh();
    }).catch(function (e) { CQ.toast(e.message); });
  };
  /* Starting a community: for no institution in particular, for an institution, or for one of its departments,
     and public or private. Started from an institution's page, it belongs there. */
  CQ.actions['community-new'] = function (el) {
    var at = el && el.dataset && el.dataset.inst || '', dept = el && el.dataset && el.dataset.dept || '';
    Promise.all([CQ.store.institutions(), at ? CQ.store.departments(at) : []]).then(function (r) {
      var insts = r[0], home = CQ.me && CQ.me.institution_id || '';
      var opts = '<option value=""' + (!at ? ' selected' : '') + '>No institution: open to anyone, anywhere</option>' + insts.map(function (i) {
        return '<option value="' + esc(i.id) + '"' + (i.id === at ? ' selected' : '') + '>' + esc(i.name) + (i.id === home ? ' (yours)' : '') + '</option>';
      }).join('');
      CQ.modal('Start a community', '<form data-form="community-new"><label class="field"><span>Name</span><input class="input" name="name" required placeholder="Bayesian methods in ecology"></label>' +
        '<label class="field"><span>Theme</span><select class="select" name="theme"><option>Methods</option><option>Computing</option><option>Life sciences</option><option>Physical sciences</option><option>Mathematics</option><option>Social sciences</option><option>Law</option><option>Humanities</option><option>Careers</option></select></label>' +
        '<label class="field"><span>What it is for</span><textarea class="textarea" name="description" placeholder="One sentence that tells people whether to join"></textarea></label>' +
        '<label class="field"><span>Institution</span><select class="select" name="institution" data-change="community-inst">' + opts + '</select><small>A community of an institution is listed on its page, for people there to talk among themselves.</small></label>' +
        '<label class="field" data-dept-field' + (at ? '' : ' hidden') + '><span>Department (optional)</span><input class="input" name="department" list="dept-list" value="' + esc(dept) + '" placeholder="Department of Statistics" autocomplete="off"><datalist id="dept-list">' +
          r[1].map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist><small>Leave it empty for the whole institution.</small></label>' +
        '<fieldset class="field readers"><legend>Who can read it</legend>' +
          '<label><input type="radio" name="private" value="" checked><span><b>Public</b>Anyone can read it and join it.</span></label>' +
          '<label><input type="radio" name="private" value="1"><span><b>Private</b>Only its members can read it. People ask to join, and you let them in.</span></label></fieldset>' +
        '<p class="muted" style="margin-bottom:16px">It starts with two channels, #general and #papers. You can add more.</p><button class="btn" type="submit">Start the community</button></form>');
    });
  };
  CQ.changes['community-inst'] = function (el) {
    var form = el.closest('form'), field = form && form.querySelector('[data-dept-field]'); if (!field) return;
    field.hidden = !el.value;
    CQ.store.departments(el.value).then(function (list) {
      var dl = form.querySelector('#dept-list'); if (dl) dl.innerHTML = list.map(function (d) { return '<option value="' + esc(d) + '">'; }).join('');
    });
  };
  CQ.forms['community-new'] = function (form) {
    var f = form.elements;
    CQ.store.createCommunity({ name: f.name.value, theme: f.theme.value, description: f.description.value.trim(), institution_id: f.institution.value, department: f.institution.value ? f.department.value : '', private: !!f['private'].value })
      .then(function (id) { CQ.closeModal(); CQ.go('#/c/' + id); CQ.toast('Community started'); })
      .catch(function (e) { CQ.toast(e.message); f.name.focus(); });
  };
  CQ.actions['channel-new'] = function (el) {
    CQ.modal('Add a channel', '<form data-form="channel-new"><input type="hidden" name="community" value="' + esc(el.dataset.id) + '"><label class="field"><span>Channel name</span><input class="input" name="name" required placeholder="datasets"><small>One word, lower case.</small></label>' +
      '<label class="field"><span>What it is for (optional)</span><input class="input" name="topic"></label><button class="btn" type="submit">Add the channel</button></form>');
  };
  CQ.forms['channel-new'] = function (form) {
    var f = form.elements, cid = f.community.value;
    CQ.store.addChannel(cid, f.name.value, f.topic.value.trim()).then(function () {
      var name = f.name.value.toLowerCase().replace(/[^a-z0-9]+/g, '');
      CQ.closeModal(); CQ.go('#/c/' + cid + '/' + name); CQ.toast('Channel added');
    }).catch(function (e) { CQ.toast(e.message); });
  };

  /* Direct messages ------------------------------------------------------------------ */
  /* One tick for sent, two for read. The style sheet draws it, so that it looks the same on every computer. The
     character inside is what an old browser shows in its place. */
  var TICK = '<i class="tick">✓</i>';
  function bubblesHTML(msgs, other) {
    if (!msgs.length) return '<div class="empty"><b>No messages yet</b><p>Say hello to ' + esc(other.name.split(' ')[0]) + '.</p></div>';
    return '<div class="bubbles">' + withDays(msgs, function (m) {
      return '<div class="bub' + (m.mine ? ' bub--me' : '') + '"><p>' + CQ.rich(m.body) + '</p><small>' + CQ.clock(m.created_at) + (m.mine ? ' <span class="ticks" role="img" aria-label="' + (m.read ? 'Read' : 'Sent') + '">' + (m.read ? TICK + TICK : TICK) + '</span>' : '') + '</small></div>';
    }) + '</div>';
  }
  function convList(list, currentId) {
    return '<aside class="pane-list"><div class="pane-list__head"><h1>Messages</h1><button class="btn btn--small" type="button" data-act="dm-new">New</button></div>' +
      (list.length ? '<ul class="cl">' + list.map(function (c) {
        return '<li><a href="#/messages/' + esc(c.id) + '" aria-current="' + (c.id === currentId) + '" style="padding-top:12px;padding-bottom:12px">' + CQ.avatar(c.other, '', true) +
          '<span class="row__body"><span class="row__name" style="display:block">' + esc(c.other.name) + '</span><span class="row__sub" style="display:block">' + (c.last ? (c.last.mine ? 'You: ' : '') + esc(c.last.body) : 'No messages yet') + '</span></span>' +
          (c.unread ? '<span class="unread" aria-label="' + CQ.plural(c.unread, 'unread message', 'unread messages') + '">' + c.unread + '</span>' : (c.last ? '<span class="when">' + CQ.listTime(c.last.created_at) + '</span>' : '')) + '</a></li>';
      }).join('') + '</ul>' : '<div style="padding:4px 16px" class="muted">No conversations yet. Start one with New, or use Message on anyone’s profile.</div>') + '</aside>';
  }
  CQ.views.messages = {
    nav: 'messages', flush: true, fixed: true, account: true,
    render: function (p) {
      var first = p.id ? CQ.store.markRead(p.id) : Promise.resolve();
      return first.then(function () { return Promise.all([CQ.store.conversations(), p.id ? CQ.store.conversation(p.id) : null]); }).then(function (r) {
        var list = r[0], cv = r[1], chat;
        if (cv) {
          var o = cv.other;
          chat = '<section class="pane-chat"><header class="chat-head"><a class="iconbtn back" href="#/messages" aria-label="All messages">' + CQ.icon('back') + '</a>' + CQ.avatar(o) +
            '<div class="grow"><h2><a href="#/u/' + esc(o.id) + '" style="color:inherit">' + esc(o.name) + '</a></h2><p>' + esc([o.title, o.institution_name].filter(Boolean).join(', ')) + '</p></div></header>' +
            '<div class="stream" id="stream" tabindex="0" aria-label="Messages with ' + esc(o.name) + '">' + bubblesHTML(cv.messages, o) + '</div>' +
            '<form class="sendbar" data-form="dm-send"><input type="hidden" name="conversation" value="' + esc(cv.id) + '"><label class="sr" for="dm-body">Message ' + esc(o.name) + '</label><input class="input" id="dm-body" name="body" placeholder="Write a message" autocomplete="off"><button class="btn" type="submit" aria-label="Send">' + CQ.icon('send') + '</button></form></section>';
        } else {
          chat = '<section class="pane-chat"><div class="stream" style="display:flex;align-items:center;justify-content:center"><div class="empty" style="max-width:420px"><b>' + (p.id ? 'That conversation is not available' : 'Choose a conversation') + '</b><p>Messages are private between you and one other researcher.</p><button class="btn" type="button" data-act="dm-new">Start a new message</button></div></div></section>';
        }
        return '<div class="panes panes--dm' + (p.id ? ' is-open' : '') + '">' + convList(list, p.id) + chat + '</div>';
      });
    },
    mount: function (root, p, opts) { toBottom(); CQ.updateUnread(); if (p.id) focusComposer('dm-body', opts); }
  };
  CQ.forms['dm-send'] = function (form) {
    var f = form.elements, id = f.conversation.value, body = f.body.value;
    if (!body.trim()) return;
    f.body.value = '';
    CQ.store.sendDM(id, body).then(function () { return Promise.all([CQ.store.conversation(id), CQ.store.conversations()]); }).then(function (r) {
      var s = document.getElementById('stream'); if (s) { s.innerHTML = bubblesHTML(r[0].messages, r[0].other); toBottom(); }
      var pane = document.querySelector('.panes--dm .pane-list'); if (pane) pane.outerHTML = convList(r[1], id);
      f.body.focus();
    });
  };
  CQ.actions['dm-open'] = function (el) {
    CQ.store.openConversation(el.dataset.id).then(function (id) { CQ.closeModal(); CQ.go('#/messages/' + id); }).catch(function (e) { CQ.toast(e.message); });
  };
  function dmPeople(q) {
    return CQ.store.people({ q: q }).then(function (list) {
      list = list.filter(function (p) { return !p.isMe; }).slice(0, 8);
      if (!list.length) return '<p class="muted">Nobody matches that name.</p>';
      return '<ul class="list list--tight">' + list.map(function (p) { return CQ.personRow(p, '<button class="btn btn--small" type="button" data-act="dm-open" data-id="' + esc(p.id) + '">Message</button>'); }).join('') + '</ul>';
    });
  }
  CQ.actions['dm-new'] = function () {
    dmPeople('').then(function (html) {
      CQ.modal('New message', '<label class="field"><span>Who to</span><input class="input" type="search" data-input="dm-q" placeholder="Search by name or institution" autocomplete="off"></label><div data-dm-people>' + html + '</div>');
    });
  };
  CQ.inputs['dm-q'] = CQ.debounce(function (el) { dmPeople(el.value).then(function (html) { var b = document.querySelector('[data-dm-people]'); if (b) b.innerHTML = html; }); }, 160);

  /* Nearby: described, not yet built ---------------------------------------------------- */
  function mapSVG() {
    var dots = [[70, 60, 0], [130, 150, 1], [205, 95, 0], [250, 200, 1], [320, 70, 0], [345, 165, 1], [95, 230, 0], [180, 255, 1], [290, 265, 0], [40, 150, 1]];
    return '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A sketch of researchers placed around your location">' +
      '<g fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.5"><circle cx="200" cy="165" r="48"/><circle cx="200" cy="165" r="100"/><circle cx="200" cy="165" r="158"/><circle cx="200" cy="165" r="222"/></g>' +
      '<g fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1"><path d="M0 120h400M0 210h400M110 0v300M290 0v300"/></g>' +
      dots.map(function (d) { return '<rect x="' + (d[0] - 9) + '" y="' + (d[1] - 9) + '" width="18" height="18" rx="5" fill="' + (d[2] ? '#D1F0D0' : '#fff') + '"/>'; }).join('') +
      '<rect x="184" y="150" width="32" height="30" rx="7" fill="#2B2B2B"/><text x="200" y="170" text-anchor="middle" font-family="DM Sans, sans-serif" font-weight="500" font-size="10.5" fill="#fff">YOU</text></svg>';
  }
  CQ.views.nearby = {
    nav: 'nearby',
    render: function () {
      return CQ.store.nearbyNotify().then(function (on) {
        return CQ.pageHead('Nearby', 'See which researchers are around you', '<span class="tag tag--soon">coming soon</span>') +
          '<div class="nearby"><div class="nearby__text"><p class="band__lead" style="max-width:30ch">Nearby will show researchers and communities close to where you are, when you choose to share your location.</p>' +
            '<div class="nearby__list">' +
              '<div><h2 class="h-green" style="margin-bottom:4px">At a conference</h2><p class="muted">See who else from your communities is in the building, and who is giving a talk today.</p></div>' +
              '<div><h2 class="h-green" style="margin-bottom:4px">In a new city</h2><p class="muted">Find people in your field at the local universities before you arrive for a visit or a move.</p></div>' +
              '<div><h2 class="h-green" style="margin-bottom:4px">On campus</h2><p class="muted">Discover the group two floors down that works on the same problem.</p></div>' +
              '<div><h2 class="h-green" style="margin-bottom:4px">Your location stays yours</h2><p class="muted">Sharing will be off until you turn it on, limited to the nearest city unless you choose otherwise, and can be switched off at any time.</p></div>' +
            '</div><div class="formactions"><button class="btn' + (on ? ' btn--line' : '') + '" type="button" data-act="nearby-notify" aria-pressed="' + on + '">' + (on ? 'We will tell you when it is ready' : 'Tell me when it is ready') + '</button></div></div>' +
          '<div class="map">' + mapSVG() + '</div></div>';
      });
    }
  };
  CQ.actions['nearby-notify'] = function (el) {
    var on = el.getAttribute('aria-pressed') !== 'true';
    CQ.store.nearbyNotify(on).then(function () { CQ.refresh(); CQ.toast(on ? 'You will hear when Nearby is ready' : 'You will not be notified'); });
  };
})();
