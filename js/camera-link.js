// The camera link. An iPad (or any phone) opens camera.html, OBS opens
// camera-view.html as a Browser Source, and the picture crosses the room's WiFi
// between them with WebRTC. Nothing is bought and nothing is installed.
//
// The two pages find each other through the same ntfy relay the lyrics use,
// on its own topic, so neither side types an address. The relay carries only
// the handshake (a few small messages). The video itself never leaves the WiFi.
//
// Protocol, all on topic relayTopic('camera') (a ?room= on both pages picks a side topic for a test):
//   camera → { type:'cam-here' }                    every 30 s while not connected
//   viewer → { type:'cam-want', to }                on load and on each cam-here it hears
//   camera → { type:'cam-sdp', kind:'offer', id, to, i, cnt, part }   the offer in pieces (ntfy takes 4 KB a message)
//   viewer → { type:'cam-sdp', kind:'answer', id, to, i, cnt, part }
// (the relay stamps every message with its own from and n, so those names are not used here)
//   both   → { type:'cam-ice', id, to, cand }
// The offer carries every ICE candidate the camera has after a short wait, and
// late ones follow as cam-ice, so a slow network still connects.
(function (global) {
  'use strict';
  var PIECE = 2800;
  var ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

  function pieces(s) { var out = []; for (var i = 0; i < s.length; i += PIECE) out.push(s.slice(i, i + PIECE)); return out; }

  // collects the pieces of one sdp message and hands back the whole when it is complete
  function Assembler() { this.have = {}; }
  Assembler.prototype.take = function (d) {
    var k = d.id + ':' + d.kind, h = this.have[k] || (this.have[k] = { parts: [], got: 0, n: d.cnt });
    if (h.parts[d.i] != null) return null;
    h.parts[d.i] = d.part; h.got++;
    if (h.got < h.n) return null;
    delete this.have[k];
    return h.parts.join('');
  };

  function sendSdp(bus, kind, id, to, desc) {
    var ps = pieces(JSON.stringify(desc));
    ps.forEach(function (p, i) { bus.send({ type: 'cam-sdp', kind: kind, id: id, to: to, i: i, cnt: ps.length, part: p }); });
  }

  // wait until ICE gathering is done, or a moment, whichever is first
  function gathered(pc, ms) {
    return new Promise(function (res) {
      if (pc.iceGatheringState === 'complete') return res();
      var t = setTimeout(res, ms || 1500);
      pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
    });
  }

  function preferH264(pc) {
    try {
      var tr = pc.getTransceivers()[0];
      if (!tr || !tr.setCodecPreferences || !global.RTCRtpSender || !RTCRtpSender.getCapabilities) return;
      var codecs = RTCRtpSender.getCapabilities('video').codecs, h = [], rest = [];
      codecs.forEach(function (c) { (/H264/i.test(c.mimeType) ? h : rest).push(c); });
      if (h.length) tr.setCodecPreferences(h.concat(rest));
    } catch (e) {}
  }


  // how the link is doing: the road (same WiFi or through the internet), the size and the rate
  function health(pc, lastBytes, cb) {
    if (!pc || !pc.getStats) return;
    pc.getStats().then(function (report) {
      var pair = null, cands = {}, bytes = 0, w = 0, h = 0, fps = 0, pairs = {}, selId = null;
      report.forEach(function (r) {
        if (r.type === 'transport' && r.selectedCandidatePairId) selId = r.selectedCandidatePairId;
        if (r.type === 'candidate-pair') { pairs[r.id] = r; if ((r.selected || r.nominated) && r.state === 'succeeded') pair = r; }
        if (r.type === 'local-candidate' || r.type === 'remote-candidate') cands[r.id] = r;
        if (r.type === 'outbound-rtp' && r.kind === 'video') { bytes = r.bytesSent || 0; w = r.frameWidth || 0; h = r.frameHeight || 0; fps = r.framesPerSecond || 0; }
        if (r.type === 'inbound-rtp' && r.kind === 'video') { bytes = r.bytesReceived || 0; w = r.frameWidth || 0; h = r.frameHeight || 0; fps = r.framesPerSecond || 0; }
      });
      if (selId && pairs[selId]) pair = pairs[selId];   // Safari names the pair on the transport instead
      if (!pair) for (var k in pairs) if (pairs[k].state === 'succeeded') pair = pairs[k];
      var road = '';
      if (pair) {
        var l = cands[pair.localCandidateId] || {}, r2 = cands[pair.remoteCandidateId] || {};
        road = (l.candidateType === 'relay' || r2.candidateType === 'relay') ? 'relay' : (l.candidateType === 'host' && r2.candidateType === 'host') ? 'wifi' : 'internet';
      }
      cb({ road: road, w: w, h: h, fps: Math.round(fps), kbps: Math.round((bytes - (lastBytes.v || 0)) * 8 / 1000 / 2), bytes: bytes });
      lastBytes.v = bytes;
    }).catch(function () {});
  }

  // a camera page: stream is a MediaStream. onState(text, health) tells the page what to show.
  // One link per viewer that asks, so OBS and a second screen checking the picture both get it,
  // and a test somewhere else cannot pull the camera away from OBS.
  function camera(stream, onState, room) {
    var bus = LBCSheet.relay('camera' + (room || '')), asm = new Assembler(), links = {}, timer = null, lastBytes = {};
    function state(s, info) { try { onState(s, info); } catch (e) {} }
    function anyOn() { for (var k in links) if (links[k].on) return links[k]; return null; }
    function drop(to) { var l = links[to]; if (!l) return; try { l.pc.close(); } catch (e) {} delete links[to]; if (!anyOn()) state('wait'); }
    function here() { if (!anyOn()) bus.send({ type: 'cam-here' }); }
    setInterval(function () { var l = anyOn(); if (l) health(l.pc, lastBytes, function (h) { state('on', h); }); }, 2000);
    function offer(to) {
      drop(to);
      var pc = new RTCPeerConnection(ICE), id = Math.random().toString(36).slice(2), l = { pc: pc, id: id, on: false, sent: false, pend: [] };
      links[to] = l;
      stream.getVideoTracks().forEach(function (t) { pc.addTrack(t, stream); });
      preferH264(pc);
      // candidates found before the offer goes are inside it; later ones follow on their own
      pc.onicecandidate = function (e) { if (e.candidate && l.sent) bus.send({ type: 'cam-ice', id: id, to: to, cand: e.candidate.toJSON() }); };
      pc.onconnectionstatechange = function () {
        if (links[to] !== l) return;
        if (pc.connectionState === 'connected') { l.on = true; state('on'); bump(pc); }
        else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') drop(to);
      };
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); })
        .then(function () { return gathered(pc, 1500); })
        .then(function () { if (links[to] === l) { sendSdp(bus, 'offer', id, to, pc.localDescription); l.sent = true; } })
        .catch(function () { drop(to); });
    }
    // more bits for the picture once the link is up
    function bump(pc) {
      try {
        pc.getSenders().forEach(function (s) {
          if (!s.track || s.track.kind !== 'video') return;
          var p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}];
          p.encodings[0].maxBitrate = 5000000; p.degradationPreference = 'maintain-framerate';
          s.setParameters(p).catch(function () {});
        });
      } catch (e) {}
    }
    bus.listen(function (d) {
      if (d.type === 'cam-want') { offer(d.from); return; }
      if (d.to !== bus.me) return;
      var l = links[d.from]; if (!l || d.id !== l.id) return;
      if (d.type === 'cam-sdp' && d.kind === 'answer') {
        var whole = asm.take(d); if (!whole) return;
        l.pc.setRemoteDescription(JSON.parse(whole)).then(function () { l.pend.splice(0).forEach(function (c) { l.pc.addIceCandidate(c).catch(function () {}); }); }).catch(function () {});
      } else if (d.type === 'cam-ice' && d.cand) {
        if (l.pc.remoteDescription) l.pc.addIceCandidate(d.cand).catch(function () {}); else l.pend.push(d.cand);
      }
    });
    timer = setInterval(here, 30000); here();   // the relay servers ration messages, so a waiting camera speaks rarely
    state('wait');
    return { stop: function () { clearInterval(timer); Object.keys(links).forEach(drop); }, connected: function () { return !!anyOn(); } };
  }

  // the OBS side: video is a <video> element. onState('wait'|'on')
  function viewer(video, onState, room) {
    var bus = LBCSheet.relay('camera' + (room || '')), asm = new Assembler(), pc = null, id = null, peer = null, connected = false, lastWant = 0, early = {}, lastBytes = {}, hiccup = null, failedAt = {};
    function state(s, info) { try { onState(s, info); } catch (e) {} }
    setInterval(function () { if (connected && pc) health(pc, lastBytes, function (h) { state('on', h); }); }, 2000);
    function want() { if (connected) return; var now = Date.now(); if (now - lastWant < 4000) return; lastWant = now; bus.send({ type: 'cam-want' }); }
    function close() { if (pc) { try { pc.close(); } catch (e) {} } pc = null; id = null; peer = null; connected = false; }
    bus.listen(function (d) {
      if (d.type === 'cam-here') { want(); return; }
      if (d.to !== bus.me) return;
      if (d.type === 'cam-sdp' && d.kind === 'offer') {
        var whole = asm.take(d); if (!whole) return;
        // two camera pages can both answer (an old tab left open). Keep the one we have while it is alive,
        // and pass over one that just failed so the other gets its turn
        if (pc && d.from !== peer && pc.connectionState !== 'failed' && pc.connectionState !== 'closed') return;
        if (failedAt[d.from] && Date.now() - failedAt[d.from] < 60000) return;
        close();
        pc = new RTCPeerConnection(ICE); id = d.id; peer = d.from;
        var myId = id;
        pc.ontrack = function (e) { if (e.streams && e.streams[0]) { video.srcObject = e.streams[0]; video.play().catch(function () {}); } };
        pc.onicecandidate = function (e) { if (e.candidate) bus.send({ type: 'cam-ice', id: myId, to: peer, cand: e.candidate.toJSON() }); };
        pc.onconnectionstatechange = function () {
          if (!pc || id !== myId) return;
          clearTimeout(hiccup);
          if (pc.connectionState === 'connected') { connected = true; state('on'); }
          else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') { failedAt[peer] = Date.now(); connected = false; state('wait'); lastWant = 0; want(); }
          else if (pc.connectionState === 'disconnected') {
            // a WiFi hiccup: most heal in a second or two. Only a long one earns a fresh connection
            hiccup = setTimeout(function () { if (pc && id === myId && pc.connectionState !== 'connected') { connected = false; state('wait'); lastWant = 0; want(); } }, 8000);
          }
        };
        pc.setRemoteDescription(JSON.parse(whole))
          .then(function () { (early[myId] || []).forEach(function (c) { pc.addIceCandidate(c).catch(function () {}); }); early = {}; return pc.createAnswer(); })
          .then(function (a) { a.sdp = a.sdp.replace(/(m=video.*\r\n)/, '$1b=AS:5000\r\n'); return pc.setLocalDescription(a); })
          .then(function () { return gathered(pc, 1500); })
          .then(function () { if (pc && id === myId) sendSdp(bus, 'answer', myId, peer, pc.localDescription); })
          .catch(function () { state('wait'); });
      } else if (d.type === 'cam-ice' && d.cand) {
        if (pc && d.id === id && pc.remoteDescription) pc.addIceCandidate(d.cand).catch(function () {});
        else (early[d.id] = early[d.id] || []).push(d.cand);
      }
    });
    state('wait'); want();
    // a camera that was already waiting hears this; one that starts later says cam-here and is answered then
    setTimeout(want, 2500);
    return { connected: function () { return connected; } };
  }

  global.LBCCamera = { camera: camera, viewer: viewer };
})(window);
