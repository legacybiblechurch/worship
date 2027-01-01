/**
 * LBCSheet — the one shared module behind Studio, Control and Display.
 *
 *   library()        the song library (js/songs-data.js)
 *   loadSongs(cb)    this Sunday's songs, in order, with lyrics + video
 *   buildSlides()    lyrics blocks -> congregation-sized slides (ONE implementation,
 *                    so what Studio previews is exactly what the TV shows)
 *   searchLibrary()  fuzzy title search for the "add a song" box
 *   textToBlocks / blocksToText   the plain-text lyric editor format
 *
 * Sunday morning depends on nothing outside this site: no Google, no API.
 * (The file keeps its old name so no page has to change its <script> tag.)
 */
(function (global) {
  'use strict';

  var live = { songs: null };
  // The church's own facts (name, repository, room code, CCLI numbers and so on) live in js/church.js, the one place
  // they are written. A page kept in a browser's memory from before that file existed has no tag for it, so it is
  // fetched here once. Nothing below may break if it still is not there.
  var C = global.CHURCH;
  if (!C) {
    try {
      var me = document.currentScript, rq = new XMLHttpRequest();
      rq.open('GET', new URL('church.js', me.src).href, false); rq.send();
      if (rq.status === 200) { new Function(rq.responseText)(); C = global.CHURCH; }
    } catch (e) {}
  }
  C = C || {};
  // The church's CCLI licenses. STRICT RULE: the last slide of every song carries this line on the TV and the stream,
  // whatever the occasion. The numbers are written in js/church.js only.
  var CCLI = C.ccli || { license: '', streaming: '' };
  var CCLI_LINE = 'CCLI License #' + CCLI.license + '  \u00b7  CCLI Streaming License #' + CCLI.streaming;
  // songs-data.js declares LEGACY_SONGS with `const`, so it is NOT a property of
  // window. Every reader has to fall back to the bare identifier.
  function library() {
    if (live.songs) return live.songs;          // a save that arrived while this page was open (see "live data" below)
    if (typeof global.LEGACY_SONGS !== 'undefined') return global.LEGACY_SONGS;
    if (typeof LEGACY_SONGS !== 'undefined') return LEGACY_SONGS;
    return {};
  }
  function setlist() {
    return Array.isArray(global.WORSHIP_SETLIST) ? global.WORSHIP_SETLIST.slice() : [];
  }

  // ─────────────────────────────────────────── titles, slugs, search

  function slugify(s) {
    return String(s || '').toLowerCase().normalize('NFKD')
      .replace(/&rsquo;|&#39;|&apos;|['’]/g, '').replace(/&amp;|&/g, 'and')
      .replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function normTitle(s) {
    return String(s || '').toLowerCase().replace(/&[a-z]+;/g, ' ').replace(/[^a-z0-9 ]/g, '')
      .replace(/\s+/g, ' ').trim();
  }
  function decodeEntities(s) {
    return String(s || '').replace(/&rsquo;|&#39;|&apos;/g, "'").replace(/&amp;/g, '&')
      .replace(/&ldquo;|&rdquo;/g, '"').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–');
  }
  function titleOf(slug) {
    var L = library();
    return decodeEntities((L[slug] && L[slug].title) || slug);
  }

  // exact slug -> exact title -> prefix / contains -> slugified guess
  function resolveSlug(text) {
    var L = library(), guess = slugify(text);
    if (L[guess]) return guess;
    var q = normTitle(text), best = null;
    for (var slug in L) {
      var t = normTitle(L[slug].title || slug);
      if (t === q) return slug;
      if (q && (t.indexOf(q) === 0 || t.indexOf(' ' + q) !== -1 || q.indexOf(t) === 0)) {
        if (!best || t.length < normTitle(L[best].title || best).length) best = slug;
      }
    }
    return best || guess;
  }

  // Ranked matches for a partial title. Word-prefix matches first, then
  // contains, then a loose "all the typed letters appear in order" match that
  // survives a misspelling or two.
  function searchLibrary(query, limit) {
    var L = library(), titles = {};
    for (var slug in L) titles[slug] = L[slug].title || slug;
    return searchTitles(query, titles, limit);
  }
  // score a query against any slug -> title map (the library, or songs found ahead of time)
  function searchTitles(query, titles, limit) {
    var q = normTitle(query), out = [];
    limit = limit || 8;
    if (!q) return [];
    var qWords = q.split(' ');
    for (var slug in titles) {
      var t = normTitle(titles[slug] || slug), score = 0;
      if (t === q) score = 100;
      else if (t.indexOf(q) === 0) score = 90;
      else if (qWords.every(function (w) { return t.split(' ').some(function (tw) { return tw.indexOf(w) === 0; }); })) score = 80;
      else if (t.indexOf(q) !== -1) score = 70;
      else if (subsequence(q.replace(/ /g, ''), t.replace(/ /g, ''))) score = 30;
      if (score) out.push({ slug: slug, title: titles[slug] || slug, score: score - t.length / 200 });
    }
    return out.sort(function (a, b) { return b.score - a.score; }).slice(0, limit);
  }
  function subsequence(needle, hay) {
    var i = 0;
    for (var j = 0; j < hay.length && i < needle.length; j++) if (hay[j] === needle[i]) i++;
    return i === needle.length && needle.length >= 4;
  }

  function videoId(url) {
    var s = String(url || '').trim();
    var m = s.match(/(?:v=|\/shorts\/|youtu\.be\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{11}$/.test(s) ? s : '';
  }

  // ─────────────────────────────────────────── this Sunday

  // resolve([{ slug, title, lyrics:[{label,lines}]|null, youtube, ready }])
  // Order is the setlist order. A song that has somehow lost its lyrics still
  // appears (ready:false) so the operator sees the gap instead of a missing song.
  function loadSongs(resolve) {
    var L = library();
    // always async, even though the data is local: callers set up their page
    // after calling this, and a synchronous callback would run before that
    setTimeout(function () { resolve(build()); }, 0);
    function build() { return setlist().map(function (s) {
      var d = L[s];
      var ok = !!(d && d.lyrics && d.lyrics.length);
      return {
        slug: s,
        title: titleOf(s),
        lyrics: ok ? d.lyrics : null,
        youtube: (d && d.youtube && videoId(d.youtube)) ? d.youtube : '',
        ready: ok
      };
    }); }
  }

  // ─────────────────────────────────────────── slides

  // A line the drafting step left too long is split at a natural break -
  // comma first, then a conjunction - never leaving a 1-2 word orphan.
  // Same words, never reordered or dropped.
  var BREAKS = [' and ', ' so ', ' but ', ' yet ', ' where ', ' when ', ' while ',
                ' though ', ' for ', ' to ', ' O '];
  function words(s) { return String(s).trim().split(/\s+/).filter(Boolean).length; }
  function splitLine(line, limit) {
    limit = limit || 48;
    line = String(line);
    if (line.length <= limit || words(line) <= 6) return [line];
    var mid = line.length / 2, best = -1, bestD = 1e9, m, re, at, d;
    re = /[,;:]\s+/g;
    while ((m = re.exec(line))) {
      at = m.index + 1;
      d = Math.abs(at - mid);
      if (words(line.slice(0, at)) >= 3 && words(line.slice(at)) >= 3 && d < bestD) { bestD = d; best = at; }
    }
    if (best < 0) {
      for (var bi = 0; bi < BREAKS.length; bi++) {
        var from = 4, low = line.toLowerCase();
        while ((at = low.indexOf(BREAKS[bi], from)) !== -1) {
          from = at + 1;
          if (words(line.slice(0, at)) < 3 || words(line.slice(at)) < 3) continue;
          d = Math.abs(at - mid);
          if (d < bestD) { bestD = d; best = at; }
        }
      }
    }
    if (best < 0) return [line];
    return splitLine(line.slice(0, best).replace(/[,;:]\s*$/, '').trim(), limit)
      .concat(splitLine(line.slice(best).replace(/^[,;:]\s*/, '').trim(), limit));
  }
  function tidyBlocks(blocks) {
    return (blocks || []).map(function (bl) {
      var out = [];
      (bl.lines || []).forEach(function (l) {
        if (String(l).trim()) out = out.concat(splitLine(String(l).trim()));
      });
      return { label: bl.label || '', lines: out };
    });
  }

  // How many lines fit comfortably depends on how long they are: hymn stanzas
  // (short lines) take four, contemporary songs (long lines) take two.
  function perSlide(lines) {
    var avg = lines.join(' ').length / Math.max(lines.length, 1);
    return avg > 38 ? 2 : avg > 27 ? 3 : 4;
  }

  // Split a block of N lines into the fewest slides that respect the cap, sized
  // as evenly as possible - so 5 lines become 3 + 2, never 4 + a lonely 1.
  function chunkEven(lines, cap) {
    var n = lines.length;
    if (n <= cap) return [lines];
    var count = Math.ceil(n / cap);
    // a slide one line over the cap beats a slide with a single orphaned line
    while (count > 1 && Math.floor(n / count) < 2) count--;
    var base = Math.floor(n / count), extra = n % count, out = [], i = 0;
    for (var k = 0; k < count; k++) {
      var size = base + (k < extra ? 1 : 0);
      out.push(lines.slice(i, i + size));
      i += size;
    }
    return out;
  }

  // lyrics blocks -> [{ label, lines }] slides. The single source of truth.
  function buildSlides(lyrics) {
    var slides = [];
    tidyBlocks(lyrics).forEach(function (block) {
      if (!block.lines.length) return;
      chunkEven(block.lines, perSlide(block.lines)).forEach(function (chunk) {
        slides.push({ label: block.label, lines: chunk });
      });
    });
    return slides;
  }

  // Words kept from week to week (the Lord's Table). When the lines are long they are a passage, not a song:
  // every line stays whole (a verse is never cut in two) and a slide carries as many as read comfortably,
  // shared out evenly, so there is far less clicking. Short lines are still laid out like a song.
  // A blank line in the Studio always starts a new slide.
  var WORDS_CAP = 320, WORDS_LINES = 3;
  function packEven(lines, cap, maxLines) {
    var count = 0, c = 0, n = 0;
    lines.forEach(function (l) { if (n && (c + l.length > cap || n >= maxLines)) { count++; c = 0; n = 0; } c += l.length; n++; });
    if (n) count++;
    if (count <= 1) return [lines];
    var total = lines.reduce(function (a, l) { return a + l.length; }, 0), out = [], cur = [], curC = 0, cum = 0, k = 1;
    lines.forEach(function (l) {
      var share = total * k / count;
      var full = cur.length && (curC + l.length > cap || cur.length >= maxLines);
      var even = cur.length && k < count && Math.abs(cum - share) <= Math.abs(cum + l.length - share);
      if (full || even) { out.push(cur); cur = []; curC = 0; k++; }
      cur.push(l); curC += l.length; cum += l.length;
    });
    if (cur.length) out.push(cur);
    return out;
  }
  function buildWordsSlides(lyrics) {
    var slides = [];
    (lyrics || []).forEach(function (bl) {
      // [a] [s] and the like are footnote marks that come along when a passage is copied from a Bible website
      var lines = (bl.lines || []).map(function (l) { return String(l).replace(/\[[a-z]{1,2}\]\s*/g, '').replace(/\s+/g, ' ').trim(); }).filter(Boolean);
      if (!lines.length) return;
      var longest = Math.max.apply(null, lines.map(function (l) { return l.length; }));
      if (longest <= 70) { buildSlides([{ label: bl.label || '', lines: lines }]).forEach(function (sl) { slides.push(sl); }); return; }
      packEven(lines, WORDS_CAP, WORDS_LINES).forEach(function (chunk) {
        var a = (chunk[0].match(/^(\d+)\s/) || [])[1], b = (chunk[chunk.length - 1].match(/^(\d+)\s/) || [])[1];
        slides.push({ label: bl.label || (a ? 'v. ' + (a === b ? a : a + '-' + b) : ''), lines: chunk, prose: true });
      });
    });
    return slides;
  }

  // ─────────────────────────────────────────── the editor's plain-text format
  // A blank line starts a new slide. A line in [brackets] on its own names the
  // section (shown on Control only, never on the TV).

  function blocksToText(lyrics) {
    return (lyrics || []).map(function (b) {
      return (b.label ? '[' + b.label + ']\n' : '') + (b.lines || []).join('\n');
    }).join('\n\n');
  }
  function textToBlocks(text) {
    return String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map(function (chunk) {
      var lines = chunk.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      if (!lines.length) return null;
      var label = '', m = lines[0].match(/^\[(.*)\]$/);
      if (m) { label = m[1].trim(); lines = lines.slice(1); }
      if (!lines.length) return null;
      return { label: label, lines: lines };
    }).filter(Boolean);
  }

  // ─────────────────────────────────────────── the order of service
  // js/worship-service.js (written by the Studio) holds the whole Sunday in
  // order: songs, readings, the sermon, the Lord's Table, videos, the logo.
  // An older set that only has songs (WORSHIP_SETLIST) still works.
  function service() {
    if (Array.isArray(global.WORSHIP_SERVICE)) return global.WORSHIP_SERVICE.map(function (it) { return JSON.parse(JSON.stringify(it)); });
    return setlist().map(function (s) { return { type: 'song', slug: s }; });
  }
  // words written once and kept (the Lord's Table…), published alongside the service
  function saved() { return global.WORSHIP_SAVED && typeof global.WORSHIP_SAVED === 'object' ? global.WORSHIP_SAVED : {}; }

  var TYPE_NAMES = { song: 'Song', scripture: 'Reading', sermon: 'Sermon', words: 'Words', video: 'Video', logo: 'Logo', prayer: 'Prayer', picture: 'Picture', codes: 'TV', memory: 'Memory' };
  function itemTitle(it) {
    switch (it.type) {
      case 'song': return titleOf(it.slug);
      case 'scripture': return it.ref || 'Scripture reading';
      case 'memory': return it.ref || 'Memory Passage';
      case 'sermon': return it.title || 'Sermon';
      case 'words': var w = saved()[it.id]; return (w && w.title) || it.id || 'Words';
      case 'video': return it.title || 'Video';
      case 'logo': return it.title || 'Logo';
      case 'picture': return it.title || 'Picture';
      case 'prayer': return 'Closing Prayer' + (it.who ? ' · ' + it.who : '');
    }
    return it.type || '';
  }

  // verses -> slides: a few verses per slide, numbered, long verses split at
  // natural breaks like lyrics. The reference and version become the small
  // gold line above the words, so the congregation always knows where it is.
  function buildScriptureSlides(it) {
    var verses = (it.verses || []).filter(function (v) { return v && String(v.text || '').trim(); });
    if (!verses.length) return [];
    var ref = String(it.ref || '').trim(), base = ref.replace(/:\s*[\d\s,–-]+$/, '').trim();
    // "Romans 11:33-12:8": the book and the chapter it starts in. The verse numbers start over at 12:1, and that
    // is how a new chapter is noticed. Without this every slide was named "Romans 11:33-12:35-36".
    var bm = /^(.*?)(\d+)\s*:/.exec(ref) || (/\d\s*[-–]\s*\d/.test(ref) ? null : /^(.*?)(\d+)\s*$/.exec(ref));
    var book = bm ? bm[1].trim() : '', chap = bm ? +bm[2] : 0, prevN = 0;
    var slides = [], cur = [], nums = [], chaps = [], chars = 0;
    function flush() {
      if (!cur.length) return;
      var a = nums[0], b = nums[nums.length - 1], ca = chaps[0], cb = chaps[chaps.length - 1];
      var range = a === b && ca === cb ? String(a) : ca === cb ? a + '-' + b : ca + ':' + a + '-' + cb + ':' + b;
      var one = !bm && /\d\s*[-–]\s*\d/.test(ref) ? ref.replace(/\s*\d+\s*[-–]\s*\d+\s*$/, '') : '';      // a one-chapter book: "Jude 3-5" -> "Jude 3"
      var where = !base ? 'v. ' + range : one ? one + ' ' + range : !bm ? base + ':' + range : ca === cb ? book + ' ' + ca + ':' + range : book + ' ' + range;
      slides.push({ label: 'v. ' + range, kicker: where + (it.version ? ' · ' + it.version : ''), lines: cur, prose: true });
      cur = []; nums = []; chaps = []; chars = 0;
    }
    // one line per verse, whole. The screen wraps it as a paragraph (left-aligned,
    // measured column) instead of us guessing where the breaks go.
    verses.forEach(function (v) {
      var txt = String(v.text).replace(/\s+/g, ' ').trim();
      if (cur.length && (chars + txt.length > 210 || cur.length >= 2)) flush();
      if (bm && prevN && +v.n < prevN) { chap++; flush(); }      // the numbers started over: next chapter, on its own slide
      prevN = +v.n;
      cur.push(v.n + ' ' + txt); nums.push(v.n); chaps.push(chap); chars += txt.length;
    });
    flush();
    // a plain card first, for while the reader walks up: Scripture Reading, the passage, the name
    var who = it.who && String(it.who).trim();
    slides.unshift({ label: 'Title', title: true, kicker: 'Scripture Reading', lines: [String(it.ref || '').trim() || 'Scripture Reading'].concat(who ? [who] : []) });
    return slides;
  }
  // ── THE WEEKLY MEMORY PASSAGE. The team sets it in the church app, which fetches the words from the NASB 1995
  // (https://<app>/api/memory/current). The Studio copies it into the order of service as
  //   {type:'memory', id, ref, text, week, version, copyright, fums}
  // and nothing on Sunday fetches anything. It is only ever the NASB 1995: never another translation in its place.
  // A passage set for a different Sunday than the service, or with no words, has no slide at all.
  var MEMORY_URL = 'https://' + (C.app || 'app.legacybiblechurch.com') + '/api/memory/current';
  function memoryVersionOk(v) { return /^NASB\s?1995$/i.test(String(v || '').trim()); }
  function memoryOk(it, sunday) {
    return !!(it && it.type === 'memory' && String(it.text || '').trim() && memoryVersionOk(it.version) && (!sunday || it.week === sunday));
  }
  // the words as the app gives them: no verse numbers, a new line where the Bible starts one, a blank line between
  // chapters. They are shown like the reading (left-aligned paragraphs). A slide holds about as much as a reading
  // slide does; a long line is split between sentences, and a new chapter starts a new slide.
  var MEM_CAP = 230, MEM_LINES = 4;
  function memPieces(line) {
    if (line.length <= MEM_CAP) return [line];
    var parts = line.match(/[^.;:?!]+[.;:?!]+[\u2019'"\u201d)]*\s*|[^.;:?!]+$/g) || [line], out = [];
    parts.forEach(function (p) {
      p = p.trim(); if (!p) return;
      while (p.length > MEM_CAP) {                       // one very long sentence: at a comma, or else between words
        var cut = p.lastIndexOf(', ', MEM_CAP); if (cut < MEM_CAP / 2) cut = p.lastIndexOf(' ', MEM_CAP); if (cut < 1) cut = MEM_CAP;
        out.push(p.slice(0, cut + 1).trim()); p = p.slice(cut + 1).trim();
      }
      if (p) out.push(p);
    });
    return out;
  }
  function buildMemorySlides(it) {
    var text = String(it.text || '').replace(/\r/g, '').trim();
    if (!text) return [];
    var ref = String(it.ref || '').trim(), ver = String(it.version || '').trim();
    var kicker = (ref || 'Memory Passage') + (ver ? ' \u00b7 ' + ver : '');
    var groups = [];
    text.split(/\n\s*\n/).forEach(function (chapter) {
      var cur = [], chars = 0;
      function flush() { if (cur.length) groups.push(cur); cur = []; chars = 0; }
      chapter.split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean).forEach(function (line) {
        memPieces(line).forEach(function (piece, k) {
          if (cur.length && (chars + piece.length > MEM_CAP || (k === 0 && cur.length >= MEM_LINES))) flush();
          // the rest of a split line stays one paragraph with its start when they share a slide
          if (k > 0 && cur.length) cur[cur.length - 1] += ' ' + piece; else cur.push(piece);
          chars += piece.length;
        });
      });
      flush();
    });
    // a line that starts with a number would be read as a verse number on the screen: a word joiner keeps it words
    var slides = groups.map(function (lines, i) {
      return { label: groups.length > 1 ? 'Part ' + (i + 1) : 'Passage', kicker: kicker, prose: true,
               lines: lines.map(function (l) { return /^\d+\s/.test(l) ? '\u2060' + l : l; }) };
    });
    slides.unshift({ label: 'Title', title: true, kicker: 'Memory Passage', lines: [ref || 'Memory Passage'] });
    return slides;
  }

  // sermon -> a title slide, then one slide per point, the title riding above each
  // a point may hold several lines (a heading and its verse); they stay on one slide
  function buildSermonSlides(it) {
    var slides = [{ label: 'Title', title: true, kicker: it.passage || 'Sermon', lines: [it.title || 'Sermon'].concat(it.who && String(it.who).trim() ? [String(it.who).trim()] : []) }];
    if (it.thesis && String(it.thesis).trim()) slides.push({ label: 'So that', kicker: 'So that', lines: [String(it.thesis).trim()], rich: true });
    var num = '', name = 'Intro';
    (it.points || []).forEach(function (p, i) {
      var ls = String(p).split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      if (!ls.length) return;
      var m;
      if ((m = ls[0].match(/^(\d+)[.)]/))) { num = m[1]; name = 'Point ' + num; }
      else if (num && (m = ls[0].match(/^([a-h])[.)]\s/i))) { name = 'Point ' + num + m[1].toLowerCase(); }
      else if (num) { name = 'Point ' + num + ' · verse'; }
      slides.push({ label: name, pointName: name, kicker: it.title || '', lines: ls, rich: true });   // whole lines; the screen wraps them evenly
    });
    return slides;
  }

  // the first slide of every song: its name, and who wrote it when the Studio knows.
  // No writer typed in means no writer shown. Nothing is guessed.
  function songTitleSlide(slug, d) {
    var by = d && d.writer ? String(d.writer).trim() : '';
    return { label: 'Title', title: true, kicker: by ? 'Written by ' + by : '', lines: [titleOf(slug)] };
  }

  // WAITS. The person preparing Sunday marks a slide after which the band plays on with no words, so nobody
  // presses Next into an instrumental. A wait remembers its slide's number and that slide's last line: if the words
  // are edited later it follows its line, and if the line is gone the wait is dropped. `until` is the moment in the
  // recording the singing comes back (seconds), when the person stamped one. Nothing here is worked out by a machine.
  function lastLine(sl) { return sl && sl.lines && sl.lines.length ? String(sl.lines[sl.lines.length - 1]) : ''; }
  function resolveWait(slides, w) {
    if (!w) return -1;
    var i = +w.slide, k;
    if (slides[i] && lastLine(slides[i]) === w.text) return i;
    for (k = 0; k < slides.length; k++) if (lastLine(slides[k]) === w.text) return k;
    return -1;
  }
  function applyWaits(slides, waits) {
    (waits || []).forEach(function (w) {
      var i = resolveWait(slides, w); if (i < 0) return;
      slides[i].wait = true;
      slides[i].waitUntil = (typeof w.until === 'number' && w.until > 0) ? w.until : null;
      slides[i].waitFrom = (typeof w.from === 'number' && w.from >= 0) ? w.from : null;
    });
  }

  // one item of the service, with its slides. The ONE place every page agrees on
  // what a reading, a sermon point or a video cue looks like.
  function buildItem(it) {
    var out = { type: it.type, title: itemTitle(it), ready: true, youtube: '', slides: [] };
    if (it.type === 'song') {
      var d = library()[it.slug];
      out.slug = it.slug;
      out.ready = !!(d && d.lyrics && d.lyrics.length);
      out.youtube = (d && d.youtube && videoId(d.youtube)) ? d.youtube : '';
      out.slides = out.ready ? [songTitleSlide(it.slug, d)].concat(buildSlides(d.lyrics)) : [{ label: '', lines: ['No words yet. Open Studio to fix this song'] }];
      // the song for after the Closing Prayer is audio only: the TV stays on the church logo and Play is pressed
      // the moment the prayer ends. No title card, no words.
      if (!it.after && out.ready && it.waits && it.waits.length) applyWaits(out.slides, it.waits);
      // STRICT RULE (Quaid, 2026-12-18): the CCLI license line is on the LAST slide of EVERY song, every time, on the
      // TV and the stream. Never drop it. Only the audio-only After Prayer Song, which shows the logo and no words,
      // has no song slide to carry it.
      if (out.ready && !it.after && out.slides.length) out.slides[out.slides.length - 1].credit = CCLI_LINE;
      if (it.after) {
        out.after = true; out.ready = !!out.youtube;
        out.start = Math.max(0, Math.round(+it.start || 0));               // seconds into the recording where it begins: a slow opening is skipped
        out.songTitle = out.title; out.title = 'After Prayer Song';        // Run Sunday lists it by what it is for, not by the song
        out.slides = [{ label: 'After Prayer Song', lines: [], logo: true, cue: out.ready ? 'Press Play the moment the prayer ends' : 'No recording yet. Open Studio' }];
      }
    } else if (it.type === 'scripture') {
      out.slides = buildScriptureSlides(it);
      out.ready = out.slides.length > 0;
      if (!out.ready) out.slides = [{ label: '', kicker: it.ref || '', lines: ['No passage yet. Open Studio'] }];
    } else if (it.type === 'memory') {
      out.slides = buildMemorySlides(it);
      out.ready = memoryOk(it) && out.slides.length > 0;
      if (!out.ready) out.slides = [{ label: '', lines: ['No memory passage for this Sunday'] }];
    } else if (it.type === 'sermon') {
      out.slides = buildSermonSlides(it);
      out.ready = !!(it.title && String(it.title).trim());
    } else if (it.type === 'words') {
      var w = saved()[it.id];
      out.ready = !!(w && w.lyrics && w.lyrics.length);
      out.slides = out.ready ? buildWordsSlides(w.lyrics) : [{ label: '', lines: ['No words yet. Open Studio'] }];
    } else if (it.type === 'prayer') {
      out.ready = !!(it.who && String(it.who).trim());
      out.slides = [{ label: 'Closing Prayer', kicker: 'Closing Prayer', lines: [out.ready ? String(it.who).trim() : 'Who is praying? Open Studio'] }];
    } else if (it.type === 'picture') {
      // a picture put up in the Studio: a graph, a report, a map. A PDF is one slide per page. Each fills the TV.
      var pics = (it.pics || []).filter(Boolean), nm = it.title ? '“' + it.title + '”' : 'the picture';
      out.ready = pics.length > 0;
      out.slides = out.ready ? pics.map(function (p, i) {
        return { label: pics.length > 1 ? 'Page ' + (i + 1) : 'Picture', lines: [], pic: p, cue: 'The TV shows ' + nm + (pics.length > 1 ? ', page ' + (i + 1) + ' of ' + pics.length : '') };
      }) : [{ label: '', lines: ['No picture yet. Open Studio'] }];
    } else if (it.type === 'video') {
      out.slides = [{ label: 'Video', lines: [], logo: true, cue: 'Play “' + (it.title || 'the video') + '” on the TV' + (it.note ? '. ' + it.note : '') }];
    } else {
      out.slides = [{ label: 'Logo', lines: [], logo: true, cue: 'The TV shows the church logo' }];
    }
    return out;
  }
  // ── The QR screen. Before the service starts and after it ends the TV shows the church's QR codes instead of the
  // plain logo. It is its own screen, so the logo between songs and the sermon is untouched. Every page builds the
  // service through buildService(), so Run Sunday, the TV, the stream and the phone remote always count the same items.
  //   label  the words under the code            img  the code itself (images/, made once, see guide/index.html)
  var TV_CODES = Array.isArray(C.tvCodes) ? C.tvCodes : [];      // written in js/church.js
  function tvCodes() { return TV_CODES.slice(); }
  function codesItem(title) {
    return { type: 'codes', title: title, ready: true, slides: [{ label: 'QR codes', lines: [], qr: true, logo: true, cue: 'The TV shows the QR codes' }] };
  }
  function buildService() {
    // the memory passage counts only for the Sunday this service was set for. Otherwise it has no slide at all
    var day = typeof global.WORSHIP_FOR === 'string' ? global.WORSHIP_FOR : '';
    var items = service().filter(function (it) { return it.type !== 'memory' || memoryOk(it, day); }).map(buildItem);
    if (!items.length || !TV_CODES.length) return items;
    var last = items[items.length - 1];
    if (last.after && last.slides[0]) { last.slides[0].qr = true; last.slides[0].cue += '. The TV shows the QR codes'; }   // the After Prayer Song plays over the codes
    else items.push(codesItem('After the Service'));
    items.unshift(codesItem('Before the Service'));
    return items;
  }
  // the whole service, each item with its slides, in order (async like loadSongs)
  function loadService(resolve) {
    setTimeout(function () { resolve(buildService()); }, 0);
  }

  // the reading editor's plain-text format: one verse per line, its number first
  function versesToText(verses) {
    return (verses || []).map(function (v) { return v.n + ' ' + String(v.text || '').replace(/\s+/g, ' ').trim(); }).join('\n');
  }
  function textToVerses(text) {
    var n = 0, out = [];
    String(text || '').replace(/\r/g, '').split('\n').forEach(function (line) {
      var s = line.trim(); if (!s) return;
      var m = s.match(/^(\d+)[.:)]?\s+(.*)$/);
      if (m) { n = +m[1]; s = m[2]; } else n++;
      if (s) out.push({ n: n, text: s });
    });
    return out;
  }
  // a passage from bible-api.com: free, no key, public-domain texts (WEB, KJV).
  // Licensed texts (the NASB) come from API.Bible with the church's key, below.
  function fetchPassage(ref, translation) {
    var t = String(translation || 'web').toLowerCase();
    return fetch('https://bible-api.com/' + encodeURIComponent(String(ref).trim()) + '?translation=' + encodeURIComponent(t))
      .then(function (r) {
        if (!r.ok) throw new Error(r.status === 404 ? 'That reference was not found. Try it like “Psalm 24” or “John 3:16-21”.' : 'The Bible service did not answer (' + r.status + '). Try again in a moment.');
        return r.json();
      })
      .then(function (j) {
        return { ref: j.reference || ref, version: String(j.translation_id || t).toUpperCase(),
                 verses: (j.verses || []).map(function (v) { return { n: v.verse, text: String(v.text || '').replace(/\s+/g, ' ').trim() }; }) };
      });
  }

  // ── Scripture from API.Bible, for the texts bible-api.com cannot serve.
  // Needs the church's API.Bible key (the Studio keeps it in this browser only).
  // A reference like "Psalm 24" or "1 John 3:16-18" becomes a passage id like
  // PSA.24 or 1JN.3.16-1JN.3.18. Book names: the full name first, then the
  // short forms people type; matching ignores spaces, dots and case.
  var BIBLE_API = 'https://rest.api.bible/v1';
  var BOOKS = ('GEN genesis gen ge gn|EXO exodus exo ex exod|LEV leviticus lev le lv|NUM numbers num nu nm nb|DEU deuteronomy deut deu de dt|' +
    'JOS joshua josh jos jsh|JDG judges judg jdg jg jdgs|RUT ruth rut ru rth|1SA 1samuel 1sam 1sa 1sm|2SA 2samuel 2sam 2sa 2sm|' +
    '1KI 1kings 1kgs 1ki 1kin|2KI 2kings 2kgs 2ki 2kin|1CH 1chronicles 1chron 1chr 1ch|2CH 2chronicles 2chron 2chr 2ch|EZR ezra ezr|' +
    'NEH nehemiah neh ne|EST esther est es esth|JOB job jb|PSA psalms psalm ps psa pss psm pslm|PRO proverbs prov pro pr prv|' +
    'ECC ecclesiastes eccl ecc ec eccles qoh|SNG songofsolomon songofsongs song sos so canticles cant sng|ISA isaiah isa is|JER jeremiah jer je jr|' +
    'LAM lamentations lam la|EZK ezekiel ezek eze ezk|DAN daniel dan da dn|HOS hosea hos ho|JOL joel jol jl|AMO amos amo am|OBA obadiah obad oba ob|' +
    'JON jonah jon jnh|MIC micah mic mc|NAM nahum nah na nam|HAB habakkuk hab hb|ZEP zephaniah zeph zep zp|HAG haggai hag hg|' +
    'ZEC zechariah zech zec zc|MAL malachi mal ml|MAT matthew matt mat mt|MRK mark mrk mk mr|LUK luke luk lk|JHN john jhn jn joh|' +
    'ACT acts act ac|ROM romans rom ro rm|1CO 1corinthians 1cor 1co|2CO 2corinthians 2cor 2co|GAL galatians gal ga|EPH ephesians eph ep|' +
    'PHP philippians phil php philip pp|COL colossians col co|1TH 1thessalonians 1thess 1thes 1th|2TH 2thessalonians 2thess 2thes 2th|' +
    '1TI 1timothy 1tim 1ti|2TI 2timothy 2tim 2ti|TIT titus tit ti|PHM philemon philem phm phlm pm|HEB hebrews heb he|JAS james jas jm ja|' +
    '1PE 1peter 1pet 1pe 1pt|2PE 2peter 2pet 2pe 2pt|1JN 1john 1jn 1jhn 1jo|2JN 2john 2jn 2jhn 2jo|3JN 3john 3jn 3jhn 3jo|JUD jude jud jd|' +
    'REV revelation revelations rev re apocalypse').split('|').map(function (s) { var p = s.split(' '); return { id: p[0], names: p.slice(1) }; });
  function parseRef(ref) {
    var s = String(ref || '').trim().replace(/[–—]/g, '-')
      .replace(/^(first|1st|i)\s+/i, '1 ').replace(/^(second|2nd|ii)\s+/i, '2 ').replace(/^(third|3rd|iii)\s+/i, '3 ');
    var m = s.match(/^([1-3]?\s*[a-z][a-z .]*?)\s*(\d+)(?::(\d+))?(?:\s*-\s*(?:(\d+):)?(\d+))?$/i);
    if (!m) return null;
    var key = m[1].toLowerCase().replace(/[^a-z0-9]/g, ''), book = null, starts = [];
    for (var i = 0; i < BOOKS.length && !book; i++) {
      if (BOOKS[i].names.indexOf(key) >= 0) book = BOOKS[i];
      else if (BOOKS[i].names[0].indexOf(key) === 0) starts.push(BOOKS[i]);
    }
    if (!book && starts.length === 1) book = starts[0];
    if (!book) return null;
    var ch = +m[2], v1 = m[3] ? +m[3] : 0, ch2 = m[4] ? +m[4] : ch, v2 = m[5] ? +m[5] : 0, id = book.id + '.' + ch;
    if (v1) { id += '.' + v1; if (v2) id += '-' + book.id + '.' + ch2 + '.' + v2; }
    else if (v2) id += '-' + book.id + '.' + v2;   // "Psalm 1-3" is chapters
    return { bookId: book.id, chapter: ch, verse: v1, id: id };
  }
  function bibleCall(path, key) {
    return fetch(BIBLE_API + path, { headers: { 'api-key': key } }).then(function (r) {
      if (r.status === 401 || r.status === 403) throw new Error('That API.Bible key did not work. Check it on api.bible and paste it again.');
      if (r.status === 404) throw new Error('That reference was not found. Try it like “Psalm 24” or “John 3:16-21”.');
      if (!r.ok) throw new Error('API.Bible did not answer (' + r.status + '). Try again in a moment.');
      return r.json();
    });
  }
  // the English Bibles this key may read: [{id, abbr, name}]
  function bibleList(key) {
    return bibleCall('/bibles?language=eng', key).then(function (j) {
      var seen = {}, list = j.data || [];
      // the church reads the NASB 1995. A key that also opens the 2020 NASB must never serve that one under the same label
      if (list.some(function (b) { return /^(eng)?NASB1995$/i.test(b.abbreviation); })) list = list.filter(function (b) { return !/^(eng)?NASB(2020)?$/i.test(b.abbreviation); });
      return list.map(function (b) {
        // the label people see: API.Bible says NASB1995, the church says NASB
        return { id: b.id, abbr: String(b.abbreviation || '').replace(/^eng/, '').toUpperCase().replace(/^NASB1995$/, 'NASB'), name: b.name };
      }).filter(function (b) { if (!b.abbr || seen[b.abbr]) return false; seen[b.abbr] = true; return true; });
    });
  }
  // the same shape fetchPassage gives, from API.Bible: {ref, version, verses}
  function fetchPassageBible(ref, bible, key) {
    var p = parseRef(ref);
    if (!p) return Promise.reject(new Error('Write the reference like “Psalm 24” or “John 3:16-21”.'));
    return bibleCall('/bibles/' + bible.id + '/passages/' + p.id + '?content-type=text&include-verse-numbers=true&include-titles=false&include-notes=false', key)
      .then(function (j) {
        var d = j.data || {}, text = String(d.content || ''), verses = [], re = /\[(\d+)\]\s*([^\[]*)/g, m;
        while ((m = re.exec(text))) { var t = m[2].replace(/\s+/g, ' ').trim(); if (t) verses.push({ n: +m[1], text: t }); }
        if (!verses.length && text.trim()) verses.push({ n: p.verse || 1, text: text.replace(/\s+/g, ' ').trim() });
        // API.Bible asks that each fetched passage register once (their FUMS pixel)
        var pix = j.meta && j.meta.fumsNoScript && String(j.meta.fumsNoScript).match(/src="([^"]+)"/);
        if (pix) { var im = new Image(); im.src = pix[1]; }
        return { ref: String(d.reference || ref).replace(/^Psalms\b/, 'Psalm'), version: bible.abbr, verses: verses };
      });
  }

  // The church's one room code. Control publishes each slide change to the
  // relay under this code, and the phone remote and the livestream lyrics
  // listen to it, so none of them needs a code typed in. It is written in
  // js/church.js. Change it there and every page follows.
  var ROOM = C.room || '';

  // The relay. ntfy servers: a topic is a long name and anyone holding it hears it.
  // ntfy.sh itself allows only 250 messages a day from one address (a Sunday can
  // pass that; a practice day did), so the first two are public servers that allow
  // 17,280. A page posts to the first server that takes it and listens to all of
  // them, so whichever one the message landed on, every page hears it.
  var RELAYS = ['https://ntfy.envs.net', 'https://ntfy.adminforge.de', 'https://ntfy.sh'];
  function relayTopic(code) { return 'lbc-worship-' + String(code || ROOM).toLowerCase() + '-7f3a'; }
  function relay(code) {
    var topic = relayTopic(code), me = Math.random().toString(36).slice(2), seq = 0, seen = {}, fns = [], sources = [], status = {};
    function send(obj, i) {
      i = i || 0;
      if (i === 0) { obj.from = me; obj.n = ++seq; }
      if (i >= RELAYS.length) return;
      fetch(RELAYS[i] + '/' + topic, { method: 'POST', body: JSON.stringify(obj) })
        .then(function (r) { if (!r.ok) send(obj, i + 1); })
        .catch(function () { send(obj, i + 1); });
    }
    function deliver(d, when) {
      if (!d || d.from === me) return;
      var k = d.from + ':' + d.n;                 // the same message heard twice (a retry) is handled once
      if (d.n != null) { if (seen[k]) return; seen[k] = 1; }
      fns.forEach(function (f) { try { f(d, when); } catch (e) {} });
    }
    function connect(i) {
      var es;
      try { es = new EventSource(RELAYS[i] + '/' + topic + '/sse'); } catch (e) { return; }
      sources[i] = es;
      es.onopen = function () { status[i] = 'on'; };
      es.onmessage = function (e) { try { var m = JSON.parse(e.data); deliver(JSON.parse(m.message), m.time); } catch (x) {} };
      es.onerror = function () { status[i] = 'off'; es.close(); setTimeout(function () { connect(i); }, 3000 + 2000 * i); };
    }
    function listen(fn) { fns.push(fn); if (!sources.length) RELAYS.forEach(function (_, i) { connect(i); }); }
    // the newest 'state' any server holds (a page opened mid-service catches up)
    function last(fn, since) {
      var best = null, left = RELAYS.length;
      RELAYS.forEach(function (base) {
        fetch(base + '/' + topic + '/json?poll=1&since=' + (since || '2h')).then(function (r) { return r.text(); }).then(function (t) {
          t.trim().split('\n').filter(Boolean).forEach(function (line) {
            try { var m = JSON.parse(line), d = JSON.parse(m.message); if (d.type === 'state' && (!best || m.time >= best.time)) best = { time: m.time, d: d }; } catch (x) {}
          });
        }).catch(function () {}).then(function () { if (--left === 0 && best) fn(best.d, best.time); });
      });
    }
    function online() { for (var i = 0; i < RELAYS.length; i++) if (status[i] === 'on') return true; return false; }
    return { topic: topic, me: me, send: send, listen: listen, last: last, online: online };
  }

  // sermon lines drawn like the printed worship guide: the KEY WORDS the
  // preacher typed in capitals are underlined, and a. / b. sub-points are indented
  function escHtml(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  // a verse as a paragraph: the number small and gold, the words left to wrap naturally
  function proseLine(line) {
    var m = String(line).match(/^(\d+)\s+([\s\S]*)$/);
    return m ? '<span class="vn">' + m[1] + '</span>' + escHtml(m[2]).replace(/(\S+-\S+)/g, '<span class="nb">$1</span>') : escHtml(line);
  }
  var CITE = /\s+[-–—]\s*((?:[1-3]\s)?[A-Z][a-z]+\.?\s\d+(?:[:.]\d+(?:[-–]\d+)?)?)\s*$/;
  function markup(line) {
    var cite = '', m = String(line).match(CITE);
    if (m) { cite = m[1]; line = String(line).slice(0, m.index); }
    var t = escHtml(line).replace(/(\S+-\S+)/g, '<span class="nb">$1</span>');   // keep soon-coming on one line
    // a word in capitals inside a sentence is a filled blank and is underlined. A line that is all capitals is a heading and is left plain
    if (/[a-z]/.test(String(line))) t = t.replace(/\b([A-Z][A-Z'’-]{2,}[A-Z])\b/g, '<u>$1</u>');
    if (/^\s*[a-h]\.\s/.test(line)) t = '<span class="sub">&emsp;&emsp;' + t + '</span>';
    if (cite) t += '<span class="cite">' + escHtml(cite) + '</span>';   // the reference on its own small line
    return t;
  }
  // ─────────────────────────────────────────── live data
  // A save in the Studio has to show in Run Sunday, on the TV and in the stream window NOW, not when the
  // website finishes rebuilding a minute later. Two roads, both ending in the same place:
  //   1. the same browser: the Studio hands the new file over on a BroadcastChannel the moment it is saved
  //   2. any other computer: one page (Run Sunday) asks GitHub, which has the save before the website does,
  //      and passes what it finds to the TV and stream windows beside it
  // Nothing here can break a page: if it all fails the page simply keeps what the website gave it.
  var DATA_FILES = ['js/songs-data.js', 'js/worship-songs.js', 'js/worship-service.js'], DATA_REPO = C.repo || '';
  var dataChannel = null;
  function dataChan() { if (!dataChannel) { try { dataChannel = new BroadcastChannel('lbc-worship-data'); } catch (e) { dataChannel = { postMessage: function () {} }; } } return dataChannel; }
  // run the text of a data file: the two worship-*.js files set window.X themselves, songs-data.js declares a const
  function applyData(files) {
    try {
      if (files['js/songs-data.js'] != null) {
        var L = new Function(files['js/songs-data.js'] + '\n;return typeof LEGACY_SONGS !== "undefined" ? LEGACY_SONGS : null;')();
        if (L && typeof L === 'object') live.songs = L;
      }
      ['js/worship-songs.js', 'js/worship-service.js'].forEach(function (f) { if (files[f] != null) new Function(files[f])(); });
      return true;
    } catch (e) { return false; }
  }
  // the Studio calls this after every successful save of a data file
  function announceData(path, text) {
    if (DATA_FILES.indexOf(path) < 0) return;
    var f = {}; f[path] = text;
    try { dataChan().postMessage({ files: f, at: Date.now() }); } catch (e) {}
  }
  // cb(items) whenever the service really changed. opts.poll: also ask GitHub (one page per computer is enough).
  function watchService(cb, opts) {
    opts = opts || {};
    var lastLocal = 0;                                          // when the Studio last handed something over
    function take(files) {
      var before = JSON.stringify(buildService());
      if (!applyData(files)) return false;
      var items = buildService();
      if (JSON.stringify(items) === before) return false;
      try { cb(items); } catch (e) {}
      return true;
    }
    var ch = dataChan();
    ch.onmessage = function (e) { if (e.data && e.data.files) { lastLocal = Date.now(); take(e.data.files); } };
    if (!opts.poll || typeof fetch !== 'function' || !DATA_REPO) return;
    var etag = '', sha = '', busy = false, anon = false;
    function token() { if (anon) return ''; try { return localStorage.getItem('lbc-gh-token') || ''; } catch (e) { return ''; } }
    function hdr(accept) { var h = { 'Accept': accept, 'X-GitHub-Api-Version': '2022-11-28' }, t = token(); if (t) h.Authorization = 'Bearer ' + t; return h; }
    function tick() {
      if (busy) return; busy = true;
      var started = Date.now(), h = hdr('application/vnd.github.sha'); if (etag) h['If-None-Match'] = etag;
      fetch('https://api.github.com/repos/' + DATA_REPO + '/commits/main', { headers: h, cache: 'no-store' }).then(function (r) {
        if (r.status === 304) return null;
        if (r.status === 401) { anon = true; etag = ''; return null; }       // a dead connection: carry on without it
        if (!r.ok) return null;
        etag = r.headers.get('etag') || ''; return r.text();
      }).then(function (now) {
        now = now && now.trim(); if (!now || now === sha) return;
        return Promise.all(DATA_FILES.map(function (f) {
          return fetch('https://api.github.com/repos/' + DATA_REPO + '/contents/' + f + '?ref=' + now, { headers: hdr('application/vnd.github.raw'), cache: 'no-store' })
            .then(function (r) { if (!r.ok) throw new Error('x'); return r.text(); });
        })).then(function (texts) {
          sha = now;
          if (started < lastLocal) return;                       // the Studio in this browser saved while we were asking: its copy is newer
          var files = {}; DATA_FILES.forEach(function (f, i) { files[f] = texts[i]; });
          if (take(files)) { try { ch.postMessage({ files: files, at: Date.now() }); } catch (e) {} }   // pass it to the TV and stream windows
        });
      }).catch(function () {}).then(function () { busy = false; });
    }
    tick();
    // connected computers may ask often; one that is not connected is rationed by GitHub, so it asks rarely
    setInterval(tick, token() ? 8000 : 90000);
  }

  global.LBCSheet = {
    CHURCH: C, CCLI: CCLI, CCLI_LINE: CCLI_LINE,
    markup: markup, proseLine: proseLine,
    ROOM: ROOM, RELAYS: RELAYS, relay: relay, relayTopic: relayTopic,
    library: library, setlist: setlist, titleOf: titleOf, decodeEntities: decodeEntities,
    slugify: slugify, resolveSlug: resolveSlug, searchLibrary: searchLibrary, searchTitles: searchTitles, videoId: videoId,
    loadSongs: loadSongs,
    service: service, saved: saved, TYPE_NAMES: TYPE_NAMES, itemTitle: itemTitle,
    buildItem: buildItem, resolveWait: resolveWait, lastLine: lastLine, buildService: buildService, tvCodes: tvCodes, loadService: loadService, watchService: watchService, announceData: announceData,
    buildScriptureSlides: buildScriptureSlides, buildSermonSlides: buildSermonSlides,
    buildMemorySlides: buildMemorySlides, memoryOk: memoryOk, memoryVersionOk: memoryVersionOk, MEMORY_URL: MEMORY_URL,
    versesToText: versesToText, textToVerses: textToVerses, fetchPassage: fetchPassage,
    parseRef: parseRef, bibleList: bibleList, fetchPassageBible: fetchPassageBible,
    buildSlides: buildSlides, splitLine: splitLine, tidyBlocks: tidyBlocks,
    blocksToText: blocksToText, textToBlocks: textToBlocks
  };
})(window);
