// 자동 조종 — 관전용. 어디에 설 것인가와 지금 쏠 것인가만 정한다.
//
// 게임 상태를 들고 있지 않다. 한 프레임에 보이는 것을 받아 목표 x 와 발사 여부를
// 돌려줄 뿐이라 tests.html 에서 그대로 검사한다.
//
// 서는 자리는 후보를 4px 간격으로 훑어 점수를 매겨 고른다.
//   - 나를 향해 오는 것(적 탄 · 강하하는 적)이 도착할 자리는 피한다
//   - 빔 아래는 피한다 — 잡히면 판이 멈춘다
//   - 총구 위에 적이 서면 이득, 되찾을 아군이 있으면 몸으로 받으러 간다
// 「맞아도 죽지 않으니 그냥 뚫고 다니는」 그림이 되지 않도록 회피를 이득보다 크게 본다.

(function (root) {
  'use strict';

  var SAMPLE_STEP = 4;        // 후보 자리 간격(px)
  var AIM_WINDOW = 6;         // 이 안에 들어오면 총구에 걸린 것으로 본다
  var PULL_HALF = 40;         // 이만큼 떨어지면 조준 이득이 절반이 된다
  var LOOKAHEAD = 70;         // 프레임 — 이보다 먼 위협은 아직 신경 쓰지 않는다
  var TIME_STEP = 5;          // 위협을 이 간격으로 미래에 놓아 본다
  var HIT_Y = 12;             // 세로로 이만큼 가까우면 몸이 닿는다
  var MOVE_SPEED = 4.03;      // px/프레임 — 목표 지점을 향할 때의 속도(PLAYER_SPEED * 2.6)
  var DODGE_WEIGHT = 26;      // 회피가 조준보다 얼마나 무거운가
  var TRAVEL_COST = 0.01;     // 멀리 움직이는 데 드는 값 — 제자리 떨림을 막는다
  var DUAL_OFFSET = 8;        // 듀얼 파이터의 총구 간격

  /**
   * ★그 자리로 가려 해도 t 프레임 안에 도착하지 못하면 소용이 없다.
   * 실제로 그때 내가 서 있을 자리를 돌려준다 — 이것을 빼먹으면 「닿지도 못할 안전지대」를
   * 향해 걸어가다 중간에서 맞는다.
   */
  /** t 프레임 뒤 위협의 자리. 경로를 아는 것은 그대로 읽고, 나머지는 직선으로 어림한다. */
  function threatAt(th, t) {
    if (th.pts) {
      var k = Math.min(th.pts.length - 1, Math.round(t / TIME_STEP));
      return th.pts[k];
    }
    return { x: th.x + th.vx * t, y: th.y + th.vy * t };
  }

  function whereIllBe(view, x, t) {
    var move = (view.moveSpeed || MOVE_SPEED) * t;
    var d = x - view.x;
    if (d > move) { d = move; }
    else if (d < -move) { d = -move; }
    return view.x + d;
  }

  /**
   * 위협 하나가 후보 자리 x 에 매기는 벌점.
   *
   * ★「내 줄에 닿는 그 한 순간」만 보면 안 된다. 강하하는 적은 내 옆을 스치며 지나가는
   * 동안 내내 닿을 수 있고, 곡선이라 한 점의 직선 예측은 잘 빗나간다. 가까운 미래를
   * 몇 프레임 간격으로 놓아 보고 가장 위험한 순간을 값으로 삼는다.
   * (이 자리를 한 점으로 재던 판에서는 몸통 충돌이 피격의 85% 였다.)
   */
  function threatCost(th, view, x) {
    var reach = view.half + (th.r || 2) + 3;
    var span = HIT_Y * 3;
    var worst = 0;

    for (var t = 0; t <= LOOKAHEAD; t += TIME_STEP) {
      var to = threatAt(th, t);
      var dy = Math.abs(to.y - view.y);
      if (dy > span) { continue; }                   // 아직 멀거나 이미 지나갔다

      var gap = Math.abs(to.x - whereIllBe(view, x, t));
      if (gap >= reach * 2.2) { continue; }

      var near = 1 - gap / (reach * 2.2);
      var soon = 1 - t / LOOKAHEAD;                  // 코앞의 것이 더 무섭다
      var weight = (0.2 + 0.8 * soon * soon) * (1 - dy / span);
      var cost = near * near * weight;
      if (gap < reach && dy < HIT_Y) { cost += 1.6 * weight; }   // 맞는 자리는 확실히 버린다
      if (cost > worst) { worst = cost; }
    }
    return worst;
  }

  /** 빔 아래에 서면 끌려간다 — 듀얼이면 빔이 오지 않으므로 셈하지 않는다. */
  function beamCost(beam, x, half) {
    var reach = beam.halfWidth + half;
    var gap = Math.abs(beam.x - x);
    if (gap >= reach * 1.5) { return 0; }
    return 1.4 * (1 - Math.min(1, gap / (reach * 1.5)));
  }

  function aligned(muzzles, tx) {
    for (var i = 0; i < muzzles.length; i++) {
      if (Math.abs(muzzles[i] - tx) <= AIM_WINDOW) { return true; }
    }
    return false;
  }

  function muzzlesAt(x, dual) {
    return dual ? [x - DUAL_OFFSET, x + DUAL_OFFSET] : [x];
  }

  var Autopilot = {
    SAMPLE_STEP: SAMPLE_STEP,
    MOVE_SPEED: MOVE_SPEED,
    TIME_STEP: TIME_STEP,
    AIM_WINDOW: AIM_WINDOW,
    LOOKAHEAD: LOOKAHEAD,

    /**
     * 후보 자리 하나의 점수. 클수록 좋은 자리다.
     * @param view 이 프레임에 보이는 것 — {x, y, half, dual, W, threats, targets, rescues, beams}
     * @param x 살펴볼 자리
     */
    score: function (view, x) {
      var i;
      var value = 0;

      for (i = 0; i < view.threats.length; i++) {
        value -= DODGE_WEIGHT * threatCost(view.threats[i], view, x);
      }

      if (!view.dual) {
        for (i = 0; i < view.beams.length; i++) {
          value -= DODGE_WEIGHT * beamCost(view.beams[i], x, view.half);
        }
      }

      var muzzles = muzzlesAt(x, view.dual);

      // 되찾을 아군은 쏘지 말고 몸으로 받는다 — 듀얼이 되면 화력이 두 배다
      for (i = 0; i < view.rescues.length; i++) {
        value += 14 * PULL_HALF / (PULL_HALF + Math.abs(view.rescues[i].x - x));
      }

      // 표적은 멀어도 끌린다 — 인력이 어느 거리에서 뚝 끊기면 한쪽에 몰린 편대를
      // 영영 쫓아가지 않고 제자리에 선다.
      for (i = 0; i < view.targets.length; i++) {
        var tg = view.targets[i];
        var worth = tg.flying ? 2.4 : 1;
        var best = Infinity;
        for (var m = 0; m < muzzles.length; m++) {
          best = Math.min(best, Math.abs(muzzles[m] - tg.x));
        }
        value += worth * PULL_HALF / (PULL_HALF + best);
        if (best <= AIM_WINDOW) { value += worth * 0.5; }   // 총구에 정확히 걸리면 덤
      }

      value -= TRAVEL_COST * Math.abs(x - view.x);
      return value;
    },

    /**
     * 이 프레임의 판단.
     * @returns {aim, fire} — aim 은 서고 싶은 x, fire 는 지금 쏠 것인가
     */
    decide: function (view) {
      var lo = view.half + 2;
      var hi = view.W - view.half - 2;
      var bestX = view.x;
      var bestScore = -Infinity;

      // 지금 서 있는 자리도 후보에 넣는다 — 격자에 없으면 가만히 있는 선택을 못 한다
      for (var x = lo - SAMPLE_STEP; x <= hi + SAMPLE_STEP; x += SAMPLE_STEP) {
        var at = x < lo ? view.x : Math.min(hi, Math.max(lo, x));
        var s = Autopilot.score(view, at);
        if (s > bestScore) {
          bestScore = s;
          bestX = at;
        }
      }

      // 지금 서 있는 자리 기준으로 쏠지 정한다 — 목표 자리는 아직 도착하지 않았다
      var muzzles = muzzlesAt(view.x, view.dual);
      var fire = false;
      for (var i = 0; i < view.targets.length; i++) {
        if (aligned(muzzles, view.targets[i].x)) {
          fire = true;
          break;
        }
      }
      for (var j = 0; j < view.rescues.length && fire; j++) {
        // 아군이 총구 앞에 있으면 참는다
        if (aligned(muzzles, view.rescues[j].x) && view.rescues[j].y < view.y) { fire = false; }
      }

      return { aim: bestX, fire: fire };
    }
  };

  root.Galaga = root.Galaga || {};
  root.Galaga.Autopilot = Autopilot;
})(typeof window !== 'undefined' ? window : this);
