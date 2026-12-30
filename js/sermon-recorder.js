/*
 * LBC Sermon recorder (window.SermonRec)
 * ──────────────────────────────────────
 * Worship Control records the pastor's mic while the sermon item is up, and only then.
 *
 *  - Control calls SermonRec.follow(item) every time it draws. On the sermon item the mic opens and
 *    MediaRecorder starts. Leaving the item pauses it. Coming back within GRACE_MS (the operator stepped back
 *    by mistake) carries on in the same file. Otherwise it stops and the file is downloaded as
 *    "YYYY-MM-DD Sermon.m4a" (Chrome on Mac and Windows records AAC in mp4. Older Chrome gives .webm).
 *  - The mic: a device whose name has "Lark" or "Wireless" in it (the Hollyland receiver), else the default.
 *    Echo cancelling, noise suppression and auto gain are off so it sounds like the mic, not a phone call.
 *  - Every couple of seconds the audio so far is also kept in IndexedDB ("lbc-sermonrec-v1"). If Control is
 *    closed or crashes mid-sermon, the next time Control opens it saves that recording by itself.
 *  - Nothing here may break the service. Every entry point is wrapped. A failure only shows a note.
 *
 * Control uses: follow(item), allow() for the start strip, startDone(items), and onChange(fn).
 */
