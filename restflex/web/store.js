/* Where the numbers live. Two versions with the same functions: Cloud (Google sign-in and Firestore) and Demo (made-up friends,
   nothing leaves the page). A person is {id, name, icon, crew, share, days}, where days holds only what they share. For yourself there is
   also mine: everything, in a place no one else can read. */
(function () {
  'use strict';
  var RF = window.RF, N = window.RF_NAMES, SHARE = { r: true, s: true, t: true, p: true, h: false, b: false };
  function code() { var a = new Uint8Array(8), c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; crypto.getRandomValues(a); return Array.from(a).map(function (x) { return c[x % 32]; }).join(''); }

  /* ---------- demo ---------- */
  function Demo() {
    var today = RF.key(new Date()), seed = 7, S = { listeners: [] };
    function rnd() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
    function made(id, name, icon, rec, sleep, strain, steps) {
      var days = {}, mine = {};
      for (var i = 0; i < 49; i++) {
        var k = RF.add(today, -i), r = Math.max(9, Math.min(98, rec + (rnd() - 0.5) * 58)), s = sleep + (rnd() - 0.5) * 150;
        days[k] = RF.clean({ r: r, s: s, t: i ? Math.max(3, Math.min(20.4, strain + (rnd() - 0.5) * 9)) : strain * 0.55, p: (i ? 1 : 0.5) * Math.max(1500, steps + (rnd() - 0.5) * 9000), h: 40 + r * 0.5, b: 66 - r / 7 }, SHARE);
        if (id === 'me') mine[k] = RF.full(Object.assign({}, days[k], { h: 36 + r * 0.42, b: 64 - r / 7, e: 84 + rnd() * 12, d: days[k].s * (0.15 + rnd() * 0.07), m: days[k].s * (0.19 + rnd() * 0.07), q: 14.2 + rnd() * 1.4, k: 33.1 + rnd() * 0.9, c: 2000 + strain * 45 + rnd() * 300, x: rnd() > 0.55 ? 1 : 0 }));
        if (id === 'me') mine[k].l = mine[k].s - mine[k].d - mine[k].m;
      }
      return { id: id, name: name, icon: icon, crew: 'DEMOCREW', share: SHARE, days: days, mine: mine };
    }
    var me = made('me', 'You', '🦁', 66, 432, 12, 9200), all = [me, made('b', 'Theo', '🐺', 61, 405, 13.5, 10400), made('c', 'Maya', '🦅', 57, 450, 9.5, 7100), made('d', 'Sam', '🦈', 52, 372, 15, 11800)];
    var crew = { id: 'DEMOCREW', name: 'The Night Shift', owner: 'me', uids: ['me', 'b', 'c', 'd'] };
    function ping() { S.listeners.forEach(function (f) { f(); }); }
    S.demo = true; S.ready = Promise.resolve(); S.user = { id: 'me' }; S.on = function (f) { S.listeners.push(f); };
    S.state = function () { return { me: me, crew: crew, people: crew ? all : [me] }; };
    S.saveMe = function (x) { Object.assign(me, x); if (x.share) Object.keys(me.mine).forEach(function (k) { me.days[k] = RF.clean(me.mine[k], me.share); }); ping(); return Promise.resolve(); };
    S.saveDays = function (d) { Object.keys(d).forEach(function (k) { me.mine[k] = Object.assign({}, me.mine[k], RF.full(d[k])); me.days[k] = RF.clean(me.mine[k], me.share); }); ping(); return Promise.resolve(Object.keys(d).length); };
    S.create = function (name) { crew = { id: code(), name: name, owner: 'me', uids: ['me'] }; all = [me]; ping(); return Promise.resolve(); };
    S.join = function () { return Promise.reject(new Error('This is the demo, so there\'s no real crew to join.')); };
    S.leave = function () { crew = null; ping(); return Promise.resolve(); };
    S.remove = function (id) { all = all.filter(function (p) { return p.id !== id; }); ping(); return Promise.resolve(); };
    S.newKey = function () { return Promise.resolve('demo.this-is-not-a-real-key'); }; S.dropKey = function () { return Promise.resolve(); };
    S.erase = function () { me.days = {}; me.mine = {}; ping(); return Promise.resolve(); }; S.signOut = function () { return Promise.resolve(); };
    return S;
  }

  /* ---------- the real one ---------- */
  function Cloud(cfg) {
    var S = { listeners: [], user: null }, F = null, me = null, crew = null, others = {}, offs = [], SDK = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-';
    function ping() { S.listeners.forEach(function (f) { f(); }); }
    function load(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('offline')); }; document.head.appendChild(s); }); }
    function months() { var t = RF.key(new Date()), o = []; [0, -28, -56].forEach(function (n) { var m = RF.add(t, n).slice(0, 7); if (o.indexOf(m) < 0) o.push(m); }); return o; } // eight weeks back
    function person(id) { return F.db.collection('rf_people').doc(id); }
    function tidy(id, d) { return { id: id, name: N.nice(d.name), icon: String(d.icon || '🙂').slice(0, 12), crew: d.crew || '', share: d.share || SHARE, days: {}, mine: {} }; }
    function daysOf(id, mine) {
      return Promise.all(months().map(function (m) { return person(id).collection(mine ? 'mine' : 'months').doc(m).get().then(function (x) { return [m, x.exists ? x.data().d || {} : {}]; }); })).then(function (l) {
        var o = {}; l.forEach(function (x) { Object.keys(x[1]).forEach(function (dd) { var c = mine ? RF.full(x[1][dd]) : RF.clean(x[1][dd]); if (/^\d\d$/.test(dd) && Object.keys(c).length) o[x[0] + '-' + dd] = c; }); }); return o;
      });
    }
    function clear() { offs.forEach(function (f) { f(); }); offs = []; others = {}; crew = null; }
    function follow() { // everyone in the crew, refreshed when the crew changes, when the app comes back, and every 5 minutes
      clear(); if (!me || !me.crew) { ping(); return Promise.resolve(); }
      return new Promise(function (ok) {
        offs.push(F.db.collection('rf_crews').doc(me.crew).onSnapshot(function (d) {
          if (!d.exists || d.data().uids.indexOf(S.user.id) < 0) { clear(); me.crew = ''; person(S.user.id).update({ crew: '' }).catch(function () {}); ping(); ok(); return; }
          crew = Object.assign({ id: d.id }, d.data()); crew.name = N.nice(crew.name); refresh().then(ok, ok);
        }, function (e) { console.warn(e); ok(); }));
      });
    }
    function refresh() {
      if (!S.user || !me) return Promise.resolve();
      var jobs = [daysOf(S.user.id).then(function (d) { me.days = d; }), daysOf(S.user.id, true).then(function (d) { me.mine = d; })];
      if (crew) crew.uids.forEach(function (id) { if (id !== S.user.id) jobs.push(Promise.all([person(id).get(), daysOf(id)]).then(function (x) { if (x[0].exists) { others[id] = tidy(id, x[0].data()); others[id].days = x[1]; } }).catch(function (e) { console.warn('one friend didn\'t load', e); })); });
      return Promise.all(jobs).then(function () { Object.keys(others).forEach(function (id) { if (!crew || crew.uids.indexOf(id) < 0) delete others[id]; }); ping(); });
    }
    S.refresh = refresh;
    S.on = function (f) { S.listeners.push(f); };
    S.state = function () { return { me: me, crew: crew, people: me ? [me].concat(Object.keys(others).map(function (k) { return others[k]; })) : [] }; };
    S.ready = load(SDK + 'app-compat.js').then(function () { return Promise.all([load(SDK + 'auth-compat.js'), load(SDK + 'firestore-compat.js')]); }).then(function () {
      if (!firebase.apps.length) firebase.initializeApp(cfg);
      F = { auth: firebase.auth(), db: firebase.firestore(), now: firebase.firestore.FieldValue.serverTimestamp, FV: firebase.firestore.FieldValue };
      return new Promise(function (ok) {
        F.auth.onAuthStateChanged(function (u) {
          clear(); me = null; S.user = u && !u.isAnonymous ? { id: u.uid, name: (u.displayName || '').split(' ')[0] } : null;
          if (!S.user) { ping(); ok(); return; }
          person(u.uid).get().then(function (d) { if (d.exists) { me = tidy(u.uid, d.data()); return refresh().then(follow); } }).catch(function (e) { console.warn(e); S.error = true; }).then(function () { ping(); ok(); });
        });
      });
    });
    S.signIn = function () { return S.ready.then(function () { return F.auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); }); };
    S.signOut = function () { return F.auth.signOut(); };
    S.saveMe = function (x) {
      var n = Object.assign({ name: 'Player', icon: '🙂', crew: '', share: SHARE }, me, x), out = { name: n.name, icon: n.icon, crew: n.crew, share: n.share, at: F.now() };
      return person(S.user.id).set(out).then(function () {
        var had = me; me = Object.assign(tidy(S.user.id, n), { days: had ? had.days : {}, mine: had ? had.mine : {} });
        if (!x.share || !had) { ping(); return; }
        // what the crew can see is written again from the private copy, so anything turned off is really gone from it
        return person(S.user.id).collection('mine').get().then(function (q) { return Promise.all(q.docs.map(function (d) { var o = {}, all = d.data().d || {}; Object.keys(all).forEach(function (dd) { var c = RF.clean(all[dd], n.share); if (Object.keys(c).length) o[dd] = c; }); return person(S.user.id).collection('months').doc(d.id).set({ d: o }); })); }).then(refresh);
      });
    };
    S.saveDays = function (days) {
      var by = { mine: {}, months: {} }, n = 0;
      function put(w, k, c) { if (Object.keys(c).length) (by[w][k.slice(0, 7)] = by[w][k.slice(0, 7)] || {})[k.slice(8)] = c; }
      Object.keys(days).forEach(function (k) { var c = RF.full(days[k]); if (!Object.keys(c).length) return; n++; put('mine', k, c); put('months', k, RF.clean(c, me.share)); });
      return Promise.all(['mine', 'months'].map(function (w) { return Promise.all(Object.keys(by[w]).map(function (m) { return person(S.user.id).collection(w).doc(m).set({ d: by[w][m] }, { merge: true }); })); })).then(refresh).then(function () { return n; });
    };
    S.create = function (name) { var id = code(); return F.db.collection('rf_crews').doc(id).set({ name: name, owner: S.user.id, uids: [S.user.id], out: [], at: F.now() }).then(function () { return S.saveMe({ crew: id }); }).then(follow); };
    S.join = function (id) {
      var ref = F.db.collection('rf_crews').doc(id);
      return F.db.runTransaction(function (t) {
        return t.get(ref).then(function (d) {
          if (!d.exists) throw new Error('No crew has that code. Check it and try again.');
          var c = d.data(); if (c.uids.indexOf(S.user.id) >= 0) return;
          if (c.out.indexOf(S.user.id) >= 0) throw new Error('You were removed from this crew, so you can\'t join it again.');
          if (c.uids.length >= 12) throw new Error('That crew is full. Crews hold 12 people.');
          t.update(ref, { uids: c.uids.concat([S.user.id]) });
        });
      }).then(function () { return S.saveMe({ crew: id }); }).then(follow);
    };
    S.leave = function () { var ref = F.db.collection('rf_crews').doc(crew.id), last = crew.uids.length < 2 && crew.owner === S.user.id; clear(); return (last ? ref.delete() : ref.update({ uids: F.FV.arrayRemove(S.user.id) })).then(function () { return S.saveMe({ crew: '' }); }).then(follow); };
    S.remove = function (id) { return F.db.collection('rf_crews').doc(crew.id).update({ uids: F.FV.arrayRemove(id), out: F.FV.arrayUnion(id) }); };
    S.newKey = function () { // the secret is shown once; only its fingerprint is saved
      var a = new Uint8Array(32); crypto.getRandomValues(a);
      var secret = btoa(String.fromCharCode.apply(null, a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)).then(function (h) {
        var b = btoa(String.fromCharCode.apply(null, new Uint8Array(h))).replace(/\+/g, '-').replace(/\//g, '_'); // the same spelling Firestore's rules use
        return F.db.collection('rf_keys').doc(S.user.id).set({ h: b, at: F.now() });
      }).then(function () { return S.user.id + '.' + secret; });
    };
    S.dropKey = function () { return F.db.collection('rf_keys').doc(S.user.id).delete(); };
    S.erase = function () { return Promise.all(['months', 'mine'].map(function (w) { return person(S.user.id).collection(w).get().then(function (q) { return Promise.all(q.docs.map(function (d) { return d.ref.delete(); })); }); })).then(refresh); };
    document.addEventListener('visibilitychange', function () { if (!document.hidden && S.user) refresh().catch(function () {}); });
    setInterval(function () { if (!document.hidden && S.user) refresh().catch(function () {}); }, 300000);
    return S;
  }
  /* ---------- inside the phone app: the strap's numbers come from the app itself (RestFlexScreen.kt) and stay on the phone ---------- */
  function Native() {
    var S = { listeners: [], native: true, user: { id: 'me' }, live: {} }, me = { id: 'me', name: 'You', icon: '🦁', crew: '', share: SHARE, days: {}, mine: {} };
    S.on = function (f) { S.listeners.push(f); };
    S.state = function () { return { me: me, crew: null, people: [me] }; };
    window.RFPush = function (x) { // {today, pad, live: {...}, days: [{day, recovery, ...}]}; days is left out when they haven't changed
      var was = JSON.stringify([window.RF_TODAY, Object.assign({}, S.live, { bpm: 0 }), !S.live.bpm]); window.RF_TODAY = x.today; S.live = x.live || {}; document.documentElement.style.setProperty('--pad', (x.pad || 0) + 'px');
      if (x.days) { me.mine = {}; me.days = {}; x.days.forEach(function (d) { var f = RF.full(RF.fromNoop(d)); if (Object.keys(f).length) { me.mine[d.day] = f; me.days[d.day] = RF.clean(f, SHARE); } }); }
      // a new heartbeat every second must not redraw the page under someone's thumb
      var b = document.getElementById('bpm'); if (!x.days && b && was === JSON.stringify([x.today, Object.assign({}, S.live, { bpm: 0 }), !S.live.bpm])) { b.textContent = S.live.bpm + ' bpm'; return; }
      S.listeners.forEach(function (f) { f(); });
    };
    S.ready = Promise.resolve();
    return S;
  }
  window.RF_STORE = window.RFNative ? Native() : window.RF_DEMO || /[?&]demo\b/.test(location.search) || !window.RF_CONFIG ? Demo() : Cloud(window.RF_CONFIG);
})();
