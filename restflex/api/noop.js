/* Where NOOP on Android sends scores (its "Self-hosted push" setting). This speaks version 1.0 of NOOP's push protocol,
   https://github.com/ryanbr/noop/blob/main/docs/PUSH_PROTOCOL.md, and asks for one stream only: the daily totals. Heartbeats,
   notes and locations are never asked for, so NOOP never sends them.

   Every total goes in the person's own private copy; the crew's copy gets only what that person chose to share. It isn't an administrator of the database: it signs in as a
   throwaway guest, proves it knows the person's connection key (rf_sessions in firestore.rules), and can then write that
   person's days and nothing else.
   One difference from the protocol: a day that disappears from NOOP stays here until it's deleted in the app, because NOOP keeps
   imported and computed days as separate devices and one going empty must not wipe the other. */
'use strict';
const crypto = require('crypto'), zlib = require('zlib');
const RF = require('../web/core.js');
const PROJECT = process.env.RF_PROJECT || 'roll-and-draft', API_KEY = process.env.RF_API_KEY || 'AIzaSyAWaPWAyPY6G0NIukqz9TCny-wljYU8oJM'; // the public web key
const SITE = 'https://ayank.org/', DB = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents', AUTH = 'https://identitytoolkit.googleapis.com/v1/accounts:';
const MAX = 4 * 1024 * 1024, V = '1.0', UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

class Bad extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
function token(req) { // "<uid>.<secret>", made in the app
  const m = /^Bearer ([A-Za-z0-9]{6,128})\.([A-Za-z0-9_-]{40,64})$/.exec(String(req.headers.authorization || ''));
  if (!m) throw new Bad(401, 'bad_token');
  return { uid: m[1], secret: m[2], raw: m[1] + '.' + m[2] };
}
// The same for as long as the key is. A new key gives a new one, and NOOP then sends the last two weeks again.
function stateId(raw) { const h = crypto.createHash('sha256').update('state ' + raw).digest('hex'); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-a' + h.slice(17, 20) + '-' + h.slice(20, 32); }

async function body(req) {
  if (req.body !== undefined && req.body !== null && !(typeof req.on === 'function' && req.readable)) return Buffer.isBuffer(req.body) ? req.body : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
  const parts = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > MAX + 65536) throw new Bad(413, 'too_large'); parts.push(c); }
  return Buffer.concat(parts);
}
function parse(buf, encoding) {
  if (encoding && encoding !== 'identity') {
    if (encoding !== 'gzip') throw new Bad(415, 'unsupported_encoding');
    try { buf = zlib.gunzipSync(buf, { maxOutputLength: MAX }); } catch (e) { throw new Bad(e.code === 'ERR_BUFFER_TOO_LARGE' ? 413 : 400, e.code === 'ERR_BUFFER_TOO_LARGE' ? 'too_large' : 'bad_gzip'); }
  }
  if (buf.length > MAX) throw new Bad(413, 'too_large');
  const lines = buf.toString('utf8').split('\n'); if (lines.pop() !== '') throw new Bad(400, 'malformed_ndjson');
  let all; try { all = lines.map((l) => JSON.parse(l)); } catch (e) { throw new Bad(400, 'malformed_ndjson'); }
  const h = all.shift();
  if (!h || h.type !== 'batch' || !UUID.test(h.batchId || '') || !UUID.test(h.sourceId || '') || typeof h.deviceId !== 'string') throw new Bad(400, 'malformed_header');
  if (h.protocolVersion !== V) throw new Bad(422, 'unsupported_version');
  if (h.stream !== 'dailyMetric' || h.delivery !== 'replace_window' || !h.window || h.window.selector !== 'day') throw new Bad(422, 'unsupported_stream');
  if (h.recordCount !== all.length || all.length > 1000) throw new Bad(400, 'record_count');
  const days = {};
  all.forEach((x) => {
    const k = x && x.key && x.key.day, d = x && x.data;
    if (x.type !== 'record' || !/^20\d\d-\d\d-\d\d$/.test(k || '') || !d || days[k] || k < h.window.startInclusive || k >= h.window.endExclusive) throw new Bad(422, 'invalid_record');
    days[k] = RF.fromNoop(d);
  });
  return { h, days };
}

