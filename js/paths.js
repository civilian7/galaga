// 경로 — 편대 자리, 진입 비행, 강하 궤적.
//
// 경로는 1px 간격으로 미리 뽑아 둔 점 배열이다. 개체는 「지금까지 간 거리」하나만 들고
// 다니면 되고, 속도를 바꿔도 궤적은 그대로다.
//
// 길은 거북이(turtle)로 그린다 — 지금 자리와 향한 방향을 들고 앞으로 가거나 돈다.
// 화면 좌표라 y 가 아래로 증가하므로 각이 커지는 쪽이 시계 방향이다.
// 방향 0 = 오른쪽, PI/2 = 아래, -PI/2 = 위.

(function (root) {
  'use strict';

  var W = 224;
  var H = 288;

  // 편대 — 열 간격 16, 행 간격 18, 중심 x 는 화면 한가운데
  var FORM = {
    cx: 112,
    top: 52,
    colGap: 16,
    rowGap: 18,
    cols: 10
  };

  var ROWS = [
    { kind: 'boss', cols: [3, 4, 5, 6] },
    { kind: 'goei', cols: [1, 2, 3, 4, 5, 6, 7, 8] },
    { kind: 'goei', cols: [1, 2, 3, 4, 5, 6, 7, 8] },
    { kind: 'zako', cols: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
    { kind: 'zako', cols: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }
  ];

  function homeX(col) { return FORM.cx + (col - (FORM.cols - 1) / 2) * FORM.colGap; }
  function homeY(row) { return FORM.top + row * FORM.rowGap; }

  /** 40개의 편대 자리. 행·열·종류와 제자리 좌표를 갖는다. */
  function slots() {
    var out = [];
    ROWS.forEach(function (spec, row) {
      spec.cols.forEach(function (col) {
        out.push({
          index: out.length,
          row: row,
          col: col,
          kind: spec.kind,
          hx: homeX(col),
          hy: homeY(row)
        });
      });
    });
    return out;
  }

  function slotKey(row, col) { return row + ':' + col; }

  // 다섯 무리가 채우는 자리. 원작처럼 보스와 안쪽 고에이가 먼저 들어온다.
  var WAVES = [
    { path: 'e1', slots: [[0, 3], [0, 4], [0, 5], [0, 6], [1, 3], [1, 4], [1, 5], [1, 6]] },
    { path: 'e2', slots: [[1, 1], [1, 2], [1, 7], [1, 8], [2, 3], [2, 4], [2, 5], [2, 6]] },
    { path: 'e3', slots: [[2, 1], [2, 2], [2, 7], [2, 8], [3, 3], [3, 4], [3, 5], [3, 6]] },
    { path: 'e4', slots: [[3, 0], [3, 1], [3, 2], [3, 7], [3, 8], [3, 9], [4, 4], [4, 5]] },
    { path: 'e5', slots: [[4, 0], [4, 1], [4, 2], [4, 3], [4, 6], [4, 7], [4, 8], [4, 9]] }
  ];

  // ---- 거북이 ---------------------------------------------------------------

  function Turtle(x, y, heading) {
    this.x = x;
    this.y = y;
    this.h = heading;
    this.pts = [{ x: x, y: y, h: heading }];
  }

  Turtle.prototype.forward = function (dist) {
    var dx = Math.cos(this.h);
    var dy = Math.sin(this.h);
    var n = Math.max(1, Math.round(dist));
    for (var i = 1; i <= n; i++) {
      this.pts.push({ x: this.x + dx * i, y: this.y + dy * i, h: this.h });
    }
    this.x += dx * n;
    this.y += dy * n;
    return this;
  };

  /** deg 가 양수면 오른쪽(화면상 시계 방향)으로 돈다. */
  Turtle.prototype.turn = function (radius, deg) {
    var rad = deg * Math.PI / 180;
    if (rad === 0 || radius <= 0) { return this; }
    var s = rad >= 0 ? 1 : -1;
    var cx = this.x + s * radius * Math.cos(this.h + Math.PI / 2);
    var cy = this.y + s * radius * Math.sin(this.h + Math.PI / 2);
    var a0 = Math.atan2(this.y - cy, this.x - cx);
    var n = Math.max(1, Math.round(Math.abs(rad) * radius));
    for (var i = 1; i <= n; i++) {
      var t = i / n;
      var a = a0 + rad * t;
      this.pts.push({
        x: cx + radius * Math.cos(a),
        y: cy + radius * Math.sin(a),
        h: this.h + rad * t
      });
    }
    this.x = cx + radius * Math.cos(a0 + rad);
    this.y = cy + radius * Math.sin(a0 + rad);
    this.h = this.h + rad;
    return this;
  };

  /** 가장 짧은 쪽으로 돌아 목표 방향을 향한다. */
  Turtle.prototype.headTo = function (heading, radius) {
    var diff = heading - this.h;
    while (diff > Math.PI) { diff -= Math.PI * 2; }
    while (diff < -Math.PI) { diff += Math.PI * 2; }
    return this.turn(radius, diff * 180 / Math.PI);
  };

  Turtle.prototype.done = function () { return this.pts; };

  function turtle(x, y, heading) { return new Turtle(x, y, heading); }

  // ---- 베지어(자리로 붙는 구간) ---------------------------------------------

  function cubic(p0, p1, p2, p3, t) {
    var u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
    };
  }

  function resample(raw) {
    // 대충 뽑은 점들을 1px 간격으로 고르게 다시 뽑고 진행 방향을 붙인다.
    var out = [];
    if (raw.length === 0) { return out; }
    var acc = 0;
    out.push({ x: raw[0].x, y: raw[0].y, h: 0 });
    for (var i = 1; i < raw.length; i++) {
      var ax = raw[i - 1].x;
      var ay = raw[i - 1].y;
      var bx = raw[i].x;
      var by = raw[i].y;
      var seg = Math.hypot(bx - ax, by - ay);
      if (seg <= 0.0001) { continue; }
      var pos = acc;
      while (pos + 1 <= seg) {
        pos += 1;
        var t = pos / seg;
        out.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, h: 0 });
      }
      acc = pos - seg;
    }
    for (var j = 0; j < out.length; j++) {
      var a = out[Math.max(0, j - 1)];
      var b = out[Math.min(out.length - 1, j + 1)];
      out[j].h = Math.atan2(b.y - a.y, b.x - a.x);
    }
    if (out.length === 1) { out[0].h = 0; }
    return out;
  }

  /**
   * 진입 비행이 끝난 자리에서 제 자리로 부드럽게 붙는 구간.
   * 나가는 방향은 지금 향한 쪽 그대로, 들어오는 방향은 위쪽(제자리에 앉은 적은 위를 본다).
   */
  function approach(x, y, heading, tx, ty) {
    var dist = Math.max(24, Math.hypot(tx - x, ty - y));
    var k = dist * 0.5;
    var p0 = { x: x, y: y };
    var p1 = { x: x + Math.cos(heading) * k, y: y + Math.sin(heading) * k };
    var p2 = { x: tx, y: ty + k * 0.7 };
    var p3 = { x: tx, y: ty };
    var raw = [];
    var steps = Math.max(16, Math.round(dist));
    for (var i = 0; i <= steps; i++) { raw.push(cubic(p0, p1, p2, p3, i / steps)); }
    var pts = resample(raw);
    if (pts.length) { pts[pts.length - 1].h = -Math.PI / 2; }
    return pts;
  }

  // ---- 진입 비행 다섯 갈래 ---------------------------------------------------

  var ENTRIES = {
    // 아래 왼쪽에서 올라와 큰 고리를 돈 뒤 위로 빠진다
    e1: function () {
      return turtle(64, H + 40, -Math.PI / 2)
        .forward(120).turn(28, 360).forward(66).turn(34, 90).forward(46).done();
    },
    // 아래 오른쪽에서 — e1 의 거울상
    e2: function () {
      return turtle(160, H + 40, -Math.PI / 2)
        .forward(120).turn(28, -360).forward(66).turn(34, -90).forward(46).done();
    },
    // 위 왼쪽에서 내려와 반바퀴 돌고 다시 올라간다
    e3: function () {
      return turtle(40, -24, Math.PI / 2)
        .forward(150).turn(30, -180).forward(76).turn(26, 90).forward(40).done();
    },
    // 위 오른쪽에서 — e3 의 거울상
    e4: function () {
      return turtle(184, -24, Math.PI / 2)
        .forward(150).turn(30, 180).forward(76).turn(26, -90).forward(40).done();
    },
    // 아래 오른쪽 안쪽에서 지그재그로 올라온다.
    // 플레이어가 판을 시작하는 자리(화면 한가운데)를 곧장 관통하지 않도록 비켜서 올라온다.
    e5: function () {
      return turtle(146, H + 40, -Math.PI / 2)
        .forward(80).turn(26, -90).forward(18).turn(26, 90).forward(56)
        .turn(30, 90).forward(44).done();
    }
  };

  // ---- 강하 궤적 -------------------------------------------------------------

  // dir 이 1 이면 오른쪽(+x)으로, -1 이면 왼쪽으로 먼저 꺾는다.
  // 아래를 보고 있을 때 왼쪽으로 도는 것(음수 각)이 화면상 오른쪽으로 휘는 것이라
  // 아래 식에서는 dir 의 부호를 뒤집어 쓴다.
  var DIVES = [
    function (x, y, dir) {
      return turtle(x, y, Math.PI / 2)
        .turn(16, -dir * 150).forward(22).turn(22, dir * 190).forward(40)
        .headTo(Math.PI / 2, 24).forward(400).done();
    },
    function (x, y, dir) {
      return turtle(x, y, Math.PI / 2)
        .turn(30, -dir * 55).forward(40).turn(30, dir * 55).forward(70)
        .headTo(Math.PI / 2, 26).forward(400).done();
    },
    function (x, y, dir) {
      return turtle(x, y, Math.PI / 2)
        .forward(22).turn(20, -dir * 360).forward(400).done();
    },
    function (x, y, dir) {
      return turtle(x, y, Math.PI / 2)
        .turn(24, -dir * 100).forward(34).turn(20, dir * 230).forward(30)
        .headTo(Math.PI / 2, 22).forward(400).done();
    }
  ];

  /**
   * 트랙터 빔을 쏘려는 보스가 플레이어 위쪽으로 내려와 멈추는 길.
   * 옆으로 벌어진 만큼을 두 번의 90° 선회로 나눠 먹고, 남은 만큼 곧게 내려온다.
   */
  function beamApproach(x, y, targetX, stopY) {
    var tx = Math.max(36, Math.min(W - 36, targetX));
    var dx = tx - x;
    var t = turtle(x, y, Math.PI / 2);
    if (Math.abs(dx) >= 12) {
      var dir = dx >= 0 ? 1 : -1;
      var r = Math.max(6, Math.min(26, Math.abs(dx) / 2));
      t.turn(r, -dir * 90);
      t.forward(Math.max(0, Math.abs(dx) - 2 * r));
      t.turn(r, dir * 90);
    }
    t.forward(Math.max(4, stopY - t.y));
    return resample(t.done());
  }

  // ---- 챌린지 스테이지 -------------------------------------------------------
  // 여덟 무리가 지나갈 뿐 반격하지 않는다. 끝은 모두 화면 밖이다.

  var CHALLENGE = [
    function () {
      return turtle(-24, 60, 0).forward(120).turn(34, 180).forward(120)
        .turn(34, -180).forward(280).done();
    },
    function () {
      return turtle(W + 24, 60, Math.PI).forward(120).turn(34, -180).forward(120)
        .turn(34, 180).forward(280).done();
    },
    function () {
      return turtle(40, -24, Math.PI / 2).forward(90).turn(30, 360).forward(60)
        .turn(40, -90).forward(180).turn(40, -90).forward(260).done();
    },
    function () {
      return turtle(184, -24, Math.PI / 2).forward(90).turn(30, -360).forward(60)
        .turn(40, 90).forward(180).turn(40, 90).forward(260).done();
    },
    function () {
      return turtle(112, -24, Math.PI / 2).forward(110).turn(26, -180).forward(40)
        .turn(26, 180).forward(40).turn(26, -180).forward(200).done();
    },
    function () {
      return turtle(-24, 200, 0).turn(50, -80).forward(80).turn(50, 160)
        .forward(120).turn(40, -80).forward(200).done();
    },
    function () {
      return turtle(W + 24, 200, Math.PI).turn(50, 80).forward(80).turn(50, -160)
        .forward(120).turn(40, 80).forward(200).done();
    },
    function () {
      return turtle(112, H + 24, -Math.PI / 2).forward(150).turn(28, 360)
        .forward(40).turn(36, 100).forward(240).done();
    }
  ];

  var Paths = {
    W: W,
    H: H,
    FORM: FORM,
    ROWS: ROWS,
    WAVES: WAVES,
    slots: slots,
    slotKey: slotKey,
    homeX: homeX,
    homeY: homeY,
    turtle: turtle,
    resample: resample,
    approach: approach,
    beamApproach: beamApproach,

    entry: function (name) { return resample(ENTRIES[name]()); },
    entryNames: Object.keys(ENTRIES),

    dive: function (variant, x, y, dir) {
      return resample(DIVES[variant % DIVES.length](x, y, dir));
    },
    diveCount: DIVES.length,

    challenge: function (i) { return resample(CHALLENGE[i % CHALLENGE.length]()); },
    challengeCount: CHALLENGE.length,

    /** 화면 위에서 제자리로 돌아오는 길 — 아래로 빠진 적이 다시 들어올 때 쓴다. */
    reenter: function (x, hx, hy) {
      var sx = Math.max(20, Math.min(W - 20, x));
      return approach(sx, -20, Math.PI / 2, hx, hy);
    },

    /** 거리 d 지점의 좌표와 방향. 길 끝을 넘으면 마지막 점을 준다. */
    at: function (pts, d) {
      if (!pts || pts.length === 0) { return null; }
      var i = Math.floor(d);
      if (i < 0) { i = 0; }
      if (i >= pts.length) { i = pts.length - 1; }
      return pts[i];
    },

    ended: function (pts, d) { return !pts || d >= pts.length - 1; }
  };

  root.Galaga = root.Galaga || {};
  root.Galaga.Paths = Paths;
})(typeof window !== 'undefined' ? window : this);
