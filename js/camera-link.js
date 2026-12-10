// The camera link. An iPad (or any phone) opens camera.html, OBS opens
// camera-view.html as a Browser Source, and the picture crosses the room's WiFi
// between them with WebRTC. Nothing is bought and nothing is installed.
//
// The two pages find each other through the same ntfy relay the lyrics use,
// on its own topic, so neither side types an address. The relay carries only
// the handshake (a few small messages). The video itself never leaves the WiFi.
//
// Protocol, all on topic relayTopic('camera'):
//   camera → { type:'cam-here' }                    every 10 s while not connected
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

  // a camera page: stream is a MediaStream. onState(text) tells the page what to show.
  function camera(stream, onState) {
    var bus = LBCSheet.relay('camera'), asm = new Assembler(), pc = null, id = null, peer = null, timer = null, connected = false;
    function state(s) { try { onState(s); } catch (e) {} }
    function close() { if (pc) { try { pc.close(); } catch (e) {} } pc = null; id = null; peer = null; connected = false; }
    function here() { if (!connected) bus.send({ type: 'cam-here' }); }
    function offer(to) {
      close();
      pc = new RTCPeerConnection(ICE); id = Math.random().toString(36).slice(2); peer = to;
      var myId = id, sent = false, pend = [];
      stream.getVideoTracks().forEach(function (t) { pc.addTrack(t, stream); });
      preferH264(pc);
      // candidates found before the offer goes are inside it; later ones follow on their own
      pc.onicecandidate = function (e) { if (e.candidate && sent) bus.send({ type: 'cam-ice', id: myId, to: to, cand: e.candidate.toJSON() }); };
      pc.pend = pend;
      pc.onconnectionstatechange = function () {
        if (!pc || id !== myId) return;
        if (pc.connectionState === 'connected') { connected = true; state('on'); bump(); }
        else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected' || pc.connectionState === 'closed') { connected = false; state('wait'); }
      };
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); })
        .then(function () { return gathered(pc, 1500); })
        .then(function () { if (pc && id === myId) { sendSdp(bus, 'offer', myId, to, pc.localDescription); sent = true; } })
        .catch(function () { state('wait'); });
    }
    // more bits for the picture once the link is up
    function bump() {
      try {
        pc.getSenders().forEach(function (s) {
          if (!s.track || s.track.kind !== 'video') return;
          var p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}];
          p.encodings[0].maxBitrate = 8000000; p.degradationPreference = 'maintain-resolution';
          s.setParameters(p).catch(function () {});
        });
      } catch (e) {}
    }
    bus.listen(function (d) {
      if (d.type === 'cam-want') { offer(d.from); return; }
      if (!pc || d.to !== bus.me || d.id !== id) return;
      if (d.type === 'cam-sdp' && d.kind === 'answer') {
        var whole = asm.take(d); if (!whole) return;
        var mine = pc;
        mine.setRemoteDescription(JSON.parse(whole)).then(function () { mine.pend.splice(0).forEach(function (c) { mine.addIceCandidate(c).catch(function () {}); }); }).catch(function () {});
      } else if (d.type === 'cam-ice' && d.cand) {
        if (pc.remoteDescription) pc.addIceCandidate(d.cand).catch(function () {}); else pc.pend.push(d.cand);
      }
    });
    timer = setInterval(here, 10000); here();
    state('wait');
    return { stop: function () { clearInterval(timer); close(); }, connected: function () { return connected; } };
  }

  // the OBS side: video is a <video> element. onState('wait'|'on')
  function viewer(video, onState) {
    var bus = LBCSheet.relay('camera'), asm = new Assembler(), pc = null, id = null, peer = null, connected = false, lastWant = 0, early = {};
    function state(s) { try { onState(s); } catch (e) {} }
    function want() { if (connected) return; var now = Date.now(); if (now - lastWant < 4000) return; lastWant = now; bus.send({ type: 'cam-want' }); }
    function close() { if (pc) { try { pc.close(); } catch (e) {} } pc = null; id = null; peer = null; connected = false; }
    bus.listen(function (d) {
      if (d.type === 'cam-here') { want(); return; }
      if (d.to !== bus.me) return;
      if (d.type === 'cam-sdp' && d.kind === 'offer') {
        var whole = asm.take(d); if (!whole) return;
        close();
        pc = new RTCPeerConnection(ICE); id = d.id; peer = d.from;
        var myId = id;
        pc.ontrack = function (e) { if (e.streams && e.streams[0]) { video.srcObject = e.streams[0]; video.play().catch(function () {}); } };
        pc.onicecandidate = function (e) { if (e.candidate) bus.send({ type: 'cam-ice', id: myId, to: peer, cand: e.candidate.toJSON() }); };
        pc.onconnectionstatechange = function () {
          if (!pc || id !== myId) return;
          if (pc.connectionState === 'connected') { connected = true; state('on'); }
          else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected' || pc.connectionState === 'closed') { connected = false; state('wait'); lastWant = 0; want(); }
        };
        pc.setRemoteDescription(JSON.parse(whole))
          .then(function () { (early[myId] || []).forEach(function (c) { pc.addIceCandidate(c).catch(function () {}); }); early = {}; return pc.createAnswer(); })
          .then(function (a) { a.sdp = a.sdp.replace(/(m=video.*\r\n)/, '$1b=AS:8000\r\n'); return pc.setLocalDescription(a); })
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
