// 점수 · 엑스트라 기체 · 스테이지 플래그 · 명중률.
//
// 전부 순수 함수다. 게임 상태를 들고 있지 않으므로 tests.html 에서 그대로 검사한다.

(function (root) {
  'use strict';

  // 편대에 앉아 있을 때 / 날고 있을 때
  var TABLE = {
    zako: { formation: 50, flying: 100 },
    goei: { formation: 80, flying: 160 },
    boss: { formation: 150, flying: 400 }
  };

  // 보스는 호위를 몇 기 데리고 나왔느냐로 값이 뛴다
  var BOSS_ESCORT = [400, 800, 1600];

  var CAPTURED_FIGHTER = 1000;

  var EXTRA_FIRST = 20000;
  var EXTRA_EVERY = 70000;

  var FLAG_KINDS = [50, 30, 20, 10, 5, 1];

  // 원작의 스테이지 카운터는 8비트다. 255 판을 깨면 0 으로 넘어간다.
  var MAX_STAGE = 255;

  // 배속 상한 — 이보다 빠르면 한 화면에 60프레임 넘게 몰려 그림이 튄다
  var MAX_SPEED = 16;

  var Scoring = {
    TABLE: TABLE,
    BOSS_ESCORT: BOSS_ESCORT,
    CAPTURED_FIGHTER: CAPTURED_FIGHTER,
    EXTRA_FIRST: EXTRA_FIRST,
    EXTRA_EVERY: EXTRA_EVERY,
    FLAG_KINDS: FLAG_KINDS,
    MAX_STAGE: MAX_STAGE,
    MAX_SPEED: MAX_SPEED,
    CHALLENGE_PERFECT: 10000,
    CHALLENGE_PER_HIT: 100,

    /**
     * 격추 점수.
     * @param kind 'zako'|'goei'|'boss'
     * @param flying 편대를 떠나 날고 있었는가
     * @param escorts 보스가 데리고 나온 살아 있는 호위 수 (0~2)
     */
    kill: function (kind, flying, escorts) {
      var row = TABLE[kind];
      if (!row) { return 0; }
      if (!flying) { return row.formation; }
      if (kind !== 'boss') { return row.flying; }
      var n = Math.max(0, Math.min(BOSS_ESCORT.length - 1, escorts || 0));
      return BOSS_ESCORT[n];
    },

    /**
     * 점수가 before 에서 after 로 올랐을 때 늘어나는 잔기 수.
     * 20,000 에서 한 번, 이후 70,000 마다.
     */
    extraLives: function (before, after) {
      return Scoring.extraCount(after) - Scoring.extraCount(before);
    },

    extraCount: function (score) {
      if (score < EXTRA_FIRST) { return 0; }
      return 1 + Math.floor((score - EXTRA_FIRST) / EXTRA_EVERY);
    },

    /**
     * 하단에 쌓을 플래그. 큰 것부터 채운다.
     * 예) 스테이지 47 → 50 은 못 쓰고 30 하나, 10 하나, 5 하나, 1 두 개.
     */
    flags: function (stage) {
      var left = Math.max(0, stage);
      var out = [];
      FLAG_KINDS.forEach(function (v) {
        while (left >= v) {
          out.push(v);
          left -= v;
        }
      });
      return out;
    },

    /**
     * 시작 판으로 쓸 수 있는 값인지 본다 — 0~255 의 정수만 통과한다.
     * URL 의 ?stage= 처럼 밖에서 들어온 값을 거르는 자리다.
     * @returns 판 번호, 쓸 수 없는 값이면 null
     */
    parseStage: function (value) {
      if (value === null || value === undefined || value === '') { return null; }
      var n = Number(value);
      if (!isFinite(n) || Math.floor(n) !== n) { return null; }
      if (n < 0 || n > MAX_STAGE) { return null; }
      return n;
    },

    /**
     * 배속으로 쓸 수 있는 값인지 본다 — 1~16 의 정수만 통과한다.
     * @returns 배속, 쓸 수 없는 값이면 null
     */
    parseSpeed: function (value) {
      if (value === null || value === undefined || value === '') { return null; }
      var n = Number(value);
      if (!isFinite(n) || Math.floor(n) !== n) { return null; }
      if (n < 1 || n > MAX_SPEED) { return null; }
      return n;
    },

    /**
     * 다음 판 번호. 카운터가 8비트라 255 다음은 0 이고(STAGE 0), 그 뒤는 다시 1 이다.
     * 원작의 롤오버 버그를 그대로 흉내 낸다.
     */
    nextStage: function (stage) {
      return stage >= MAX_STAGE ? 0 : stage + 1;
    },

    /** 챌린지 스테이지는 3, 그 뒤로 네 판마다 온다. */
    isChallenge: function (stage) {
      return stage >= 3 && (stage - 3) % 4 === 0;
    },

    challengeBonus: function (hits) {
      if (hits >= 40) { return Scoring.CHALLENGE_PERFECT; }
      return hits * Scoring.CHALLENGE_PER_HIT;
    },

    /** 명중률(%) — 소수 첫째 자리까지. 쏜 적이 없으면 0. */
    accuracy: function (shots, hits) {
      if (!shots) { return 0; }
      return Math.round((hits / shots) * 1000) / 10;
    },

    /** 난이도 — 판이 오를수록 자주, 빠르게 내려온다. */
    difficulty: function (stage) {
      // 롤오버한 0 판은 255 판의 난이도를 그대로 물려받는다 — 원작 최고 난이도 설정과 같다.
      var n = stage === 0 ? MAX_STAGE + 1 : stage;
      var t = Math.max(0, Math.min(1, (n - 1) / 24));
      return {
        diveInterval: Math.round(96 - 56 * t),   // 강하 사이 프레임 수
        diveSpeed: 1.35 + 0.75 * t,              // 강하 속도(px/프레임)
        entrySpeed: 2.0 + 0.5 * t,
        bulletSpeed: 1.7 + 0.9 * t,
        fireChance: 0.012 + 0.026 * t,           // 강하 중 프레임당 발사 확률
        maxDivers: 2 + Math.floor(t * 4),
        beamChance: 0.35 + 0.25 * t              // 보스가 강하 대신 빔을 고를 확률
      };
    }
  };

  root.Galaga = root.Galaga || {};
  root.Galaga.Scoring = Scoring;
})(typeof window !== 'undefined' ? window : this);
