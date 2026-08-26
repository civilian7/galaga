// 소리 — 음원 파일 없이 Web Audio 로 그때그때 합성한다.
//
// 브라우저는 사용자가 무언가 누르기 전에는 오디오를 못 켜게 막는다.
// 그래서 컨텍스트는 첫 입력에서 만들고(resume), 그 전의 호출은 조용히 버린다.

(function (root) {
  'use strict';

  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var enabled = true;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') { ctx.resume(); }
      return ctx;
    }
    var Ctor = root.AudioContext || root.webkitAudioContext;
    if (!Ctor) { return null; }
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.25;
    master.connect(ctx.destination);

    // 폭발음에 쓸 흰잡음 한 토막
    var n = Math.floor(ctx.sampleRate * 1.2);
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < n; i++) { data[i] = Math.random() * 2 - 1; }
    return ctx;
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  /** 단음. opts.to 가 있으면 그 주파수까지 미끄러진다. */
  function tone(freq, dur, type, gain, opts) {
    if (!enabled || !ensure()) { return; }
    opts = opts || {};
    var t0 = now() + (opts.delay || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) {
      if (opts.exp) { osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.to), t0 + dur); }
      else { osc.frequency.linearRampToValueAtTime(opts.to, t0 + dur); }
    }
    var peak = (gain === undefined ? 0.5 : gain);
    var atk = Math.min(0.012, dur * 0.3);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** 잡음 한 토막. 필터를 f0 에서 f1 로 쓸어내려 「퍽」소리를 만든다. */
  function noise(dur, f0, f1, gain, delay) {
    if (!enabled || !ensure()) { return; }
    var t0 = now() + (delay || 0);
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    var flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(f0, t0);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain === undefined ? 0.6 : gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // 음이름 → 주파수. A4 = 440.
  var NOTE = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
  function hz(name) {
    var m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
    if (!m) { return 440; }
    var semi = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    var oct = parseInt(m[3], 10) - 4;
    return 440 * Math.pow(2, (semi + oct * 12) / 12);
  }

  /** [음이름, 길이(초)] 목록을 차례로 연주한다. rest 는 null. */
  function melody(notes, type, gain, startDelay) {
    if (!enabled || !ensure()) { return 0; }
    var t = startDelay || 0;
    notes.forEach(function (n) {
      var name = n[0];
      var dur = n[1];
      if (name) { tone(hz(name), dur * 0.92, type || 'square', gain === undefined ? 0.4 : gain, { delay: t }); }
      t += dur;
    });
    return t;
  }

  var Audio = {
    /** 첫 사용자 입력에서 부른다. */
    wake: function () { ensure(); },

    get enabled() { return enabled; },
    setEnabled: function (v) {
      enabled = !!v;
      if (enabled) { ensure(); }
      if (master) { master.gain.value = enabled ? 0.25 : 0; }
    },
    toggle: function () {
      Audio.setEnabled(!enabled);
      return enabled;
    },

    fire: function () {
      tone(1180, 0.07, 'square', 0.34, { to: 260, exp: true });
    },

    explodeEnemy: function () {
      noise(0.28, 2400, 180, 0.55);
      tone(200, 0.2, 'triangle', 0.28, { to: 60, exp: true });
    },

    explodePlayer: function () {
      noise(0.75, 1800, 60, 0.8);
      tone(320, 0.7, 'sawtooth', 0.32, { to: 40, exp: true });
      tone(160, 0.7, 'square', 0.2, { to: 30, exp: true, delay: 0.05 });
    },

    // 트랙터 빔 — 원작의 오르내리는 떨림
    beam: function () {
      if (!enabled || !ensure()) { return; }
      for (var i = 0; i < 10; i++) {
        tone(420 + i * 26, 0.09, 'sine', 0.3, { to: 900 + i * 26, delay: i * 0.1 });
      }
    },

    capture: function () {
      melody([['C5', 0.09], ['G4', 0.09], ['E4', 0.09], ['C4', 0.14],
              ['G3', 0.14], ['E3', 0.2]], 'square', 0.34);
    },

    // 아군을 되찾아 합체할 때
    rescue: function () {
      melody([['C4', 0.1], ['E4', 0.1], ['G4', 0.1], ['C5', 0.1],
              ['E5', 0.1], ['G5', 0.22]], 'square', 0.36);
      melody([['C3', 0.1], ['C3', 0.1], ['C3', 0.1], ['C4', 0.1],
              ['C4', 0.1], ['C4', 0.22]], 'triangle', 0.22);
    },

    dive: function () {
      tone(300, 0.16, 'sawtooth', 0.16, { to: 900, exp: true });
    },

    extraLife: function () {
      melody([['C5', 0.07], ['E5', 0.07], ['G5', 0.07], ['C6', 0.16]], 'square', 0.36);
    },

    stageStart: function () {
      melody([['E4', 0.11], ['G4', 0.11], ['C5', 0.11], ['E5', 0.22]], 'square', 0.34);
    },

    challengeStart: function () {
      melody([['C5', 0.1], ['C5', 0.1], ['G4', 0.1], ['G4', 0.1],
              ['A4', 0.1], ['A4', 0.1], ['G4', 0.24]], 'square', 0.34);
    },

    perfect: function () {
      melody([['C5', 0.1], ['E5', 0.1], ['G5', 0.1], ['C6', 0.1],
              ['G5', 0.1], ['C6', 0.36]], 'square', 0.4);
      melody([['C4', 0.2], ['G4', 0.2], ['C5', 0.36]], 'triangle', 0.24);
    },

    challengeMiss: function () {
      melody([['G4', 0.12], ['E4', 0.12], ['C4', 0.3]], 'square', 0.3);
    },

    gameOver: function () {
      melody([['C4', 0.2], ['B3', 0.2], ['A3', 0.2], ['G3', 0.5]], 'triangle', 0.34);
    },

    coin: function () {
      tone(988, 0.06, 'square', 0.3);
      tone(1318, 0.14, 'square', 0.3, { delay: 0.06 });
    },

    // 시작 화면의 짧은 곡
    intro: function () {
      melody([
        ['C4', 0.13], ['E4', 0.13], ['G4', 0.13], ['C5', 0.13],
        ['E5', 0.13], ['G5', 0.13], ['C6', 0.26], [null, 0.08],
        ['B5', 0.13], ['G5', 0.13], ['E5', 0.13], ['C5', 0.13],
        ['G4', 0.26], [null, 0.1],
        ['A4', 0.13], ['C5', 0.13], ['E5', 0.13], ['A5', 0.4]
      ], 'square', 0.32);
      melody([
        ['C3', 0.26], ['C3', 0.26], ['C3', 0.26], ['G2', 0.26],
        ['C3', 0.26], ['F2', 0.26], ['G2', 0.26], ['C3', 0.4]
      ], 'triangle', 0.2);
    }
  };

  root.Galaga = root.Galaga || {};
  root.Galaga.Audio = Audio;
})(typeof window !== 'undefined' ? window : this);