(function () {
  'use strict';

  var GRACE_MS = 3 * 60 * 1000;   // back on the sermon within this long and it carries on in the same file
  var MIN_MS = 30 * 1000;         // shorter than this was someone clicking past the item: nothing is saved
  var SLICE_MS = 2000;            // how often audio is handed over and kept safe
  var SILENT_MS = 20 * 1000;      // this long with no sound and the pill says so
  var DB = 'lbc-sermonrec-v1', STORE = 'chunks';
  var MIC_WORDS = /lark|wireless/i;

  var S = {
    phase: 'idle',        // idle | opening | recording | paused
    want: false,          // is Control on the sermon item right now
    stream: null, rec: null, chunks: [], mime: '', ext: '.m4a',
    sid: '', seq: 0, date: '',
    elapsed: 0, segStart: 0, graceTimer: null, graceUntil: 0,
    device: '', fallback: false,
    perm: 'unknown',      // granted | prompt | denied | unknown
    problem: '',          // 'nomic' | 'denied' | 'error' | ''
    lastBlob: null, lastName: '',
    audio: null, analyser: null, quietSince: 0, quiet: false
  };
  var listeners = [];
  function changed() { paint(); listeners.forEach(function (fn) { try { fn(); } catch (e) {} }); }
  function safe(fn) { return function () { try { return fn.apply(this, arguments); } catch (e) { try { console.warn('[sermon recorder]', e); note('error'); } catch (x) {} } }; }

  // ── the date on the file: today if today is Sunday at the church, else the Sunday the service was set for ──
  function churchToday() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: (window.CHURCH || {}).timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  }
  function fileDate() {
    var today = churchToday();
    if (new Date(today + 'T12:00:00').getDay() === 0) return today;
    var w = window.WORSHIP_FOR;
    return typeof w === 'string' && /^\d{4}-\d\d-\d\d$/.test(w) ? w : today;
  }
  function clock(ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = s % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }
  function pickMime() {
    var list = [['audio/mp4;codecs=mp4a.40.2', '.m4a'], ['audio/mp4', '.m4a'], ['audio/webm;codecs=opus', '.webm'], ['audio/webm', '.webm'], ['audio/ogg;codecs=opus', '.ogg']];
    for (var i = 0; i < list.length; i++) { try { if (MediaRecorder.isTypeSupported(list[i][0])) return list[i]; } catch (e) {} }
    return ['', '.webm'];
  }

  // ── the mic ──
  var CONSTRAINTS = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  function withDevice(id) { var c = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }; if (id) c.deviceId = { exact: id }; return { audio: c, video: false }; }
  function openMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject({ name: 'NotSupportedError' });
    return navigator.mediaDevices.getUserMedia({ audio: CONSTRAINTS, video: false }).then(function (first) {
      return navigator.mediaDevices.enumerateDevices().then(function (devs) {
        var ins = devs.filter(function (d) { return d.kind === 'audioinput'; });
        var wanted = ins.filter(function (d) { return MIC_WORDS.test(d.label) && d.deviceId !== 'default' && d.deviceId !== 'communications'; })[0]
                  || ins.filter(function (d) { return MIC_WORDS.test(d.label); })[0];
        var track = first.getAudioTracks()[0], now = track && track.getSettings ? track.getSettings().deviceId : '';
        if (!wanted || wanted.deviceId === now) return { stream: first, label: (wanted || {}).label || (track && track.label) || '', fallback: !wanted };
        first.getTracks().forEach(function (t) { t.stop(); });
        return navigator.mediaDevices.getUserMedia(withDevice(wanted.deviceId)).then(function (s) {
          return { stream: s, label: wanted.label, fallback: false };
        }, function () {   // the receiver would not open: the default is better than nothing
          return navigator.mediaDevices.getUserMedia({ audio: CONSTRAINTS, video: false }).then(function (s) { return { stream: s, label: (s.getAudioTracks()[0] || {}).label || '', fallback: true }; });
        });
      });
    });
  }
  function closeMic() {
    try { if (S.stream) S.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    S.stream = null;
    try { if (S.audio) S.audio.close(); } catch (e) {}
    S.audio = null; S.analyser = null; S.quiet = false; S.quietSince = 0;
  }
  function problemFrom(err) {
    var n = err && err.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'denied';
    if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'NotReadableError' || n === 'NotSupportedError') return 'nomic';
    return 'error';
  }

  // ── is anything coming in? ──
  function listen(stream) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      S.audio = new AC();
      var src = S.audio.createMediaStreamSource(stream);
      S.analyser = S.audio.createAnalyser(); S.analyser.fftSize = 2048;
      src.connect(S.analyser);
      if (S.audio.state === 'suspended') S.audio.resume().catch(function () {});
    } catch (e) { S.audio = null; S.analyser = null; }
  }
  function level() {
    if (!S.analyser || !S.audio || S.audio.state !== 'running') return -1;   // unknown: never cry wolf
    var a = new Float32Array(S.analyser.fftSize); S.analyser.getFloatTimeDomainData(a);
    var sum = 0; for (var i = 0; i < a.length; i++) sum += a[i] * a[i];
    return Math.sqrt(sum / a.length);
  }

  // ── keeping it safe while it records ──
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (ok, no) {
      if (!window.indexedDB) return no(new Error('no indexedDB'));
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE, { autoIncrement: true }); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { no(r.error); };
    });
    dbp.catch(function () {});
    return dbp;
  }
  function keep(blob) {
    var rec = { sid: S.sid, seq: S.seq++, date: S.date, mime: S.mime, ext: S.ext, blob: blob, t: Date.now() };
    db().then(function (d) { d.transaction(STORE, 'readwrite').objectStore(STORE).add(rec); }).catch(function () {});
  }
  function forget(sid) {
    return db().then(function (d) {
      return new Promise(function (ok) {
        var tx = d.transaction(STORE, 'readwrite'), os = tx.objectStore(STORE), c = os.openCursor();
        c.onsuccess = function () { var cur = c.result; if (!cur) return; if (cur.value && cur.value.sid === sid) cur.delete(); cur.continue(); };
        tx.oncomplete = ok; tx.onerror = ok;
      });
    }).catch(function () {});
  }
  // a recording left behind by a Control that closed mid-sermon is saved the next time Control opens
  function recover() {
    db().then(function (d) {
      var tx = d.transaction(STORE, 'readonly'), r = tx.objectStore(STORE).getAll();
      r.onsuccess = function () {
        var by = {};
        (r.result || []).forEach(function (x) { if (x && x.sid && x.sid !== S.sid) (by[x.sid] = by[x.sid] || []).push(x); });
        Object.keys(by).forEach(function (sid) {
          var parts = by[sid].sort(function (a, b) { return a.seq - b.seq; }), first = parts[0];
          var blob = new Blob(parts.map(function (p) { return p.blob; }), { type: first.mime || 'audio/mp4' });
          // under 30 seconds was someone clicking past the sermon: nothing is saved, the same as a normal stop
          var span = parts[parts.length - 1].t - first.t + SLICE_MS;
          if (blob.size > 64 * 1024 && !(span < MIN_MS)) {
            var name = (first.date || fileDate()) + ' Sermon before Control closed' + (first.ext || '.m4a');
            download(blob, name);
            note('recovered', name);
          }
          forget(sid);
        });
      };
    }).catch(function () {});
  }

  // ── start, pause, carry on, finish ──
  function start() {
    S.phase = 'opening'; S.problem = ''; changed();
    openMic().then(safe(function (m) {
      S.perm = 'granted';
      if (!S.want) { m.stream.getTracks().forEach(function (t) { t.stop(); }); S.phase = 'idle'; changed(); return; }
      S.stream = m.stream; S.device = m.label; S.fallback = m.fallback;
      var mt = pickMime(); S.mime = mt[0]; S.ext = mt[1];
      var opts = { audioBitsPerSecond: 128000 }; if (S.mime) opts.mimeType = S.mime;
      S.rec = new MediaRecorder(S.stream, opts);
      S.mime = S.rec.mimeType || S.mime;
      S.chunks = []; S.seq = 0; S.elapsed = 0; S.date = fileDate();
      S.sid = S.date + '-' + Date.now().toString(36);
      S.rec.ondataavailable = function (e) { try { if (e.data && e.data.size) { S.chunks.push(e.data); keep(e.data); } } catch (x) {} };
      S.rec.onerror = function () { try { finish(); note('error'); } catch (x) {} };
      // the receiver unplugged or the Lark switched off for good: save what there is
      S.stream.getAudioTracks().forEach(function (t) { t.onended = function () { try { if (S.phase === 'recording' || S.phase === 'paused') { finish(); note('lost'); } } catch (x) {} }; });
      S.rec.start(SLICE_MS);
      S.segStart = Date.now(); S.phase = 'recording';
      listen(S.stream);
      note(S.fallback ? 'fallback' : '');
      changed();
    }), function (err) {
      S.phase = 'idle'; S.problem = problemFrom(err); if (S.problem === 'denied') S.perm = 'denied';
      note(S.problem); changed();
    });
  }
  function pause() {
    if (S.phase !== 'recording') return;
    try { S.rec.pause(); } catch (e) {}
    S.elapsed += Date.now() - S.segStart;
    S.phase = 'paused'; S.graceUntil = Date.now() + GRACE_MS;
    clearTimeout(S.graceTimer);
    S.graceTimer = setTimeout(safe(function () { finish(); }), GRACE_MS);
    changed();
  }
  function resume() {
    if (S.phase !== 'paused') return;
    clearTimeout(S.graceTimer);
    try { S.rec.resume(); } catch (e) {}
    S.segStart = Date.now(); S.phase = 'recording';
    changed();
  }
  // stop and save. sync: the page is closing, save what has arrived without waiting for the last couple of seconds
  function finish(sync) {
    if (S.phase !== 'recording' && S.phase !== 'paused') return;
    clearTimeout(S.graceTimer);
    if (S.phase === 'recording') S.elapsed += Date.now() - S.segStart;
    S.phase = 'idle';
    var rec = S.rec, sid = S.sid, ms = S.elapsed, date = S.date, ext = S.ext, mime = S.mime;
    S.rec = null;
    var done = function () {
      var chunks = S.chunks; S.chunks = [];
      closeMic();
      if (ms < MIN_MS) { forget(sid); note('short'); changed(); return; }
      var blob = new Blob(chunks, { type: mime || 'audio/mp4' });
      var name = date + ' Sermon' + (sync ? ' before Control closed' : '') + ext;
      download(blob, name);
      S.lastBlob = blob; S.lastName = name;
      if (!sync) forget(sid);   // closing: leave the copy so the next Control can save it if this download never finished
      note('saved', name);
      changed();
    };
    if (sync || !rec || rec.state === 'inactive') { try { if (rec && rec.state !== 'inactive') rec.stop(); } catch (e) {} done(); return; }
    rec.onstop = function () { try { done(); } catch (e) {} };
    try { rec.stop(); } catch (e) { done(); }
  }
  function download(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 10 * 60 * 1000);
  }

  // ── what Control calls ──
  // Control reopens on its last slide. If that is the sermon, recording waits for a click: going to the
  // sermon from another item starts it, and so does the "Record now" button (for a mid-sermon reopen).
  // Control draws the same slide again for many reasons (the service loads a second time, a save lands, the phone
  // remote says where it is). Only a move to a different item counts, so a redraw never starts the recorder.
  var firstFollow = true, lastKey = null;
  function keyOf(item) { return item ? String(item.type || '') + '|' + String(item.title || item.slug || item.id || '') : ''; }
  var follow = safe(function (item) {
    S.want = !!(item && item.type === 'sermon');
    var key = keyOf(item), same = key === lastKey;
    lastKey = key;
    if (firstFollow) {
      firstFollow = false;
      if (S.want && S.phase === 'idle') { note('waiting'); return; }
    }
    if (same) return;
    if (S.want) {
      if (noteKind === 'waiting') note('');
      if (S.phase === 'paused') resume();
      else if (S.phase === 'idle') start();
    } else if (S.phase === 'recording') pause();
  });
  // the start strip button: ask Chrome once, before the service, so the prompt never lands mid-sermon
  var allow = safe(function () {
    openMic().then(function (m) {
      m.stream.getTracks().forEach(function (t) { t.stop(); });
      S.perm = 'granted'; S.problem = ''; S.device = m.label; S.fallback = m.fallback;
      note(m.fallback ? 'fallback-ready' : 'ready');
      changed();
    }, function (err) { S.problem = problemFrom(err); if (S.problem === 'denied') S.perm = 'denied'; note(S.problem); changed(); });
  });
  function startDone(items) {
    var has = (items || []).some(function (s) { return s && s.type === 'sermon'; });
    return !has || S.perm === 'granted';
  }

  // ── on screen: a pill in the header and one note at a time under it ──
  var pill, noteEl, noteKind = '';
  function build() {
    var css = document.createElement('style');
    css.textContent =
      '#rec-pill{display:none;align-items:center;gap:8px;font-size:12.5px;font-weight:600;color:#ececed;background:rgba(217,83,79,0.14);border:1px solid rgba(217,83,79,0.55);border-radius:999px;padding:5px 12px;white-space:nowrap;font-variant-numeric:tabular-nums}' +
      '#rec-pill.on{display:inline-flex}' +
      '#rec-pill .rd{width:9px;height:9px;border-radius:50%;background:#d9534f;box-shadow:0 0 0 0 rgba(217,83,79,0.6);animation:recPulse 1.6s infinite}' +
      '#rec-pill.paused{background:rgba(216,166,87,0.12);border-color:rgba(216,166,87,0.5)}' +
      '#rec-pill.paused .rd{background:#d8a657;animation:none}' +
      '#rec-pill.opening .rd{background:#9a9a9e;animation:none}' +
      '#rec-pill .q{color:#d8a657;font-weight:500}' +
      '#rec-pill button{font:inherit;font-size:12px;font-weight:600;color:#ececed;background:#232327;border:1px solid rgba(240,213,133,0.55);border-radius:999px;padding:3px 10px;cursor:pointer}' +
      '@keyframes recPulse{0%{box-shadow:0 0 0 0 rgba(217,83,79,0.6)}70%{box-shadow:0 0 0 7px rgba(217,83,79,0)}100%{box-shadow:0 0 0 0 rgba(217,83,79,0)}}' +
      '@media (prefers-reduced-motion: reduce){#rec-pill .rd{animation:none}}' +
      '#rec-note{display:none;position:fixed;left:16px;bottom:calc(var(--footer-h,62px) + 12px);width:360px;max-width:calc(100vw - 32px);z-index:130;background:#141416;border:1px solid #2a2a2e;border-left:3px solid #d8a657;border-radius:10px;padding:14px 16px;font:14px/1.5 Inter,-apple-system,sans-serif;color:#ececed;box-shadow:0 10px 30px rgba(0,0,0,.5)}' +
      '#rec-note.on{display:block}#rec-note.good{border-left-color:#7bb37e}#rec-note.bad{border-left-color:#d9534f}' +
      '#rec-note .row{display:flex;gap:8px;margin-top:10px;justify-content:flex-end}' +
      '#rec-note button{font:inherit;font-size:13px;font-weight:600;color:#ececed;background:#232327;border:1px solid #2a2a2e;border-radius:8px;padding:7px 14px;cursor:pointer;min-height:36px}' +
      '#rec-note button.main{background:#1c1c1e;color:#fff;border-color:rgba(240,213,133,0.6)}';
    document.head.appendChild(css);
    pill = document.createElement('span'); pill.id = 'rec-pill'; pill.setAttribute('aria-live', 'polite');
    var header = document.getElementById('header'), spacer = header && header.querySelector('.header-spacer');
    if (spacer && spacer.nextSibling) header.insertBefore(pill, spacer.nextSibling); else if (header) header.appendChild(pill); else document.body.appendChild(pill);
    noteEl = document.createElement('div'); noteEl.id = 'rec-note'; noteEl.setAttribute('role', 'status');
    document.body.appendChild(noteEl);
  }
  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  // the pill is built once and only its words change, so the Save now button never moves under a click
  var pillText, pillQuiet, pillBtn;
  function paint() {
    if (!pill) return;
    if (!pillText) {
      pill.innerHTML = '<span class="rd"></span><span class="t"></span><span class="q"></span><button type="button">Save now</button>';
      pillText = pill.querySelector('.t'); pillQuiet = pill.querySelector('.q'); pillBtn = pill.querySelector('button');
      pillBtn.onclick = safe(function () { finish(); });
    }
    var p = S.phase;
    pill.className = p === 'recording' ? 'on' : p === 'paused' ? 'on paused' : p === 'opening' ? 'on opening' : '';
    pillBtn.style.display = p === 'paused' ? '' : 'none';
    pillQuiet.textContent = p === 'recording' && S.quiet ? 'No sound from the mic' : '';
    pill.title = S.device ? 'Recording from ' + S.device : '';
    if (p === 'recording') pillText.textContent = 'Recording sermon ' + clock(S.elapsed + (Date.now() - S.segStart));
    else if (p === 'paused') pillText.textContent = 'Sermon paused. Saves in ' + clock(S.graceUntil - Date.now());
    else if (p === 'opening') pillText.textContent = 'Starting the sermon recording';
    else pillText.textContent = '';
  }
  var NOTES = {
    ready: ['good', function () { return 'The sermon recorder is ready' + (S.device ? ' and will use ' + esc(S.device) : '') + '. It starts by itself when the sermon comes up.'; }],
    'fallback-ready': ['', function () { return 'The Lark receiver was not found so the recorder would use ' + (S.device ? esc(S.device) : 'the computer microphone') + '. Plug the receiver into the computer and click the button again.'; }],
    fallback: ['', function () { return 'The Lark receiver was not found so the sermon is recording from ' + (S.device ? esc(S.device) : 'the computer microphone') + '. Record it on the iPad with Voice Memos too.'; }],
    nomic: ['bad', function () { return 'No microphone was found so the sermon is not recording. Record it on the iPad with Voice Memos instead.'; }],
    denied: ['bad', function () { return 'Chrome is blocked from the microphone so the sermon is not recording. Record it on the iPad with Voice Memos instead. To fix it for next time click the icon left of the web address and turn on Microphone.'; }],
    error: ['bad', function () { return 'The sermon recorder stopped working. The service is fine. Record the sermon on the iPad with Voice Memos.'; }],
    lost: ['bad', function () { return 'The microphone went away so the recording was saved as it was. Record the rest on the iPad with Voice Memos.'; }],
    short: ['', function () { return 'The sermon was up for only a few seconds so nothing was saved.'; }],
    saved: ['good', function (name) { return 'The sermon was saved to Downloads as <b>' + esc(name) + '</b>. Give it a quick listen and then put it in Ready to post.'; }],
    waiting: ['', function () { return 'Control opened on the sermon so it is not recording yet. Click Record now if the sermon is going on. Otherwise click the first item and it records by itself when the sermon comes up.'; }],
    recovered: ['', function (name) { return 'A sermon recording was not saved before Control closed. It is saved now in Downloads as <b>' + esc(name) + '</b>.'; }]
  };
  var pendingWaiting = false;
  function note(kind, arg) {
    if (!noteEl) { if (kind === 'waiting') pendingWaiting = true; return; }
    noteKind = kind || '';
    var n = NOTES[kind];
    if (!n) { noteEl.className = ''; noteEl.innerHTML = ''; return; }
    noteEl.className = 'on ' + n[0];
    noteEl.innerHTML = '<div>' + n[1](arg) + '</div><div class="row">' +
      (kind === 'saved' ? '<button type="button" id="rec-again">Save it again</button>' : '') +
      (kind === 'waiting' ? '<button type="button" id="rec-now">Record now</button>' : '') +
      '<button type="button" class="main" id="rec-ok">OK</button></div>';
    document.getElementById('rec-ok').onclick = function () { note(''); };
    var now = document.getElementById('rec-now');
    if (now) now.onclick = safe(function () { note(''); if (S.want && S.phase === 'idle') start(); });
    var again = document.getElementById('rec-again');
    if (again) again.onclick = safe(function () { if (S.lastBlob) download(S.lastBlob, S.lastName); });
    if (kind === 'ready' || kind === 'short') setTimeout(function () { if (noteKind === kind) note(''); }, 8000);
  }

  // ── the clock and the quiet check ──
  setInterval(safe(function () {
    if (S.phase === 'recording') {
      var l = level();
      if (l >= 0 && l < 0.002) { if (!S.quietSince) S.quietSince = Date.now(); }
      else S.quietSince = 0;
      S.quiet = !!S.quietSince && Date.now() - S.quietSince > SILENT_MS;
    }
    if (S.phase === 'recording' || S.phase === 'paused') paint();
  }), 1000);

  // closing or refreshing Control mid-sermon: save what there is now. The copy in IndexedDB covers a download
  // Chrome never finished.
  window.addEventListener('pagehide', function () { try { finish(true); } catch (e) {} });

  function boot() {
    try {
      build();
      if (pendingWaiting && S.phase === 'idle' && S.want) note('waiting');
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'microphone' }).then(function (p) {
          S.perm = p.state; changed();
          p.onchange = function () { S.perm = p.state; changed(); };
        }).catch(function () {});
      }
      recover();
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.SermonRec = {
    follow: follow, allow: allow, startDone: startDone,
    onChange: function (fn) { listeners.push(fn); },
    state: function () { return { phase: S.phase, perm: S.perm, device: S.device, fallback: S.fallback, problem: S.problem, ms: S.phase === 'recording' ? S.elapsed + Date.now() - S.segStart : S.elapsed, chunks: S.chunks.length, last: S.lastName }; },
    _grace: function (ms) { GRACE_MS = ms; }, _min: function (ms) { MIN_MS = ms; }, _recover: function () { recover(); }   // for testing only
  };
})();
