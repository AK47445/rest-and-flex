/* Rest & Flex: everything on the screen. */
(function () {
  'use strict';
  var RF = window.RF, S = window.RF_STORE, N = window.RF_NAMES, M = RF.METRICS, $ = function (id) { return document.getElementById(id); };
  var ICONS = ['🦁', '🐺', '🦅', '🦈', '🐻', '🐯', '🐂', '🦖', '🐐', '🐝', '🦊', '🐸', '🔥', '⚡', '🌙', '☀️', '🚀', '🤖'];
  var LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M27 9a23 23 0 1 0 27 31A19 19 0 0 1 27 9z" fill="#8FB0FF"/><path d="M45 7 30 32h10l-5 21 19-27H43z" fill="#FF8A3D" stroke="#0C1024" stroke-width="2.500" stroke-linejoin="round"/></svg>';
  var view = { m: 'pts', w: 'week' }, picked = null, busy = false, invite = (new URLSearchParams(location.search).get('crew') || '').toUpperCase();
  if (!/^[A-Z2-9]{8}$/.test(invite)) invite = '';
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function today() { return window.RF_TODAY || RF.key(new Date()); }
  function toast(t) { var d = document.createElement('div'); d.className = 'toast'; d.textContent = t; $('toasts').appendChild(d); setTimeout(function () { d.remove(); }, 3600); }
  function face(p, king) { return '<span class="face' + (king ? ' k' : '') + '" aria-hidden="true">' + esc(p.icon) + '</span>'; }
  function name(p) { return S.user && p.id === S.user.id ? 'You' : esc(p.name); }
  function recColor(v) { return v >= 67 ? 'var(--rec)' : v >= 34 ? 'var(--mid)' : 'var(--low)'; }
  function weekdays(k) { return RF.week(RF.monday(k)).filter(function (d) { return d <= k; }); }

  /* ---------- the main screen ---------- */
  function ring(m, label, text, part, color) {
    var c = 2 * Math.PI * 43, has = part !== null;
    return '<button class="ring" data-v="' + m + '"' + (has ? '' : ' disabled') + '><span class="dial"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43"/>' + (has && part > 0 ? '<circle class="on" cx="50" cy="50" r="43" style="stroke:' + color + ';--c:' + c + '" stroke-dasharray="' + Math.min(1, part) * c + ' ' + c + '"/>' : '') + '</svg><b>' + text + '</b></span><span>' + label + '</span></button>';
  }
  function hero(me) {
    var d = me.mine[today()] || {}, any = Object.keys(d).length, p = RF.has(d, 's') ? Math.min(100, Math.round(d.s / 4.8)) : null;
    return '<section class="rings">' + ring('s', 'Sleep', p === null ? '–' : p + '<i>%</i>', p === null ? null : p / 100, 'var(--sleep)') + ring('r', 'Recovery', RF.has(d, 'r') ? d.r + '<i>%</i>' : '–', RF.has(d, 'r') ? d.r / 100 : null, recColor(d.r)) + ring('t', 'Strain', RF.has(d, 't') ? d.t.toFixed(1) : '–', RF.has(d, 't') ? d.t / 21 : null, 'var(--strain)') + '</section>' + (any ? '' : S.native ? waiting() : '<button class="btn wide" data-a="add">Add today</button>');
  }
  function waiting() {
    var l = S.live; return l.connected ? '<div class="line flat"><i aria-hidden="true">🌙</i><span><b>Wear it tonight</b><small>Your first sleep and recovery show up after a night with the strap on. Recovery needs a few nights to learn what\'s normal for you.</small></span></div>' : '<button class="btn wide" data-go="devices">Connect your strap</button>';
  }
  function nth(n) { return n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'); }
  // Two quick reads: is last night normal for you, and where you stand
  function status(st) {
    var c = RF.check(st.me.mine, today()), out = '<div class="two"><button class="tile" data-a="night"><h3>Body check</h3>', row = st.crew && RF.board(st.people, weekdays(today()), 'pts').filter(function (r) { return r.p.id === S.user.id; })[0];
    function t(cls, mark, head, sub) { return '<span class="read ' + cls + '"><i>' + mark + '</i><span><b>' + head + '</b><small>' + sub + '</small></span></span></button>'; }
    out += !c.all ? t('off', '–', 'Not yet', 'Needs a week of nights') : c.ok === c.all ? t('g', '✓', 'Looks usual', c.ok + ' of ' + c.all + ' readings') : t('y', '!', c.off.length === 1 ? c.off[0] : 'Not your usual', c.ok + ' of ' + c.all + ' usual');
    if (S.native) {
      var v = S.live.stress, has = typeof v === 'number';
      return out + '<button class="tile" data-go="stress"><h3>Stress</h3>' + (has ? t(v >= 2 ? 'y' : v >= 1 ? 'b' : 'g', v.toFixed(1), v >= 2 ? 'High' : v >= 1 ? 'Medium' : 'Low', 'at ' + esc(S.live.stressAt || '')) : t('off', '–', 'Not yet', 'Needs some time on your wrist')) + '</div>';
    }
    out += '<button class="tile" data-a="' + (st.crew ? 'tocrew' : 'join') + '"><h3>Crew</h3>';
    out += !st.crew ? t('off', '+', 'No crew yet', 'Join with a code') : row.v === null ? t('off', '–', 'No points yet', st.crew.name) : t(row.place === 1 ? 'g' : 'b', row.place === 1 ? '👑' : row.place, row.place === 1 ? 'In the lead' : nth(row.place) + ' place', M.pts.show(row.v) + ' points this week');
    return out + '</div>';
  }
  function myDay(st) {
    if (S.native) return nativeDay(st);
    var d = st.me.mine[today()] || {}, m = RF.mood(d), c = RF.challengeOf(RF.monday(today()));
    function r(a, e, h, sub) { return '<button class="line" data-a="' + a + '"><i aria-hidden="true">' + e + '</i><span><b>' + h + '</b><small>' + sub + '</small></span><em aria-hidden="true">›</em></button>'; }
    return '<section><h2 class="big">My day</h2>' + (m ? '<div class="line flat ' + m.c + '"><i aria-hidden="true">🌅</i><span><b>' + m.t + '</b><small>' + m.s + '</small></span></div>' : '') +
      (Object.keys(d).length ? r('add', '✏️', RF.has(d, 'p') ? M.p.show(d.p) + ' steps' : 'Today\'s numbers', RF.points(d) + ' of 10 points · tap to edit') : '') + r('night', '🌙', 'Last night', RF.has(d, 's') ? RF.hm(d.s) + ' asleep' : 'Stages, HRV, breathing and more') + (st.crew ? r('tochal', c.e, c.name, c.what) : '') + r('connect', '⌚', 'Your strap', 'Connect it or import a file') + '</section>';
  }

  function nativeDay(st) {
    var d = st.me.mine[today()] || {}, m = RF.mood(d), l = S.live;
    function r(go, e, h, sub) { return '<button class="line" ' + (go === 'night' ? 'data-a="night"' : 'data-go="' + go + '"') + '><i aria-hidden="true">' + e + '</i><span><b>' + h + '</b><small>' + sub + '</small></span><em aria-hidden="true">›</em></button>'; }
    return '<section><h2 class="big">My day</h2>' + (m ? '<div class="line flat ' + m.c + '"><i aria-hidden="true">🌅</i><span><b>' + m.t + '</b><small>' + m.s + '</small></span></div>' : '') +
      r('live', '❤️', l.bpm ? '<span id="bpm">' + l.bpm + ' bpm</span>' : 'Live heart rate', l.bpm ? 'Right now' : 'Shows when your strap is connected') +
      (RF.has(d, 'p') ? r('dashboard', '👟', M.p.show(d.p) + ' steps', RF.points(d) + ' of 10 points today') : '') +
      r('night', '🌙', 'Last night', RF.has(d, 's') ? RF.hm(d.s) + ' asleep' : 'Stages, HRV, breathing and more') + r('workouts', '🏋️', 'Workouts', 'Start one or look back') +
      r('devices', '⌚', 'Your strap', l.connected ? 'Connected' + (l.battery ? ' · ' + l.battery + '% battery' : '') + (l.syncing ? ' · syncing' : '') : 'Not connected') + r('dashboard', '📊', 'All my numbers', 'The full dashboard') + '</section>';
  }

  // Everything the strap measured overnight. Only ever drawn from your own private copy.
  var F = /^en-US|-LR$|-MM$/.test(navigator.language || '');
  function temp(v) { var small = Math.abs(v) <= 10; return small ? (v < 0 ? '−' : '+') + (Math.abs(v) * (F ? 1.8 : 1)).toFixed(1) + '°' : (F ? v * 1.8 + 32 : v).toFixed(1) + '°'; }
  var VITALS = [['h', 'HRV', function (v) { return Math.round(v) + ' ms'; }], ['b', 'Resting heart rate', function (v) { return Math.round(v) + ' bpm'; }], ['q', 'Breathing', function (v) { return v.toFixed(1) + '/min'; }], ['k', 'Skin temperature', temp], ['o', 'Blood oxygen', function (v) { return Math.round(v) + '%'; }], ['e', 'Sleep efficiency', function (v) { return Math.round(v) + '%'; }], ['c', 'Calories', function (v) { return Math.round(v).toLocaleString('en-US'); }], ['x', 'Workouts', function (v) { return String(Math.round(v)); }]];
  function night(me) {
    var k = today(), d = me.mine[k] || {}, st = [['d', 'Deep', '#5B7CFA'], ['m', 'REM', '#C79BFF'], ['l', 'Light', '#9DBBFF']].filter(function (x) { return RF.has(d, x[0]); }), total = st.reduce(function (a, x) { return a + d[x[0]]; }, 0), v = VITALS.filter(function (x) { return RF.has(d, x[0]); });
    if (!v.length && !total) return '<p>Sleep stages, HRV, breathing and skin temperature show up here once your strap is connected.</p><div class="row"><button class="ghost" ' + (S.native ? 'data-go="devices"' : 'data-a="connect"') + '>Connect your strap</button></div>';
    return '<p class="mute small" style="margin-bottom:12px">🔒 Only you can see this</p>' +
      (total ? '<div class="stage" role="img" aria-label="' + st.map(function (x) { return x[1] + ' ' + RF.hm(d[x[0]]); }).join(', ') + '">' + st.map(function (x) { return '<i style="flex:' + d[x[0]] + ';background:' + x[2] + '"></i>'; }).join('') + '</div><div class="key">' + st.map(function (x) { return '<span><i style="background:' + x[2] + '"></i>' + x[1] + ' <b>' + RF.hm(d[x[0]]) + '</b></span>'; }).join('') + '</div>' : '') +
      '<div class="vit">' + v.map(function (x) { var u = x[0] === 'x' || x[0] === 'c' ? null : RF.usual(me.mine, k, x[0]); return '<button data-v="' + x[0] + '"><small>' + x[1] + '</small><b>' + x[2](d[x[0]]) + '</b><small>' + (u === null || (x[0] === 'k' && Math.abs(d.k) <= 10) ? (x[0] === 'k' ? 'vs your normal' : 'today') : 'usually ' + x[2](u)) + '</small></button>'; }).join('') + '</div>';
  }
  function trendBox(m) {
    var x = VITALS.concat([['r', 'Recovery', M.r.show], ['s', 'Sleep', M.s.show], ['t', 'Strain', M.t.show]]).filter(function (y) { return y[0] === m; })[0], me = S.state().me, k = today(), days = []; for (var i = 13; i >= 0; i--) days.push(RF.add(k, -i));
    var vals = days.map(function (d) { return RF.has(me.mine[d], m) ? me.mine[d][m] : null; }), real = vals.filter(function (v) { return v !== null; }), lo = Math.min.apply(null, real), hi = Math.max.apply(null, real), base = 'cxrt'.indexOf(m) >= 0 ? 0 : lo - (hi - lo || 1) * 0.35, span = hi - base || 1;
    box(x[1], '<div class="tr">' + vals.map(function (v, i) { return '<div><i style="--v:' + (v === null ? 0 : (v - base) / span) + '" class="' + (i === 13 ? 'now' : '') + '" title="' + (v === null ? 'No reading' : x[2](v)) + '"></i></div>'; }).join('') + '</div><div class="ends"><span>2 weeks ago</span><span>Today</span></div><p style="margin-top:12px">Low <b>' + x[2](lo) + '</b> · High <b>' + x[2](hi) + '</b></p><p class="mute small">It\'s for spotting your own patterns, not for diagnosing anything.</p>');
  }
  function standings(st) {
    var k = today(), days = view.w === 'today' ? [k] : weekdays(k), rows = RF.board(st.people, days, view.m), max = rows.length && rows[0].v || 1, king = RF.king(st.people, weekdays(k)), m = M[view.m], talk = RF.talk(st.people, k, S.user.id);
    return '<section class="card" id="crew"><div class="head"><h2>' + esc(st.crew.name) + '</h2><div class="when">' + [['today', 'Today'], ['week', 'Week']].map(function (x) { return '<button data-w="' + x[0] + '" aria-pressed="' + (view.w === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="seg" role="group" aria-label="Compare">' + Object.keys(M).map(function (x) { return '<button data-m="' + x + '" aria-pressed="' + (view.m === x) + '">' + M[x].name + '</button>'; }).join('') + '</div>' +
      '<ol class="st">' + rows.map(function (r) {
        return '<li><button data-p="' + esc(r.p.id) + '" class="' + (r.p.id === S.user.id ? 'me' : '') + '"><span class="n">' + (r.place || '') + '</span>' + face(r.p, king && king.id === r.p.id) + '<span class="nm"><b>' + name(r.p) + '</b><i style="--v:' + (r.v ? r.v / max : 0) + ';--c:' + (view.m === 'r' && r.v !== null ? recColor(r.v) : m.color) + '"></i></span>' + (r.v === null ? '<span class="none">Nothing yet</span>' : '<span class="val">' + m.show(r.v) + '</span>') + '</button></li>';
      }).join('') + '</ol>' + (view.w === 'week' && view.m !== 'pts' && view.m !== 'p' ? '<p class="mute small" style="margin-top:10px">Average per day this week.</p>' : '') +
      (talk.length ? '<ul class="talk">' + talk.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
      '<div class="row"><button class="' + (st.people.length < 2 ? 'btn wide' : 'ghost') + '" data-a="invite">Invite friends</button></div></section>';
  }
  function challenge(st) {
    var k = today(), start = RF.monday(k), c = RF.challengeOf(start), rows = RF.standings(st.people, start), left = 7 - RF.week(start).indexOf(k), past = [];
    for (var i = 1; i <= 6; i++) { var s = RF.add(start, -7 * i), w = RF.winner(st.people, s); if (w) past.push({ c: RF.challengeOf(s), w: w, s: s }); }
    return '<section class="card ch" id="chal"><div class="ch-t"><i aria-hidden="true">' + c.e + '</i><div><h2>' + c.name + '</h2><p>' + c.what + '</p></div></div><p class="left">⏳ ' + (left === 1 ? 'Ends tonight' : left + ' days left') + ' · next week: ' + RF.challengeOf(RF.add(start, 7)).name + '</p>' +
      '<ol class="cl">' + rows.slice(0, 5).map(function (r, i) { return '<li><span class="n">' + (r.v === null ? '' : i + 1) + '</span>' + face(r.p) + '<b>' + name(r.p) + '</b><span>' + (r.v === null ? '–' : c.say(r.v)) + '</span></li>'; }).join('') + '</ol>' +
      (past.length ? '<details class="past"><summary>Past winners</summary><ol class="cl">' + past.map(function (x) { return '<li>' + face(x.w.p) + '<b>' + name(x.w.p) + '</b><span>' + x.c.e + ' ' + x.c.say(x.w.v) + '</span></li>'; }).join('') + '</ol></details>' : '') + '</section>';
  }
  function badges(st) {
    var wins = 0, kings = 0, start = RF.monday(today()), id = S.user.id;
    if (st.people.length > 1) for (var i = 1; i <= 7; i++) { var s = RF.add(start, -7 * i), w = RF.winner(st.people, s), q = RF.king(st.people, RF.week(s)); if (w && w.p.id === id) wins++; if (q && q.id === id) kings++; }
    var l = RF.badges({ days: st.me.mine }, { wins: wins, kings: kings }), show = l.filter(function (b) { return b.id === picked; })[0] || l.filter(function (b) { return !b.got; })[0];
    return '<section class="card"><div class="head" style="margin:0"><h2>Badges</h2><span class="mute">' + l.filter(function (b) { return b.got; }).length + ' of ' + l.length + '</span></div><div class="bd">' + l.map(function (b) { return '<button data-b="' + b.id + '" class="' + (b.got ? 'got' : '') + '" aria-label="' + esc(b.name) + (b.got ? ', earned' : ', not earned yet') + '"><i aria-hidden="true">' + b.e + '</i>' + esc(b.name) + '</button>'; }).join('') + '</div>' +
      (show ? '<p class="how"><b>' + (show.got ? 'Earned' : picked ? 'To earn it' : 'Next up') + ':</b> ' + esc(show.how) + '.</p>' : '') + '</section>';
  }
  function render() {
    var st = S.state(), me = st.me, out = '<header class="top"><div class="logo">' + LOGO + 'Rest &amp; Flex</div>' + (S.native ? '<button class="mebtn" data-go="settings"><span class="face" aria-hidden="true">⚙️</span><span>Settings</span></button>' : me ? '<button class="mebtn" data-a="me">' + face(me) + '<span>' + esc(me.name) + '</span></button>' : '') + '</header>';
    if (S.demo) out += '<p class="demo"><b>Demo.</b> These friends and numbers are made up, and nothing you enter is saved.</p>';
    if (!S.user) out += '<section class="card top3"><h1 class="d" style="font:italic 900 clamp(40px,12vw,58px)/.92 Archivo">Sleep well.<br>Talk trash.</h1><p style="margin:12px 0 16px">Recovery, sleep and strain with your friends. One leaderboard, a new challenge every week, and one king.</p><button class="btn wide" data-a="signin">Sign in with Google</button><p class="mute small" style="margin-top:12px">Only your crew sees your numbers, and you pick which ones.</p></section>';
    else if (!me) out += '<section class="card top3">' + profileForm({ name: S.user.name || '', icon: ICONS[0] }) + '</section>';
    else if (S.native) out += hero(me) + status(st) + myDay(st) + '<section class="card"><h2>Crew</h2><p style="margin-top:8px">Friends, the leaderboard and weekly challenges come in the next version. For now, everything stays on this phone.</p></section>' + badges(st);
    else if (!st.crew) out += hero(me) + status(st) + myDay(st) + '<section class="card"><h2>Get your crew</h2><p style="margin-top:8px">It\'s better with friends. Start a crew and send them the link, or join theirs with a code.</p><div class="row"><button class="btn" data-a="create">Start a crew</button><button class="ghost" data-a="join">Join with a code</button></div></section>' + badges(st);
    else out += hero(me) + status(st) + myDay(st) + standings(st) + challenge(st) + badges(st);
    out += '<footer class="foot">Not affiliated with WHOOP. Not medical advice: talk to a doctor about anything that worries you. ' + (S.native ? 'Built on' : 'Works with') + ' <a href="https://github.com/ryanbr/noop" target="_blank" rel="noopener">NOOP</a>, a separate project.</footer>';
    var y = scrollY, seg = document.querySelector('.seg'), sx = seg ? seg.scrollLeft : 0, open = !!document.querySelector('.past[open]');
    var rings = document.querySelector('.rings'), before = rings && rings.innerHTML; $('app').innerHTML = out; scrollTo(0, y);
    rings = document.querySelector('.rings'); if (rings && before === rings.innerHTML) rings.classList.add('still'); seg = document.querySelector('.seg'); if (seg) seg.scrollLeft = sx; if (open && document.querySelector('.past')) document.querySelector('.past').open = true;
  }

  /* ---------- boxes ---------- */
  var back = null;
  function box(title, html) { if ($('modal').hidden) back = document.activeElement; $('modal').firstElementChild.innerHTML = '<button class="xx" data-a="close" aria-label="Close">×</button><h2 id="mT">' + title + '</h2>' + html; $('modal').hidden = false; document.body.style.overflow = 'hidden'; $('modal').firstElementChild.scrollTop = 0; }
  function close() { $('modal').hidden = true; document.body.style.overflow = ''; if (back && back.isConnected) back.focus(); }
  function err(t) { var e = document.querySelector('.err'); if (e) e.textContent = t; else toast(t); }
  function profileForm(p) {
    return (S.state().me ? '' : '<h2>Set up your player</h2>') + '<label class="fl"><span>Name</span><input id="pName" maxlength="16" autocomplete="nickname" value="' + esc(p.name) + '"></label><p class="d" style="font-weight:800;margin-top:14px">Icon</p><div class="icons">' + ICONS.map(function (i) { return '<button type="button" data-icon="' + i + '" aria-pressed="' + (i === p.icon) + '" aria-label="' + i + '">' + i + '</button>'; }).join('') + '</div><p class="err" role="alert"></p><button class="btn wide" data-a="saveme">Save</button>';
  }
  function addBox(k) {
    var me = S.state().me, d = me.mine[k] || {}, t = today(), v = function (m) { return RF.has(d, m) ? d[m] : ''; };
    box(k === t ? 'Today' : 'Yesterday', '<div class="when" style="margin-bottom:4px"><button data-day="' + t + '" aria-pressed="' + (k === t) + '">Today</button><button data-day="' + RF.add(t, -1) + '" aria-pressed="' + (k !== t) + '">Yesterday</button></div><p class="mute">Copy them from NOOP or the WHOOP app. Leave out anything you don\'t have.</p>' +
      '<div class="f" data-k="' + k + '"><label><span>Recovery %</span><input id="fr" inputmode="numeric" value="' + v('r') + '"></label><div><span id="slL">Sleep</span><div class="hm" role="group" aria-labelledby="slL"><input id="fh" inputmode="numeric" aria-label="Hours" placeholder="h" value="' + (RF.has(d, 's') ? Math.floor(d.s / 60) : '') + '"><input id="fm" inputmode="numeric" aria-label="Minutes" placeholder="m" value="' + (RF.has(d, 's') ? d.s % 60 : '') + '"></div></div><label><span>Strain</span><input id="ft" inputmode="decimal" value="' + v('t') + '"><small>0 to 21. If NOOP shows 0 to 100, tap the switch.</small></label><label><span>Steps</span><input id="fp" inputmode="numeric" value="' + v('p') + '"></label></div>' +
      '<button class="op" style="margin-top:10px" role="switch" aria-checked="false" data-a="scale" id="scale"><span><b>My strain is 0 to 100</b><small>We\'ll convert it</small></span><i class="sw"></i></button><p class="err" role="alert"></p><button class="btn wide" data-a="saveday">Save</button>');
  }
  function saveDay() {
    function num(id) { var x = $(id).value.trim().replace(/,/g, id === 'ft' ? '.' : ''); return x === '' ? null : +x; }
    var h = num('fh'), m = num('fm'), t = num('ft'), raw = { r: num('fr'), s: h === null && m === null ? null : (h || 0) * 60 + (m || 0), t: t === null ? null : $('scale').getAttribute('aria-checked') === 'true' ? t * 0.21 : t, p: num('fp') }, names = { r: 'Recovery goes from 0 to 100.', s: 'That sleep doesn\'t look right. Try hours and minutes.', t: 'Strain goes from 0 to 21, or 0 to 100 with the switch on.', p: 'That step count doesn\'t look right.' };
    var good = RF.clean(raw), wrong = Object.keys(raw).filter(function (x) { return raw[x] !== null && good[x] === undefined; })[0];
    if (m !== null && m > 59) { err('Minutes go from 0 to 59.'); return; }
    if (wrong) { err(names[wrong]); return; } if (!Object.keys(good).length) { err('Fill in at least one.'); return; }
    var o = {}; o[document.querySelector('.f').getAttribute('data-k')] = good;
    work(S.saveDays(o).then(function (n) { close(); toast('Saved'); }));
  }
  function connectBox() {
    box('Connect NOOP', '<p>NOOP reads your WHOOP strap and scores your day on your phone. Pick how your scores get here.</p><div class="opts">' +
      '<button class="op" data-a="android"><i>🤖</i><span><b>Android: automatic</b><small>NOOP sends your daily scores by itself</small></span></button>' +
      '<button class="op" data-a="file"><i>🍎</i><span><b>iPhone or WHOOP app: a file</b><small>Export once a week and pick the file here</small></span></button>' +
      '<button class="op" data-a="add"><i>✍️</i><span><b>Type them in</b><small>Four numbers, about 15 seconds</small></span></button></div>');
  }
  function androidBox() {
    box('Automatic on Android', '<ol class="steps"><li>In NOOP, open <b>Settings</b>, then <b>Advanced</b>, then <b>Self-hosted push</b>.</li><li>Paste the address under <b>Endpoint URL</b> and the token under <b>Bearer token</b>, then tap <b>Save destination</b>.</li><li>Tap <b>Test connection</b>, then turn on <b>Enable automatic export</b>.</li></ol><p class="mute small">We only ask NOOP for daily totals: no second-by-second heart rate, notes or locations. Your crew sees only what you share.</p><div id="keyIn"><button class="btn wide" style="margin-top:14px" data-a="key">Make my token</button></div><p class="err" role="alert"></p>');
  }
  function copyRow(label, v) { return '<label class="fl"><span>' + label + '</span></label><div class="copy"><input readonly aria-label="' + label + '" value="' + esc(v) + '"><button class="ghost" data-copy="' + esc(v) + '">Copy</button></div>'; }
  function meBox() {
    var st = S.state(), me = st.me, rows = [['r', 'Recovery'], ['s', 'Sleep'], ['t', 'Strain'], ['p', 'Steps'], ['h', 'HRV'], ['b', 'Resting heart rate']];
    box('You', profileForm(me) + '<h2 style="margin-top:26px">What your crew sees</h2><p class="mute">Anything you turn off is deleted from their view, including past days. Sleep stages, breathing, skin temperature and the rest are never shared.</p><div class="opts">' + rows.map(function (r) { return '<button class="op" role="switch" data-share="' + r[0] + '" aria-checked="' + !!me.share[r[0]] + '"><span><b>' + r[1] + '</b></span><i class="sw"></i></button>'; }).join('') + '</div>' +
      '<h2 style="margin-top:26px">Your data</h2><div class="opts"><button class="op" data-a="dropkey"><span><b>Disconnect NOOP</b><small>Its token stops working right away</small></span></button><button class="op" data-a="erase"><span><b>Delete all my numbers</b><small>From here only. NOOP keeps its own copy</small></span></button>' + (st.crew ? '<button class="op" data-a="leave"><span><b>Leave ' + esc(st.crew.name) + '</b><small>They stop seeing your numbers</small></span></button>' : '') + (S.demo ? '' : '<button class="op" data-a="signout"><span><b>Sign out</b></span></button>') + '</div>');
  }
  function inviteBox() { var c = S.state().crew, url = location.origin + location.pathname + '?crew=' + c.id; box('Invite friends', '<p>Send the link, or have them type the code. Up to 12 people.</p><span class="code">' + c.id + '</span>' + copyRow('Link', url) + '<p class="mute small" style="margin-top:12px">Anyone with this can join and see the crew\'s numbers, so don\'t post it publicly.</p>' + (navigator.share ? '<div class="row"><button class="btn wide" data-a="share">Share the link</button></div>' : '')); }
  function personBox(id) {
    var st = S.state(), p = st.people.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    if (id === S.user.id) { addBox(today()); return; }
    var k = today(), days = [], a = 0, b = 0; for (var i = 6; i >= 0; i--) days.push(RF.add(k, -i));
    Object.keys(st.me.days).forEach(function (d) { var x = RF.value(st.me.days[d], 'pts'), y = RF.value(p.days[d], 'pts'); if (x !== null && y !== null && x !== y) { if (x > y) a++; else b++; } });
    var charts = ['r', 's', 't', 'p'].map(function (m) {
      var mine = RF.board([st.me], days, m)[0].v, theirs = RF.board([p], days, m)[0].v; if (mine === null && theirs === null) return '';
      if (m === 'p') { mine = mine === null ? null : mine / 7; theirs = theirs === null ? null : theirs / 7; }
      var top = Math.max.apply(null, days.map(function (d) { return Math.max(RF.value(st.me.days[d], m) || 0, RF.value(p.days[d], m) || 0); }).concat(1));
      return '<div class="cmp"><h3><span>' + M[m].name + '</span><span>' + (mine === null ? '–' : M[m].show(mine)) + ' <span class="mute">vs</span> ' + (theirs === null ? '–' : M[m].show(theirs)) + '</span></h3><div class="bars" aria-hidden="true">' + days.map(function (d) { return '<div><i style="--v:' + (RF.value(st.me.days[d], m) || 0) / top + ';--c:' + (m === 'r' ? 'var(--rec)' : M[m].color) + '"></i><i style="--v:' + (RF.value(p.days[d], m) || 0) / top + '"></i></div>'; }).join('') + '</div></div>';
    }).join('');
    box('You vs ' + esc(p.name), '<div class="vs"><div>' + face(st.me) + 'You</div><b>' + a + '<i>–</i>' + b + '</b><div>' + face(p) + esc(p.name) + '</div></div><p class="mute" style="text-align:center">Days won on points, last 8 weeks</p>' + charts + '<div class="dl" aria-hidden="true">' + days.map(function (d) { return '<span>' + new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'UTC' }) + '</span>'; }).join('') + '</div><p class="mute small" style="margin-top:8px">Your bars are in color, theirs are gray. Averages for the last 7 days.</p>' +
      (st.crew.owner === S.user.id ? '<div class="row"><button class="link" data-out="' + esc(id) + '">Remove from crew</button></div>' : ''));
  }

  /* ---------- a file ---------- */
  function unzip(buf) { // finds physiological_cycles.csv in a zip
    var v = new DataView(buf), n = buf.byteLength, e = n - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return Promise.reject(new Error('not a zip'));
    var at = v.getUint32(e + 16, true), count = v.getUint16(e + 10, true), dec = new TextDecoder();
    for (var i = 0; i < count && v.getUint32(at, true) === 0x02014b50; i++) {
      var how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nl = v.getUint16(at + 28, true), xl = v.getUint16(at + 30, true), cl = v.getUint16(at + 32, true), off = v.getUint32(at + 42, true), nm = dec.decode(new Uint8Array(buf, at + 46, nl));
      if (/(^|\/)physiological_cycles\.csv$/i.test(nm)) {
        var s = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), part = new Blob([new Uint8Array(buf, s, size)]);
        if (how === 0) return part.text();
        if (how !== 8 || !window.DecompressionStream) return Promise.reject(new Error('old browser'));
        return new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      }
      at += 46 + nl + xl + cl;
    }
    return Promise.reject(new Error('no cycles'));
  }
  function pickFile() {
    var i = document.createElement('input'); i.type = 'file'; i.accept = '.zip,.csv,application/zip,text/csv';
    i.onchange = function () {
      var f = i.files[0]; if (!f) return; if (f.size > 60e6) { toast('That file is too big'); return; }
      work((/\.csv$/i.test(f.name) ? f.text() : f.arrayBuffer().then(unzip)).then(function (t) {
        var all = RF.fromCycles(t), from = RF.add(today(), -56), days = {}; Object.keys(all).forEach(function (k) { if (k >= from && k <= RF.add(today(), 1)) days[k] = all[k]; });
        if (!Object.keys(days).length) throw new Error('nothing recent');
        return S.saveDays(days);
      }).then(function (n) { close(); toast('Added ' + n + (n === 1 ? ' day' : ' days')); }), { 'nothing recent': 'That file has nothing from the last 8 weeks.', 'old browser': 'This browser can\'t open zip files. Unzip it and pick physiological_cycles.csv.' }, 'That isn\'t a NOOP or WHOOP export. Pick the zip, or physiological_cycles.csv from inside it.');
    };
    i.click();
  }

  /* ---------- taps ---------- */
  function work(p, known, other) { if (busy) return; busy = true; return p.catch(function (e) { console.warn(e); err((known && known[e.message]) || (e.code === undefined && /[.]$/.test(e.message) && e.message) || other || 'That didn\'t work. Check your connection and try again.'); }).then(function () { busy = false; }); }
  function sure(b, t) { if (b.dataset.sure) return true; b.dataset.sure = 1; var l = b.querySelector('b') || b; l.textContent = t; setTimeout(function () { delete b.dataset.sure; }, 4000); return false; }
  var A = {
    close: close, night: function () { box('Last night', night(S.state().me)); }, tocrew: function () { $('crew').scrollIntoView({ behavior: 'smooth' }); }, tochal: function () { $('chal').scrollIntoView({ behavior: 'smooth' }); }, add: function () { addBox(today()); }, connect: connectBox, android: androidBox, file: pickFile, me: meBox, invite: inviteBox, saveday: saveDay,
    scale: function (b) { b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); },
    signin: function () { work(S.signIn().catch(function (e) { if (!/popup-closed|cancelled/.test(e.code || '')) throw e; })); },
    saveme: function () {
      var n = $('pName').value.trim(), i = document.querySelector('[data-icon][aria-pressed="true"]');
      if (n.length < 2) { err('Pick a name with at least 2 letters.'); return; } if (N.bad(n)) { err('That name isn\'t allowed. Try another.'); return; }
      var first = !S.state().me; work(S.saveMe({ name: n.slice(0, 16), icon: i ? i.dataset.icon : ICONS[0] }).then(function () { close(); if (first && invite) joinBox(invite); else if (!first) toast('Saved'); }));
    },
    create: function () { box('Start a crew', '<label class="fl"><span>Crew name</span><input id="cName" maxlength="24" placeholder="The Night Shift"></label><p class="err" role="alert"></p><button class="btn wide" data-a="docreate">Start it</button>'); $('cName').focus(); },
    docreate: function () { var n = $('cName').value.trim(); if (n.length < 2) { err('Give it a name.'); return; } if (N.bad(n)) { err('That name isn\'t allowed. Try another.'); return; } work(S.create(n).then(inviteBox)); },
    join: function () { joinBox(''); }, dojoin: function () { var c = $('jCode').value.trim().toUpperCase(); if (!/^[A-Z2-9]{8}$/.test(c)) { err('Codes are 8 letters and numbers.'); return; } work(S.join(c).then(function () { invite = ''; close(); toast('You\'re in'); })); },
    share: function () { var c = S.state().crew; navigator.share({ title: c.name, text: 'Join my crew on Rest & Flex', url: location.origin + location.pathname + '?crew=' + c.id }).catch(function () {}); },
    key: function () { work(S.newKey().then(function (k) { $('keyIn').innerHTML = copyRow('Address', location.origin + location.pathname.replace(/[^/]*$/, '') + 'api/noop') + copyRow('Token', k) + '<p class="mute small" style="margin-top:10px">Treat the token like a password. It\'s only shown once, and making a new one turns this one off.</p>'; })); },
    leave: function (b) { if (sure(b, 'Tap again to leave')) work(S.leave().then(close)); }, erase: function (b) { if (sure(b, 'Tap again to delete everything')) work(S.erase().then(function () { close(); toast('Deleted'); })); },
    dropkey: function () { work(S.dropKey().then(function () { toast('NOOP is disconnected'); })); }, signout: function () { S.signOut().then(close); }
  };
  function joinBox(c) { box('Join a crew', '<label class="fl"><span>Code</span><input id="jCode" maxlength="8" autocapitalize="characters" autocomplete="off" value="' + c + '"></label><p class="mute small" style="margin-top:8px">They\'ll see the numbers you share: ' + ['r', 's', 't', 'p', 'h', 'b'].filter(function (m) { return S.state().me.share[m]; }).map(function (m) { return { r: 'recovery', s: 'sleep', t: 'strain', p: 'steps', h: 'HRV', b: 'resting heart rate' }[m]; }).join(', ') + '. You can change that any time.</p><p class="err" role="alert"></p><button class="btn wide" data-a="dojoin">Join</button>'); }
  document.addEventListener('click', function (e) {
    if (e.target === $('modal')) { close(); return; }
    var b = e.target.closest('button'); if (!b) return; var d = b.dataset;
    if (d.go) { close(); window.RFNative.open(d.go); } else if (d.a) A[d.a](b); else if (d.m) { view.m = d.m; render(); } else if (d.w) { view.w = d.w; render(); } else if (d.p) personBox(d.p); else if (d.v) trendBox(d.v); else if (d.b) { picked = d.b; render(); } else if (d.day) addBox(d.day);
    else if (d.icon) document.querySelectorAll('[data-icon]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    else if (d.share) { var s = Object.assign({}, S.state().me.share); s[d.share] = !s[d.share]; b.setAttribute('aria-checked', s[d.share]); work(S.saveMe({ share: s })); }
    else if (d.copy) (navigator.clipboard ? navigator.clipboard.writeText(d.copy) : Promise.reject()).then(function () { toast('Copied'); }, function () { b.previousElementSibling.select(); toast('Press and hold to copy'); });
    else if (d.out) { if (sure(b, 'Tap again to remove')) work(S.remove(d.out).then(close)); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('modal').hidden) close(); if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.target.readOnly) { var b = $('modal').hidden ? document.querySelector('#app [data-a="saveme"]') : $('modal').querySelector('.btn'); if (b) b.click(); } });

  /* ---------- start ---------- */
  var sp = document.createElement('button'); sp.className = 'splash'; sp.innerHTML = LOGO + '<b>Rest &amp; Flex</b><small>Tap to start</small>'; document.body.appendChild(sp);
  function go() { sp.remove(); } sp.addEventListener('click', go);
  if (S.native) go();
  S.ready.then(function () { S.on(render); if (S.native) { window.RFNative.ready(); return; } render(); setTimeout(go, 1600); if (invite && S.state().me && !S.state().crew) joinBox(invite); }).catch(function () { go(); $('app').innerHTML = '<section class="card"><h2>You\'re offline</h2><p style="margin:8px 0 14px">Rest &amp; Flex needs a connection to show your crew.</p><button class="btn" onclick="location.reload()">Try again</button></section>'; });
  var day = today(); setInterval(function () { if (today() !== day) { day = today(); render(); } }, 60000);
})();
