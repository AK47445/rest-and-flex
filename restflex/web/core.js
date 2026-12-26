/* Rest & Flex: the rules of the game, with no screen or network in here so tests can run it.
   A day is {r: recovery 0-100, s: sleep in minutes, t: strain 0-21, p: steps, h: HRV in ms, b: resting heart rate}. Any can be missing.
   The owner's own copy also has e: sleep efficiency %, d/m/l: deep, REM and light minutes, q: breaths a minute, k: skin temperature
   in C (a small number is the change from normal, a big one is the reading), o: blood oxygen %, c: calories, x: workouts. */
(typeof window !== 'undefined' ? window : globalThis).RF = (function () {
  'use strict';
  var DAY = 86400000;
  var METRICS = {
    pts: { name: 'Points', color: 'var(--accent)', show: function (v) { return String(Math.round(v * 10) / 10); } },
    r: { name: 'Recovery', color: 'var(--rec)', show: function (v) { return Math.round(v) + '%'; }, max: 100 },
    s: { name: 'Sleep', color: 'var(--sleep)', show: hm, max: 540 },
    t: { name: 'Strain', color: 'var(--strain)', show: function (v) { return (Math.round(v * 10) / 10).toFixed(1); }, max: 21 },
    p: { name: 'Steps', color: 'var(--steps)', show: function (v) { return Math.round(v).toLocaleString('en-US'); }, max: 15000 }
  };
  var LIMITS = { r: [0, 100], s: [0, 1080], t: [0, 21], p: [0, 120000], h: [1, 400], b: [25, 150] };
  var PRIVATE = { e: [0, 100], d: [0, 720], m: [0, 720], l: [0, 1080], q: [4, 60], k: [-10, 45], o: [50, 100], c: [0, 20000], x: [0, 30] };
  function hm(m) { m = Math.round(m); return Math.floor(m / 60) + 'h ' + ('0' + m % 60).slice(-2) + 'm'; }
  function key(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function at(k) { return new Date(k + 'T12:00:00Z'); }
  function add(k, n) { return new Date(at(k).getTime() + n * DAY).toISOString().slice(0, 10); }
  function monday(k) { return add(k, -((at(k).getUTCDay() + 6) % 7)); }
  function week(start) { var o = []; for (var i = 0; i < 7; i++) o.push(add(start, i)); return o; }
  function has(d, m) { return !!d && typeof d[m] === 'number' && isFinite(d[m]); }

  // Keeps only the numbers we know, inside sensible limits. Everything from a file, a form or the network comes through here.
  function sift(d, share, limits) {
    var o = {}; if (!d) return o;
    Object.keys(limits).forEach(function (m) {
      var v = d[m]; if (v === null || v === undefined || v === '') return;
      v = +v; if (!isFinite(v) || v < limits[m][0] || v > limits[m][1] || (share && !share[m])) return;
      o[m] = m === 't' || m === 'q' || m === 'k' ? Math.round(v * 10) / 10 : Math.round(v);
    });
    return o;
  }
  function clean(d, share) { return sift(d, share, LIMITS); } // what a crew may see
  function full(d) { return Object.assign(sift(d, null, LIMITS), sift(d, null, PRIVATE)); } // what only the owner sees
  function usual(days, today, m) { // the average of the last 30 days, not counting today. Needs 4 days
    var v = []; for (var i = 1; i <= 30; i++) { var d = days[add(today, -i)]; if (has(d, m) && (m !== 'k' || Math.abs(d.k) > 10)) v.push(d[m]); }
    return v.length < 4 ? null : v.reduce(function (a, b) { return a + b; }, 0) / v.length;
  }

  // Are last night's readings normal for this person? Each is held against their own last 30 days; it takes 7 to know what's normal.
  var CHECK = { h: ['HRV', 6], b: ['Heart rate', 3], q: ['Breathing', 0.8], k: ['Skin temp', 0.5], e: ['Efficiency', 5], o: ['Blood oxygen', 2] };
  function check(days, today) {
    var out = { ok: 0, all: 0, off: [] }, now = days[today];
    Object.keys(CHECK).forEach(function (m) {
      if (!has(now, m)) return; var v = [], small = m === 'k' && Math.abs(now.k) <= 10;
      for (var i = 1; i <= 30; i++) { var d = days[add(today, -i)]; if (has(d, m) && (m !== 'k' || (Math.abs(d.k) <= 10) === small)) v.push(d[m]); }
      if (v.length < 7) return;
      var a = v.reduce(function (x, y) { return x + y; }, 0) / v.length, sd = Math.sqrt(v.reduce(function (x, y) { return x + (y - a) * (y - a); }, 0) / v.length);
      out.all++; if (Math.abs(now[m] - a) <= Math.max(2 * sd, CHECK[m][1])) out.ok++; else out.off.push(CHECK[m][0] + (now[m] > a ? ' is up' : ' is down'));
    });
    return out;
  }

  /* ---------- points: up to 10 a day ---------- */
  // Recovery is worth 4, sleep 4 (all of it at 8 hours), and training that fits the day 2. More strain isn't better: on a red day
  // the points are for taking it easy, so nobody has to train through a bad recovery to win.
  function target(r) { return r >= 67 ? [10, 18] : r >= 34 ? [7, 14] : [0, 9]; }
  function onTarget(d) { if (!has(d, 't') || !has(d, 'r')) return false; var t = target(d.r); return d.t >= t[0] && d.t <= t[1]; }
  function points(d) {
    if (!d) return 0;
    var n = (has(d, 'r') ? d.r / 100 * 4 : 0) + (has(d, 's') ? Math.min(1, d.s / 480) * 4 : 0) + (onTarget(d) ? 2 : 0);
    return Math.round(n * 10) / 10;
  }
  function value(d, m) { return m === 'pts' ? (d && (has(d, 'r') || has(d, 's')) ? points(d) : null) : has(d, m) ? d[m] : null; }

  // Everyone in order for one metric over some days. Points and steps add up; the rest are averages.
  function board(people, days, m) {
    var sum = m === 'pts' || m === 'p';
    var rows = people.map(function (p) {
      var v = days.map(function (k) { return value((p.days || {})[k], m); }).filter(function (x) { return x !== null; });
      return { p: p, n: v.length, v: v.length ? v.reduce(function (a, b) { return a + b; }, 0) / (sum ? 1 : v.length) : null };
    });
    rows.sort(function (a, b) { return (b.v === null ? -1 : b.v) - (a.v === null ? -1 : a.v) || (a.p.name < b.p.name ? -1 : 1); });
    rows.forEach(function (r, i) { r.place = r.v === null ? null : i && rows[i - 1].v === r.v ? rows[i - 1].place : i + 1; });
    return rows;
  }
  function king(people, days) { var r = board(people, days, 'pts'); return r[0] && r[0].v && !(r[1] && r[1].v === r[0].v) ? r[0].p : null; }

  /* ---------- a different challenge every week ---------- */
  function count(days, f) { return days.filter(function (d) { return d && f(d); }).length; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  var CHALLENGES = [
    { e: '😴', name: 'Sleep camp', what: 'Most nights with 7 hours or more.', score: function (d) { return count(d, function (x) { return x.s >= 420; }); }, say: function (v) { return plural(v, 'night'); } },
    { e: '🟢', name: 'Green machine', what: 'Most days with recovery at 67% or higher.', score: function (d) { return count(d, function (x) { return x.r >= 67; }); }, say: function (v) { return plural(v, 'green day'); } },
    { e: '👟', name: 'Step war', what: 'Most steps by Sunday night.', score: function (d) { return d.reduce(function (a, x) { return a + (has(x, 'p') ? x.p : 0); }, 0); }, say: METRICS.p.show },
    { e: '🎯', name: 'Smart week', what: 'Most days when your strain fits your recovery. On a red day, that means taking it easy.', score: function (d) { return count(d, onTarget); }, say: function (v) { return plural(v, 'smart day'); } },
    { e: '⏰', name: 'Steady sleeper', what: 'Smallest gap between your shortest and longest night. You need 4 nights to count.', low: true, score: function (d) { var s = d.filter(function (x) { return has(x, 's'); }).map(function (x) { return x.s; }); return s.length < 4 ? null : Math.max.apply(null, s) - Math.min.apply(null, s); }, say: function (v) { return hm(v) + ' gap'; } },
    { e: '💯', name: 'Point chase', what: 'Most points this week.', score: function (d) { return Math.round(d.reduce(function (a, x) { return a + points(x); }, 0) * 10) / 10; }, say: function (v) { return v + ' points'; } }
  ];
  function challengeOf(start) { return CHALLENGES[Math.floor(at(start).getTime() / DAY / 7) % CHALLENGES.length]; }
  function standings(people, start) {
    var c = challengeOf(start), days = week(start);
    var rows = people.map(function (p) { var d = days.map(function (k) { return (p.days || {})[k]; }).filter(Boolean), v = d.length ? c.score(d) : null; return { p: p, v: v === 0 && !c.low ? null : v }; });
    rows.sort(function (a, b) { if (a.v === null || b.v === null) return (a.v === null) - (b.v === null); return c.low ? a.v - b.v : b.v - a.v; });
    return rows;
  }
  function winner(people, start) { var s = standings(people, start); return s[0] && s[0].v !== null && !(s[1] && s[1].v === s[0].v) ? s[0] : null; } // a tie has no winner

  /* ---------- badges ---------- */
  function best(days, f) { var run = 0, top = 0, last = null; Object.keys(days).sort().forEach(function (k) { if (!f(days[k])) { run = 0; last = null; return; } run = last && add(last, 1) === k ? run + 1 : 1; last = k; top = Math.max(top, run); }); return top; }
  function any(days, f) { return Object.keys(days).some(function (k) { return f(days[k]); }); }
  var BADGES = [
    ['first', '🌅', 'Day one', 'Add your first day', function (p) { return Object.keys(p.days).length > 0; }],
    ['green', '🟢', 'In the green', 'Recovery of 67% or more', function (p) { return any(p.days, function (d) { return d.r >= 67; }); }],
    ['ninety', '🔋', 'Fully charged', 'Recovery of 90% or more', function (p) { return any(p.days, function (d) { return d.r >= 90; }); }],
    ['eight', '😴', 'Eight hours', 'Sleep 8 hours in one night', function (p) { return any(p.days, function (d) { return d.s >= 480; }); }],
    ['week7', '🌙', 'Night shift off', 'Sleep 7 hours or more, 7 nights in a row', function (p) { return best(p.days, function (d) { return d.s >= 420; }) >= 7; }],
    ['steps', '👟', 'Ten thousand', 'Walk 10,000 steps in a day', function (p) { return any(p.days, function (d) { return d.p >= 10000; }); }],
    ['smart', '🎯', 'Coach\'s favorite', 'Match your strain to your recovery 5 days in a row', function (p) { return best(p.days, onTarget) >= 5; }],
    ['easy', '🧘', 'Took the hint', 'Take it easy on a red recovery day', function (p) { return any(p.days, function (d) { return d.r < 34 && onTarget(d); }); }],
    ['champ', '🏆', 'Challenge winner', 'Win a weekly challenge', function (p, x) { return x.wins > 0; }],
    ['king', '👑', 'The king', 'Finish a week with the most points in your crew', function (p, x) { return x.kings > 0; }]
  ];
  function badges(p, extra) { return BADGES.map(function (b) { return { id: b[0], e: b[1], name: b[2], how: b[3], got: !!b[4](p, extra || {}) }; }); }

  /* ---------- the line at the top ---------- */
  function mood(d) {
    if (!has(d, 'r')) return null;
    return d.r >= 67 ? { t: 'Go get it', s: 'You\'re recovered. A strain of 10 to 18 fits today.', c: 'g' } : d.r >= 34 ? { t: 'Steady day', s: 'You\'re partly recovered. Keep strain between 7 and 14.', c: 'y' } : { t: 'Take it easy', s: 'You\'re run down. Staying under 9 earns full points today.', c: 'x' };
  }
  // Short lines about today, best ones first
  function talk(people, today, me) {
    var o = [], y = add(today, -1);
    function who(p) { return p.id === me ? 'You' : p.name; }
    var sl = board(people, [today], 's').filter(function (r) { return r.v !== null; }), re = board(people, [today], 'r').filter(function (r) { return r.v !== null; });
    if (sl.length > 1) { o.push('😴 ' + who(sl[0].p) + ' slept the most, ' + hm(sl[0].v) + '.'); var l = sl[sl.length - 1]; if (l.v < 360) o.push('☕ ' + who(l.p) + ' got ' + hm(l.v) + '. Somebody buy ' + (l.p.id === me ? 'you' : 'them') + ' a coffee.'); }
    if (re.length > 1 && re[0].v >= 67) o.push('🔋 ' + who(re[0].p) + ' woke up at ' + Math.round(re[0].v) + '%, best in the crew.');
    people.forEach(function (p) { var a = (p.days || {})[today], b = (p.days || {})[y]; if (has(a, 'r') && has(b, 'r') && a.r - b.r >= 25) o.push('📈 ' + who(p) + ' jumped ' + (a.r - b.r) + ' points overnight.'); });
    var st = board(people, [y], 'p').filter(function (r) { return r.v >= 12000; }); if (st[0]) o.push('👟 ' + who(st[0].p) + ' walked ' + METRICS.p.show(st[0].v) + ' steps yesterday.');
    return o.slice(0, 4);
  }

  // One of NOOP's daily rows. It keeps strain from 0 to 100; WHOOP's 0 to 21 is what people know.
  function fromNoop(d) {
    var e = d.efficiency, num = function (v) { return typeof v === 'number' ? v : null; };
    return { r: d.recovery, s: d.totalSleepMin, t: num(d.strain) === null ? null : d.strain * 21 / 100, p: d.steps, h: d.avgHrv, b: d.restingHr,
      e: num(e) === null ? null : e <= 1.01 ? Math.min(100, e * 100) : e, d: d.deepMin, m: d.remMin, l: d.lightMin, q: d.respRateBpm, k: d.skinTempDevC, o: d.spo2Pct, c: d.activeKcalEst, x: d.exerciseCount };
  }

  /* ---------- the export file from NOOP or WHOOP ---------- */
  function csv(text) { // quoted fields, commas and line breaks inside quotes
    var rows = [], row = [], f = '', q = false; text = text.replace(/^\ufeff/, '');
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; } else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  function fromCycles(text) { // physiological_cycles.csv -> {day: {r, s, t, h, b}}
    var rows = csv(text), h = (rows.shift() || []).map(function (x) { return x.trim().toLowerCase(); }), out = {};
    function col(n) { return h.indexOf(n); }
    var c = { start: col('cycle start time'), wake: col('wake onset'), r: col('recovery score %'), s: col('asleep duration (min)'), t: col('day strain'), h: col('heart rate variability (ms)'), b: col('resting heart rate (bpm)'),
      e: col('sleep efficiency %'), d: col('deep (sws) duration (min)'), m: col('rem duration (min)'), l: col('light sleep duration (min)'), q: col('respiratory rate (rpm)'), k: col('skin temp (celsius)'), f: col('skin temp (f)'), o: col('blood oxygen %') };
    if (c.start < 0 || c.r < 0) throw new Error('not a cycles file');
    rows.forEach(function (x) {
      // WHOOP starts a cycle when you fall asleep, often before midnight, so the day it belongs to is the one you woke up on.
      var k = String((c.wake >= 0 && x[c.wake]) || x[c.start] || '').slice(0, 10); if (!/^20\d\d-\d\d-\d\d$/.test(k)) return;
      var raw = {}; Object.keys(c).forEach(function (n) { if (c[n] >= 0) raw[n] = x[c[n]]; });
      if (!raw.k && raw.f) raw.k = (raw.f - 32) * 5 / 9;
      var d = full(raw);
      if (Object.keys(d).length) out[k] = Object.assign(out[k] || {}, d);
    });
    return out;
  }
  return { METRICS: METRICS, LIMITS: LIMITS, hm: hm, key: key, add: add, monday: monday, week: week, has: has, clean: clean, full: full, usual: usual, check: check, points: points, onTarget: onTarget, value: value, board: board, king: king, CHALLENGES: CHALLENGES, challengeOf: challengeOf, standings: standings, winner: winner, badges: badges, mood: mood, talk: talk, csv: csv, fromNoop: fromNoop, fromCycles: fromCycles };
})();
if (typeof module !== 'undefined') module.exports = globalThis.RF;