async function google(url, method, tok, json) {
  const res = await fetch(url, { method, signal: AbortSignal.timeout(8000), headers: Object.assign({ 'Content-Type': 'application/json', Referer: SITE }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: json && JSON.stringify(json) });
  if (res.status === 404) return null;
  if (res.status === 401 || res.status === 403) throw new Bad(401, 'key_not_recognized');
  if (!res.ok) throw new Bad(503, 'database_unavailable');
  return res.json();
}
// Runs fn as a guest who has proved it holds this person's key, then clears the guest away.
async function as(t, fn) {
  const who = await google(AUTH + 'signUp?key=' + API_KEY, 'POST', null, { returnSecureToken: true });
  if (!who) throw new Bad(503, 'database_unavailable');
  const me = DB + '/rf_sessions/' + who.localId;
  try {
    await google(me, 'PATCH', who.idToken, { fields: { uid: { stringValue: t.uid }, k: { stringValue: t.secret } } });
    return await fn(who.idToken);
  } finally {
    await google(me, 'DELETE', who.idToken).catch(() => {});
    await google(AUTH + 'delete?key=' + API_KEY, 'POST', null, { idToken: who.idToken }).catch(() => {});
  }
}
async function save(t, days) {
  await as(t, async (tok) => {
    const p = await google(DB + '/rf_people/' + t.uid, 'GET', tok), on = ((((p || {}).fields || {}).share || {}).mapValue || {}).fields || {}, share = {};
    Object.keys(on).forEach((m) => { share[m] = on[m].booleanValue === true; });
    for (const where of ['mine', 'months']) {
    const months = {};
    Object.keys(days).forEach((k) => { const d = where === 'mine' ? RF.full(days[k]) : RF.clean(days[k], share); if (Object.keys(d).length) (months[k.slice(0, 7)] = months[k.slice(0, 7)] || {})[k.slice(8)] = d; });
    for (const m of Object.keys(months)) {
      const mask = [], f = {};
      Object.keys(months[m]).forEach((dd) => { f[dd] = { mapValue: { fields: {} } }; Object.keys(months[m][dd]).forEach((x) => { mask.push('d.`' + dd + '`.' + x); f[dd].mapValue.fields[x] = { doubleValue: months[m][dd][x] }; }); });
      await google(DB + '/rf_people/' + t.uid + '/' + where + '/' + m + '?' + mask.map((x) => 'updateMask.fieldPaths=' + encodeURIComponent(x)).join('&'), 'PATCH', tok, { fields: { d: { mapValue: { fields: f } } } });
    }
    }
  });
}

module.exports = async function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const t = token(req);
    if (req.method === 'GET') { // "Test connection" in NOOP
      if (String(req.headers['noop-push-accept-version'] || V).split(',').map((x) => x.trim()).indexOf(V) < 0) throw new Bad(406, 'unsupported_version');
      await as(t, async () => {});
      return res.status(200).json({ type: 'capabilities', protocolVersion: V, receiverStateId: stateId(t.raw), streams: ['dailyMetric'] });
    }
    if (req.method !== 'POST') throw new Bad(405, 'method_not_allowed');
    const { h, days } = parse(await body(req), String(req.headers['content-encoding'] || '').toLowerCase());
    await save(t, days);
    res.status(200).json({ protocolVersion: V, batchId: h.batchId, stream: h.stream, deviceId: h.deviceId, endCursor: h.endCursor === undefined ? null : h.endCursor, acceptedRows: h.recordCount, status: 'accepted' });
  } catch (e) {
    if (!(e instanceof Bad)) console.warn('noop', e.message);
    res.status(e.status || 503).json({ type: 'error', protocolVersion: V, code: e.code && /^[a-z][a-z0-9_]{0,63}$/.test(e.code) ? e.code : 'server_error' });
  }
};
module.exports.config = { api: { bodyParser: false } };
module.exports.parse = parse;
