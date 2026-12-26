/* The name check from Roll & Draft: a name with a bad word in it is turned down, or shown as "Player". */
(typeof window !== 'undefined' ? window : globalThis).RF_NAMES = (function () {
  'use strict';
  // Blocked inside any word, and blocked only as a whole word (so Hancock, Cassandra and Dickerson are fine).
  var ANY = /f+u+c+k|p+h+u+c+k|f+c+k|s+h+i+t|b+i+t+c+h|n+i+g+g+(e|a|u)|f+a+g+g+o|c+u+n+t+(?!r)|w+h+o+r+e|p+o+r+n|p+e+n+i+s|v+a+g+i+n+a|h+i+t+l+e+r|r+e+t+a+r+d|a+s+s+h+o+l+e|d+i+c+k+h+e+a+d|c+o+c+k+s+u+c+k|j+i+z+z/;
  var WORD = /^(f+u+k+|a+s+s+(e+s+)?|d+i+c+k+s*|c+o+c+k+s*|t+i+t+s*|t+i+t+t+(y+|i+e+s+)|c+u+m+|f+a+g+s*|n+i+g+s*|c+o+o+n+s*|s+p+i+c+s*|c+h+i+n+k+s*|k+i+k+e+s*|g+o+o+k+s*|r+a+p+(e+|i+s+t+)s*|s+e+x+y*|t+w+a+t+s*|w+a+n+k+(e+r+)?s*|p+u+s+s+y+|s+l+u+t+s*|n+a+z+i+s*|k+k+k+|h+o+e+s*|d+i+l+d+o+s*|t+r+a+n+n+y+)$/;
  var FINE = /(ak|ik|ar)shit|yoshit|shi+tak/g; // Akshit, Dikshit, Harshit, Yoshito, shitake
  var LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
  function bad(name) {
    var words = String(name || '').normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff*]/g, '').toLowerCase().split(/[^a-z0-9@$!]+/)
      .map(function (w) { return /[a-z]/.test(w) ? w.replace(/[013457@$!]/g, function (c) { return LEET[c]; }) : w; });
    var run = '', all = [];
    words.concat('').forEach(function (w) { if (w.length === 1) { run += w; return; } if (run) all.push(run); run = ''; if (w) all.push(w); }); // f u c k
    return all.some(function (w) { w = w.replace(FINE, ''); return ANY.test(w) || WORD.test(w); });
  }
  function nice(name) { name = String(name || '').trim().slice(0, 18); return !name || bad(name) ? 'Player' : name; }
  return { bad: bad, nice: nice };
})();
