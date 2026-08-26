// 개체 — 파이터, 적, 탄, 폭발.
//
// 「어떻게 움직이는가」가 여기 있고, 「누가 언제 나오는가」는 stage.js 에 있다.
// 적은 상태기계 하나로 돈다: 진입 → 자리로 붙기 → 편대 → (강하 | 빔) → 복귀 → 편대.

(function (root) {
  'use strict';

  var Paths = root.Galaga.Paths;

  var W = Paths.W;
  var H = Paths.H;

  var PLAYER_Y = 254;
  var PLAYER_SPEED = 1.55;
  var DUAL_OFFSET = 8;
  // 탄속은 「동시 2발」 제한과 한 몸이다. 느린 탄은 제한을 계속 채워 두어
  // 발사 키를 누르고 있어도 다음 발이 안 나가게 만든다 — 4.4 일 때는 화면을
  // 가로지르는 데 58프레임이 걸려 안 맞히면 초당 2발이 한계였다. 10 이면 25프레임이다.
  // ★이 속도에서는 점 판정이 적을 건너뛴다. shotSweep() 이 지나온 구간으로 판정한다.
  var SHOT_SPEED = 10;
  var FIRE_COOLDOWN = 4;      // 프레임 — 자리가 비는 즉시 다음 발이 나가도록
  var RESPAWN_DELAY = 96;
  var INVULN_FRAMES = 96;

  // 빔은 플레이어가 서는 줄(y=254)까지 닿아야 한다 — 안 닿으면 포획이 영영 일어나지 않는다.
  var BEAM_H = 122;           // 트랙터 빔의 길이
  var BEAM_HALF = 27;         // 빔 아래쪽 반폭
  var BEAM_GROW = 34;
  var BEAM_HOLD = 74;
  var BEAM_FADE = 30;
  var BEAM_STOP_Y = 140;      // 보스가 빔을 쏘려고 멈추는 높이

  var ANIM_PERIOD = 16;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function overlap(a, b) {
    return Math.abs(a.x - b.x) * 2 < (a.w + b.w) && Math.abs(a.y - b.y) * 2 < (a.h + b.h);
  }

  // ---- 파이터 ---------------------------------------------------------------

  function createPlayer() {
    return {
      x: W / 2,
      y: PLAYER_Y,
      dual: false,
      state: 'idle',      // idle | active | dying | captured | waiting
      timer: 0,
      invuln: 0,
      cooldown: 0,
      capturedBy: null    // 나를 끌고 간 보스
    };
  }

  function playerHalfWidth(p) { return p.dual ? DUAL_OFFSET + 7 : 7; }

  /** 피격 판정용 상자. 듀얼이면 두 개다 — 폭이 두 배라는 것이 곧 위험이다. */
  function playerBoxes(p) {
    if (!p.dual) { return [{ x: p.x, y: p.y, w: 11, h: 11 }]; }
    return [
      { x: p.x - DUAL_OFFSET, y: p.y, w: 11, h: 11 },
      { x: p.x + DUAL_OFFSET, y: p.y, w: 11, h: 11 }
    ];
  }

  /** 총구 위치. 듀얼은 두 곳에서 나간다. */
  function playerMuzzles(p) {
    if (!p.dual) { return [p.x]; }
    return [p.x - DUAL_OFFSET, p.x + DUAL_OFFSET];
  }

  function updatePlayer(p, input, world) {
    if (p.cooldown > 0) { p.cooldown--; }
    if (p.invuln > 0) { p.invuln--; }

    if (p.state === 'dying') {
      p.timer--;
      if (p.timer <= 0) { world.onPlayerGone(); }
      return;
    }
    if (p.state === 'captured' || p.state === 'waiting' || p.state === 'idle') {
      return;
    }

    var half = playerHalfWidth(p);
    if (input.aim !== null && input.aim !== undefined) {
      // 손가락으로 끌 때 — 목표 지점을 향해 따라간다
      var d = input.aim - p.x;
      var step = clamp(d, -PLAYER_SPEED * 2.6, PLAYER_SPEED * 2.6);
      p.x += step;
    } else {
      if (input.left) { p.x -= PLAYER_SPEED; }
      if (input.right) { p.x += PLAYER_SPEED; }
    }
    p.x = clamp(p.x, half + 2, W - half - 2);

    if (input.fire && p.cooldown === 0) {
      var muzzles = playerMuzzles(p);
      var limit = p.dual ? 4 : 2;
      if (world.shotCount() + muzzles.length <= limit) {
        muzzles.forEach(function (mx) { world.spawnShot(mx, p.y - 10); });
        p.cooldown = FIRE_COOLDOWN;
      }
    }
  }

  /** 맞았다. 듀얼이면 한 대만 잃는다. 반환값은 잔기를 소모했는지. */
  function hitPlayer(p) {
    if (p.dual) {
      p.dual = false;
      p.invuln = INVULN_FRAMES;
      return false;
    }
    p.state = 'dying';
    p.timer = RESPAWN_DELAY;
    return true;
  }

  // ---- 탄 -------------------------------------------------------------------

  function createShot(x, y) {
    return { x: x, y: y, prevY: y, vy: -SHOT_SPEED, dead: false };
  }

  function updateShot(s) {
    s.prevY = s.y;
    s.y += s.vy;
    if (s.y < -10) { s.dead = true; }
  }

  /**
   * 탄이 한 프레임에 지나온 구간을 감싸는 상자.
   *
   * ★한 점으로 판정하면 빠른 탄이 적을 통과한다 — 탄 9px, 적 12px 이라 판정 창이
   *   10.5px 뿐이어서, 그보다 멀리 움직인 프레임에서는 겹치는 순간이 아예 없다.
   *   지나온 구간 전체로 보면 속도를 올려도 놓치지 않는다.
   */
  function shotSweep(s) {
    var top = Math.min(s.y, s.prevY) - 4;
    var bottom = Math.max(s.y, s.prevY) + 4;
    return { x: s.x, y: (top + bottom) / 2, w: 3, h: bottom - top };
  }

  function createBullet(x, y, tx, ty, speed) {
    var dx = tx - x;
    var dy = Math.max(8, ty - y);
    var len = Math.hypot(dx, dy);
    return {
      x: x,
      y: y,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      dead: false
    };
  }

  function updateBullet(b) {
    b.x += b.vx;
    b.y += b.vy;
    if (b.y > H + 10 || b.x < -10 || b.x > W + 10) { b.dead = true; }
  }

  // ---- 폭발 -----------------------------------------------------------------

  function createExplosion(x, y, big) {
    return { x: x, y: y, frame: 0, tick: 0, big: !!big, dead: false };
  }

  function updateExplosion(e) {
    e.tick++;
    if (e.tick % 5 === 0) {
      e.frame++;
      var last = e.big ? 7 : 5;
      if (e.frame >= last) { e.dead = true; }
    }
  }

  // ---- 적 -------------------------------------------------------------------

  function createEnemy(slot) {
    return {
      kind: slot.kind,
      row: slot.row,
      col: slot.col,
      hx: slot.hx,
      hy: slot.hy,
      x: slot.hx,
      y: slot.hy,
      h: -Math.PI / 2,
      state: 'waiting',
      path: null,
      dist: 0,
      speed: 1.4,
      hp: slot.kind === 'boss' ? 2 : 1,
      hurt: false,
      anim: Math.floor(Math.random() * ANIM_PERIOD),
      dead: false,
      holding: false,      // 포획한 파이터를 달고 있는가
      escortOf: null,
      escorts: null,
      diveDir: 1,
      beamPhase: 0,
      beamTimer: 0,
      fireLock: 0
    };
  }

  function enemyBox(e) {
    return { x: e.x, y: e.y, w: e.kind === 'boss' ? 13 : 12, h: 12 };
  }

  function enemyFlying(e) {
    return e.state === 'diving' || e.state === 'beamdive' ||
           e.state === 'beaming' || e.state === 'returning' ||
           e.state === 'entering' || e.state === 'approach';
  }

  function sendEntering(e, path, offset, speed) {
    e.state = 'entering';
    e.path = path;
    e.dist = -offset;
    e.speed = speed;
    var p = Paths.at(path, 0);
    e.x = p.x;
    e.y = p.y;
    e.h = p.h;
  }

  function sendDiving(e, variant, dir, speed, formOffset) {
    e.state = 'diving';
    e.diveDir = dir;
    e.path = Paths.dive(variant, e.hx + formOffset, e.hy, dir);
    e.dist = 0;
    e.speed = speed;
    e.fireLock = 18;
  }

  function sendBeamDive(e, targetX, speed, formOffset) {
    e.state = 'beamdive';
    e.path = Paths.beamApproach(e.hx + formOffset, e.hy, targetX, BEAM_STOP_Y);
    e.dist = 0;
    e.speed = speed;
    e.beamPhase = 0;
    e.beamTimer = 0;
  }

  function sendHome(e, formOffset) {
    e.state = 'returning';
    e.path = Paths.reenter(e.x, e.hx + formOffset, e.hy);
    e.dist = 0;
  }

  /** 빔 원뿔. 꼭짓점은 보스 아래, 아래로 벌어진다. */
  function beamShape(e) {
    var grow;
    if (e.beamPhase === 0) { grow = e.beamTimer / BEAM_GROW; }
    else if (e.beamPhase === 1) { grow = 1; }
    else { grow = 1 - e.beamTimer / BEAM_FADE; }
    grow = clamp(grow, 0, 1);
    return {
      x: e.x,
      top: e.y + 7,
      height: BEAM_H * grow,
      halfWidth: BEAM_HALF * grow,
      grow: grow
    };
  }

  function beamCatches(shape, px, py) {
    if (shape.height < BEAM_H * 0.6) { return false; }
    var d = py - shape.top;
    if (d < 0 || d > shape.height) { return false; }
    var half = shape.halfWidth * (d / shape.height);
    return Math.abs(px - shape.x) <= half + 3;
  }

  /**
   * 적 하나를 한 프레임 굴린다.
   * world 는 다음을 준다: formOffset(), difficulty, player, spawnBullet(), onCapture(), onSettled()
   */
  function updateEnemy(e, world) {
    e.anim = (e.anim + 1) % ANIM_PERIOD;
    if (e.fireLock > 0) { e.fireLock--; }

    switch (e.state) {
      case 'waiting':
        break;

      case 'entering':
        e.dist += e.speed;
        if (e.dist >= 0) {
          var pe = Paths.at(e.path, e.dist);
          e.x = pe.x;
          e.y = pe.y;
          e.h = pe.h;
          if (Paths.ended(e.path, e.dist)) {
            e.path = Paths.approach(e.x, e.y, e.h, e.hx + world.formOffset(), e.hy);
            e.dist = 0;
            e.state = 'approach';
          }
        }
        break;

      case 'approach':
        e.dist += e.speed;
        var pa = Paths.at(e.path, e.dist);
        e.x = pa.x;
        e.y = pa.y;
        e.h = pa.h;
        if (Paths.ended(e.path, e.dist)) {
          e.state = 'formation';
          e.path = null;
          world.onSettled(e);
        }
        break;

      case 'formation':
        e.x = e.hx + world.formOffset();
        e.y = e.hy;
        e.h = -Math.PI / 2;
        break;

      case 'diving':
        e.dist += e.speed;
        var pd = Paths.at(e.path, e.dist);
        e.x = pd.x;
        e.y = pd.y;
        e.h = pd.h;
        maybeFire(e, world);
        if (e.y > H + 16) { sendHome(e, world.formOffset()); }
        break;

      case 'beamdive':
        e.dist += e.speed;
        var pb = Paths.at(e.path, e.dist);
        e.x = pb.x;
        e.y = pb.y;
        e.h = pb.h;
        if (Paths.ended(e.path, e.dist)) {
          e.state = 'beaming';
          e.beamPhase = 0;
          e.beamTimer = 0;
          e.h = -Math.PI / 2;
          world.onBeamOpen(e);
        }
        break;

      case 'beaming':
        e.h = -Math.PI / 2;
        e.beamTimer++;
        if (e.beamPhase === 0 && e.beamTimer >= BEAM_GROW) { e.beamPhase = 1; e.beamTimer = 0; }
        else if (e.beamPhase === 1 && e.beamTimer >= BEAM_HOLD) { e.beamPhase = 2; e.beamTimer = 0; }
        else if (e.beamPhase === 2 && e.beamTimer >= BEAM_FADE) {
          sendHome(e, world.formOffset());
        }
        if (e.state === 'beaming' && e.beamPhase <= 1) {
          var p = world.player;
          if (p.state === 'active' && !p.dual && p.invuln === 0 &&
              beamCatches(beamShape(e), p.x, p.y)) {
            world.onCapture(e);
          }
        }
        break;

      case 'returning':
        e.dist += e.speed;
        var pr = Paths.at(e.path, e.dist);
        e.x = pr.x;
        e.y = pr.y;
        e.h = pr.h;
        if (Paths.ended(e.path, e.dist)) {
          e.state = 'formation';
          e.path = null;
        }
        break;

      case 'crossing':
        // 챌린지 스테이지 — 그냥 지나간다
        e.dist += e.speed;
        var pc = Paths.at(e.path, e.dist);
        e.x = pc.x;
        e.y = pc.y;
        e.h = pc.h;
        if (Paths.ended(e.path, e.dist)) { e.dead = true; }
        break;
    }
  }

  function maybeFire(e, world) {
    if (e.fireLock > 0) { return; }
    if (e.y > H - 60 || e.y < 12) { return; }
    var d = world.difficulty;
    if (Math.random() > d.fireChance) { return; }
    if (world.bulletCount() >= 8) { return; }
    var p = world.player;
    world.spawnBullet(e.x, e.y + 8, p.x, p.y, d.bulletSpeed);
    e.fireLock = 24;
  }

  /**
   * 되찾으러 내려오는 아군. 적처럼 길을 따라 내려오지만 쏘지 않는다.
   * 플레이어 쪽으로 절반쯤 다가올 뿐 끝까지 따라오지는 않는다 — 나머지는 직접 가서 받아야 한다.
   */
  function createRescue(x, y, targetX) {
    var lean = x + clamp(targetX - x, -44, 44);
    return {
      kind: 'captured',
      x: x,
      y: y,
      h: Math.PI / 2,
      path: Paths.beamApproach(x, y, lean, H + 30),
      dist: 0,
      speed: 1.05,
      dead: false,
      anim: 0
    };
  }

  function updateRescue(r) {
    r.dist += r.speed;
    var p = Paths.at(r.path, r.dist);
    r.x = p.x;
    r.y = p.y;
    r.h = p.h;
    if (r.y > H + 16) { r.dead = true; }
  }

  var Entities = {
    W: W,
    H: H,
    PLAYER_Y: PLAYER_Y,
    DUAL_OFFSET: DUAL_OFFSET,
    INVULN_FRAMES: INVULN_FRAMES,
    RESPAWN_DELAY: RESPAWN_DELAY,
    BEAM_H: BEAM_H,
    BEAM_HALF: BEAM_HALF,
    BEAM_GROW: BEAM_GROW,
    BEAM_HOLD: BEAM_HOLD,
    BEAM_FADE: BEAM_FADE,
    BEAM_STOP_Y: BEAM_STOP_Y,
    ANIM_PERIOD: ANIM_PERIOD,

    clamp: clamp,
    overlap: overlap,

    createPlayer: createPlayer,
    updatePlayer: updatePlayer,
    hitPlayer: hitPlayer,
    playerBoxes: playerBoxes,
    playerMuzzles: playerMuzzles,
    playerHalfWidth: playerHalfWidth,

    createShot: createShot,
    updateShot: updateShot,
    shotSweep: shotSweep,
    createBullet: createBullet,
    updateBullet: updateBullet,

    createExplosion: createExplosion,
    updateExplosion: updateExplosion,

    createEnemy: createEnemy,
    updateEnemy: updateEnemy,
    enemyBox: enemyBox,
    enemyFlying: enemyFlying,
    sendEntering: sendEntering,
    sendDiving: sendDiving,
    sendBeamDive: sendBeamDive,
    sendHome: sendHome,
    beamShape: beamShape,
    beamCatches: beamCatches,

    createRescue: createRescue,
    updateRescue: updateRescue
  };

  root.Galaga = root.Galaga || {};
  root.Galaga.Entities = Entities;
})(typeof window !== 'undefined' ? window : this);
