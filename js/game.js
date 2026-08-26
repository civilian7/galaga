// 루프 · 상태기계 · 입력 · HUD · 그리기 지휘.
//
// 60fps 고정 타임스텝으로 돈다 — 원작이 프레임 단위로 굴렀으므로 이래야 궤적과
// 발사 간격이 원작과 같아진다. 화면이 120Hz 여도 게임 속도는 변하지 않는다.

(function (root) {
  'use strict';

  var G = root.Galaga;
  var S = G.Sprites;
  var P = G.Paths;
  var C = G.Scoring;
  var A = G.Audio;
  var E = G.Entities;
  var ST = G.Stage;
  var AP = G.Autopilot;

  var W = P.W;
  var H = P.H;
  var FRAME = 1000 / 60;
  var HI_KEY = 'galaga.hiscore';

  var canvas = null;
  var ctx = null;

  // ---- 판 상태 ---------------------------------------------------------------

  var mode = 'title';       // title | stageIntro | play | respawn | stageEnd | challengeEnd | dying | gameOver | results
  var modeTimer = 0;
  var resultsIdle = 0;
  var paused = false;
  var frame = 0;

  var score = 0;
  var high = 0;
  var lives = 0;
  var stageNo = 0;
  var startAt = 1;          // 새 게임이 시작하는 판 — URL 의 ?stage= 로 바꾼다
  var shotsFired = 0;
  var shotsHit = 0;
  var deaths = 0;           // 맞아서 기체를 잃은 횟수 — 관전 모드의 실력 눈금
  var hitsBy = {};          // 무엇에 맞았나 — 자동 조종을 손볼 때 보는 눈금

  var stage = null;
  var player = E.createPlayer();
  var shots = [];
  var bullets = [];
  var booms = [];
  var floaters = [];        // 점수가 잠깐 떠오르는 것
  var capture = null;       // 포획 연출 진행 상태

  var input = { left: false, right: false, fire: false, aim: null };
  var autoFire = false;
  var god = false;         // 관전 모드 — 자동으로 조종하고 잔기를 잃지 않는다
  var speed = 1;           // 배속 — 한 rAF 에서 몇 프레임을 돌릴 것인가
  var touching = false;

  // ---- 별밭 -----------------------------------------------------------------

  var STAR_COLORS = ['#ffffff', '#8fd0ff', '#ff8f8f', '#8fff9f', '#ffe98f', '#d0a0ff'];
  var stars = [];

  function initStars() {
    stars = [];
    for (var i = 0; i < 74; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        v: 0.24 + Math.random() * 0.62,
        c: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
        period: 60 + Math.floor(Math.random() * 130),
        phase: Math.floor(Math.random() * 200)
      });
    }
  }

  function updateStars() {
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      s.y += s.v;
      if (s.y > H) {
        s.y -= H;
        s.x = Math.random() * W;
      }
    }
  }

  function drawStars() {
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      if ((frame + s.phase) % s.period > s.period * 0.62) { continue; }
      ctx.fillStyle = s.c;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
  }

  // ---- 세계(적이 바깥과 이야기하는 창구) --------------------------------------

  var world = {
    player: player,
    difficulty: C.difficulty(1),
    formOffset: function () { return stage ? ST.formOffset(stage) : 0; },
    shotCount: function () { return shots.length; },
    bulletCount: function () { return bullets.length; },
    spawnShot: function (x, y) {
      shots.push(E.createShot(x, y));
      if (!stage || !stage.challenge) { shotsFired++; }
      A.fire();
    },
    spawnBullet: function (x, y, tx, ty, speed) {
      bullets.push(E.createBullet(x, y, tx, ty, speed));
    },
    onSettled: function () {},
    onDive: function () { A.dive(); },
    onBeamOpen: function () { A.beam(); },
    onCapture: function (boss) { beginCapture(boss); },
    onPlayerGone: function () { afterPlayerDeath(); }
  };

  // ---- 시작·진행 -------------------------------------------------------------

  function loadHigh() {
    try {
      var v = parseInt(root.localStorage.getItem(HI_KEY) || '0', 10);
      high = isNaN(v) ? 0 : v;
    } catch (err) {
      high = 0;
    }
  }

  function saveHigh() {
    try { root.localStorage.setItem(HI_KEY, String(high)); } catch (err) { /* 사생활 모드 — 그냥 넘어간다 */ }
  }

  function newGame() {
    score = 0;
    lives = 3;
    stageNo = startAt - 1;      // nextStage 가 한 칸 올려 startAt 이 된다 (0 판은 -1 에서 온다)
    shotsFired = 0;
    shotsHit = 0;
    deaths = 0;
    hitsBy = {};
    resultsIdle = 0;
    shots = [];
    bullets = [];
    booms = [];
    floaters = [];
    capture = null;
    player = E.createPlayer();
    world.player = player;
    nextStage();
    A.coin();
  }

  function nextStage() {
    stageNo = C.nextStage(stageNo);
    world.difficulty = C.difficulty(stageNo);
    stage = ST.create(stageNo);
    shots = [];
    bullets = [];
    player.state = 'waiting';
    player.x = W / 2;
    player.y = E.PLAYER_Y;
    mode = 'stageIntro';
    modeTimer = stage.challenge ? 132 : 108;
    if (stage.challenge) { A.challengeStart(); } else { A.stageStart(); }
  }

  function startPlay() {
    mode = 'play';
    player.state = 'active';
    player.invuln = 40;
    stage.waveTimer = 12;
  }

  function addScore(n) {
    var before = score;
    score += n;
    if (score > high) {
      high = score;
      saveHigh();
    }
    var gained = C.extraLives(before, score);
    if (gained > 0) {
      lives += gained;
      A.extraLife();
    }
  }

  function floater(x, y, text, color) {
    floaters.push({ x: x, y: y, text: String(text), color: color || '#ffffff', t: 46 });
  }

  // ---- 포획 -----------------------------------------------------------------

  function beginCapture(boss) {
    if (capture) { return; }
    capture = { boss: boss, t: 0, sx: player.x, sy: player.y };
    boss.holding = true;
    player.state = 'captured';
    player.capturedBy = boss;
    A.capture();
  }

  function updateCapture() {
    if (!capture) { return; }
    capture.t++;
    var boss = capture.boss;
    var t = Math.min(1, capture.t / 78);
    var tx = boss.x;
    var ty = boss.y + 16;
    player.x = capture.sx + (tx - capture.sx) * t;
    player.y = capture.sy + (ty - capture.sy) * t;
    if (capture.t >= 78) {
      capture = null;
      player.state = 'waiting';
      loseLife();
    }
  }

  function loseLife() {
    // 관전 모드에서는 폭발도 리스폰도 그대로 두되 잔기만 지킨다 — 판이 끊기지 않는다
    deaths++;
    if (!god) { lives--; }
    if (lives < 0) {
      endGame();
      return;
    }
    player.dual = false;
    player.x = W / 2;
    player.y = E.PLAYER_Y;
    player.state = 'waiting';
    player.invuln = E.INVULN_FRAMES;
    modeTimer = 70;
    mode = 'respawn';
    if (stage) { ST.recall(stage); }
  }

  function afterPlayerDeath() {
    loseLife();
  }

  function endGame() {
    mode = 'gameOver';
    modeTimer = 150;
    player.state = 'idle';
    A.gameOver();
  }

  // ---- 충돌 -----------------------------------------------------------------

  function enemyVisible(e) {
    if (e.dead || e.state === 'waiting') { return false; }
    if ((e.state === 'entering' || e.state === 'crossing') && e.dist < 0) { return false; }
    return true;
  }

  function killEnemy(e) {
    e.dead = true;
    booms.push(E.createExplosion(e.x, e.y, false));
    A.explodeEnemy();
    if (stage.beamer === e) { stage.beamer = null; }
    if (e.holding) {
      e.holding = false;
      stage.rescues.push(E.createRescue(e.x, e.y + 14, player.x));
    }
    // 데리고 나온 호위는 보스를 잃으면 흩어져 돌아간다
    if (e.escorts) {
      e.escorts.forEach(function (esc) {
        if (esc && !esc.dead) { esc.escortOf = null; }
      });
    }
  }

  function hitEnemy(e) {
    shotsHit += (stage.challenge ? 0 : 1);
    if (stage.challenge) {
      stage.hits++;
      killEnemy(e);
      return;
    }
    if (e.kind === 'boss' && e.hp > 1) {
      e.hp--;
      e.hurt = true;
      A.fire();
      return;
    }
    var flying = e.state !== 'formation';
    var escorts = e.kind === 'boss' ? ST.livingEscorts(e) : 0;
    var pts = C.kill(e.kind, flying, escorts);
    killEnemy(e);
    addScore(pts);
    if (pts >= 400) { floater(e.x, e.y, pts, e.kind === 'boss' ? '#00e6e6' : '#ffffff'); }
  }

  function collide() {
    var i;
    var j;

    // 내 탄 vs 적
    for (i = shots.length - 1; i >= 0; i--) {
      var s = shots[i];
      if (s.dead) { continue; }
      var sb = E.shotSweep(s);
      var struck = false;

      for (j = 0; j < stage.enemies.length; j++) {
        var e = stage.enemies[j];
        if (!enemyVisible(e)) { continue; }
        if (E.overlap(sb, E.enemyBox(e))) {
          hitEnemy(e);
          struck = true;
          break;
        }
      }
      if (struck) { s.dead = true; continue; }

      // 되찾으러 내려오는 아군을 쏘면 1000점 — 벌긴 하지만 손해다
      for (j = 0; j < stage.rescues.length; j++) {
        var r = stage.rescues[j];
        if (r.dead) { continue; }
        if (E.overlap(sb, { x: r.x, y: r.y, w: 12, h: 12 })) {
          r.dead = true;
          s.dead = true;
          booms.push(E.createExplosion(r.x, r.y, false));
          A.explodeEnemy();
          addScore(C.CAPTURED_FIGHTER);
          floater(r.x, r.y, C.CAPTURED_FIGHTER, '#ffd400');
          shotsHit++;
          break;
        }
      }
    }

    if (player.state !== 'active' || player.invuln > 0) { return; }
    var boxes = E.playerBoxes(player);

    // 적 탄 vs 나
    for (i = bullets.length - 1; i >= 0; i--) {
      var b = bullets[i];
      if (b.dead) { continue; }
      var bb = { x: b.x, y: b.y, w: 3, h: 7 };
      for (j = 0; j < boxes.length; j++) {
        if (E.overlap(bb, boxes[j])) {
          b.dead = true;
          strikePlayer(boxes[j], 'bullet');
          return;
        }
      }
    }

    // 내려오는 적 몸통 vs 나.
    // 챌린지 스테이지는 지나갈 뿐 해치지 않는다 — 원작에서도 여기서는 죽지 않는다.
    if (stage.challenge) { return; }
    for (j = 0; j < stage.enemies.length; j++) {
      var d = stage.enemies[j];
      if (!enemyVisible(d) || d.state === 'formation') { continue; }
      var db = E.enemyBox(d);
      for (i = 0; i < boxes.length; i++) {
        if (E.overlap(db, boxes[i])) {
          hitEnemy(d);
          strikePlayer(boxes[i], 'body');
          return;
        }
      }
    }

    // 되찾은 아군과 만나면 합체
    for (j = 0; j < stage.rescues.length; j++) {
      var rc = stage.rescues[j];
      if (rc.dead) { continue; }
      for (i = 0; i < boxes.length; i++) {
        if (E.overlap({ x: rc.x, y: rc.y, w: 17, h: 15 }, boxes[i])) {
          rc.dead = true;
          player.dual = true;
          player.invuln = 30;
          A.rescue();
          floater(player.x, player.y - 18, 'DUAL', '#00e6e6');
          return;
        }
      }
    }
  }

  function strikePlayer(box, cause) {
    hitsBy[cause] = (hitsBy[cause] || 0) + 1;
    booms.push(E.createExplosion(box.x, box.y, true));
    var lost = E.hitPlayer(player);
    if (lost) {
      A.explodePlayer();
      mode = 'dying';
    } else {
      A.explodeEnemy();
    }
  }

  // ---- 한 프레임 --------------------------------------------------------------

  function step() {
    frame++;
    updateStars();

    if (mode === 'title') {
      stepTitle();
      return;
    }
    if (mode === 'gameOver') {
      // 판은 계속 돌아간다 — 얼어붙은 화면 위에 GAME OVER 만 뜨면 어색하다
      if (stage) { ST.update(stage, world); }
      stepEffects();
      if (--modeTimer <= 0) { mode = 'results'; modeTimer = 60; }
      return;
    }
    if (mode === 'results') {
      if (modeTimer > 0) { modeTimer--; }
      else if (++resultsIdle > 780) { mode = 'title'; modeTimer = 0; resultsIdle = 0; A.intro(); }
      stepEffects();
      return;
    }

    if (mode === 'stageIntro') {
      stepEffects();
      if (--modeTimer <= 0) { startPlay(); }
      return;
    }

    if (mode === 'respawn') {
      ST.update(stage, world);
      stepEffects();
      if (--modeTimer <= 0) {
        mode = 'play';
        player.state = 'active';
      }
      return;
    }

    if (mode === 'stageEnd') {
      stepEffects();
      if (--modeTimer <= 0) { nextStage(); }
      return;
    }

    if (mode === 'challengeEnd') {
      stepEffects();
      if (--modeTimer <= 0) { nextStage(); }
      return;
    }

    // play · dying
    if (god && mode === 'play' && player.state === 'active') { flyForMe(); }

    if (player.state === 'captured') { updateCapture(); }
    else { E.updatePlayer(player, input, world); }

    ST.update(stage, world);
    stepEffects();

    if (mode === 'play' || mode === 'dying') { collide(); }

    if (stage.phase === 'clear' && mode === 'play') {
      if (stage.challenge) {
        var bonus = C.challengeBonus(stage.hits);
        addScore(bonus);
        mode = 'challengeEnd';
        modeTimer = 210;
        if (stage.hits >= 40) { A.perfect(); } else { A.challengeMiss(); }
      } else {
        mode = 'stageEnd';
        modeTimer = 130;
      }
    }
  }

  /**
   * 적이 앞으로 지나갈 자리를 경로에서 그대로 읽어 온다.
   * 강하는 곡선이라 진행 방향으로 직선을 그으면 크게 빗나간다 — 경로를 아는데 어림할 이유가 없다.
   */
  function flightAhead(e) {
    if (!e.path) { return null; }
    var out = [];
    var span = AP.LOOKAHEAD || 70;
    for (var t = 0; t <= span; t += AP.TIME_STEP) {
      var p = P.at(e.path, e.dist + e.speed * t);
      if (!p) { break; }
      out.push(p);
    }
    return out.length ? out : null;
  }

  /** 자동 조종에게 보여 줄 이 프레임의 화면. */
  function autoView() {
    var threats = [];
    var targets = [];
    var beams = [];
    var i;

    for (i = 0; i < bullets.length; i++) {
      var b = bullets[i];
      if (!b.dead) { threats.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: 2 }); }
    }

    for (i = 0; i < stage.enemies.length; i++) {
      var e = stage.enemies[i];
      if (!enemyVisible(e)) { continue; }
      targets.push({ x: e.x, y: e.y, flying: e.state !== 'formation' });

      // 챌린지 스테이지의 적은 지나갈 뿐 부딪혀도 해가 없다.
      // 내 줄을 이미 지난 적도 넣는다 — 강하 경로는 되올라오기도 한다.
      if (!stage.challenge && e.state !== 'formation' && e.y < player.y + 60) {
        threats.push({
          x: e.x,
          y: e.y,
          vx: Math.cos(e.h) * e.speed,
          vy: Math.sin(e.h) * e.speed,
          r: 7,
          pts: flightAhead(e)     // 경로를 아는 적은 어림하지 않는다
        });
      }
      if (e.state === 'beaming') { beams.push(E.beamShape(e)); }
    }

    var rescues = [];
    for (i = 0; i < stage.rescues.length; i++) {
      var r = stage.rescues[i];
      if (!r.dead) { rescues.push({ x: r.x, y: r.y }); }
    }

    return {
      x: player.x,
      y: player.y,
      half: player.dual ? 15 : 7,
      dual: player.dual,
      W: W,
      threats: threats,
      targets: targets,
      rescues: rescues,
      beams: beams
    };
  }

  function flyForMe() {
    var plan = AP.decide(autoView());
    input.left = false;
    input.right = false;
    input.aim = plan.aim;
    input.fire = plan.fire;
  }

  function stepEffects() {
    var i;
    for (i = 0; i < shots.length; i++) { E.updateShot(shots[i]); }
    shots = shots.filter(function (s) { return !s.dead; });
    for (i = 0; i < bullets.length; i++) { E.updateBullet(bullets[i]); }
    bullets = bullets.filter(function (b) { return !b.dead; });
    for (i = 0; i < booms.length; i++) { E.updateExplosion(booms[i]); }
    booms = booms.filter(function (b) { return !b.dead; });
    for (i = 0; i < floaters.length; i++) { floaters[i].t--; }
    floaters = floaters.filter(function (f) { return f.t > 0; });
  }

  function stepTitle() {
    modeTimer++;
  }

  // ---- 그리기 ----------------------------------------------------------------

  function enemySprite(e) {
    var f = e.anim < E.ANIM_PERIOD / 2 ? 0 : 1;
    if (e.kind === 'boss') { return (e.hp > 1 ? 'boss' : 'bossHit') + f; }
    if (e.kind === 'goei') { return 'goei' + f; }
    return 'zako' + f;
  }

  function drawBeam(e) {
    var sh = E.beamShape(e);
    if (sh.height < 2) { return; }
    var colors = ['#00e6e6', '#3a6bff', '#9040ff'];
    var scroll = Math.floor(frame / 2);
    for (var d = 0; d < sh.height; d += 2) {
      var half = sh.halfWidth * (d / E.BEAM_H);
      if (half < 0.5) { continue; }
      ctx.fillStyle = colors[(Math.floor(d / 2) + scroll) % colors.length];
      ctx.globalAlpha = 0.5 + 0.35 * sh.grow;
      ctx.fillRect(Math.round(sh.x - half), Math.round(sh.top + d), Math.round(half * 2), 2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(sh.x - sh.halfWidth), Math.round(sh.top + sh.height - 1),
                 Math.max(1, Math.round(sh.halfWidth * 2)), 1);
  }

  function drawPlayerShip(x, y, angle) {
    S.draw(ctx, 'fighter', x, y, angle);
  }

  function drawPlayer() {
    if (player.state === 'idle' || player.state === 'dying') { return; }
    if (player.state === 'waiting' && mode !== 'respawn') { return; }
    if (player.invuln > 0 && Math.floor(frame / 4) % 2 === 0 && player.state !== 'captured') { return; }
    if (player.state === 'captured') {
      // 빨려 올라가는 동안 빙글 돈다
      drawPlayerShip(player.x, player.y, capture ? capture.t * 0.22 : 0);
      return;
    }
    if (player.dual) {
      drawPlayerShip(player.x - E.DUAL_OFFSET, player.y, 0);
      drawPlayerShip(player.x + E.DUAL_OFFSET, player.y, 0);
    } else {
      drawPlayerShip(player.x, player.y, 0);
    }
  }

  function drawStage() {
    var i;
    var e;

    for (i = 0; i < stage.enemies.length; i++) {
      e = stage.enemies[i];
      if (!enemyVisible(e)) { continue; }
      if (e.state === 'beaming' || e.state === 'beamdive') { drawBeam(e); }
    }

    for (i = 0; i < stage.enemies.length; i++) {
      e = stage.enemies[i];
      if (!enemyVisible(e)) { continue; }
      S.draw(ctx, enemySprite(e), e.x, e.y, e.h + Math.PI / 2);
      // 끌려간 파이터는 보스 아래에 거꾸로 매달린다.
      // 아직 빨려 올라가는 중이라면 그리지 않는다 — 안 그러면 올라가는 기체와
      // 매달린 기체가 동시에 보여 두 대가 잡힌 것처럼 된다.
      if (e.holding && !(capture && capture.boss === e)) {
        S.draw(ctx, 'fighter', e.x, e.y + 15, Math.PI);
      }
    }

    for (i = 0; i < stage.rescues.length; i++) {
      var r = stage.rescues[i];
      if (r.dead) { continue; }
      S.draw(ctx, 'fighter', r.x, r.y, Math.PI);
    }
  }

  function drawHud() {
    var blink = Math.floor(frame / 24) % 2 === 0;
    if (blink || mode !== 'play') { S.text(ctx, '1UP', 10, 1, '#ff3b30'); }
    S.text(ctx, String(score), 68, 9, '#ffffff', 'right');
    S.text(ctx, 'HIGH SCORE', 130, 1, '#ff3b30');
    S.text(ctx, String(high), 159, 9, '#ffffff', 'center');

    // 남은 기체
    var shown = Math.min(lives, 6);
    for (var i = 0; i < shown; i++) {
      S.draw(ctx, 'fighter', 12 + i * 15, H - 8, 0);
    }
    if (lives > 6) { S.text(ctx, 'X' + lives, 12 + 6 * 15, H - 11, '#ffffff'); }

    // 스테이지 플래그 — 오른쪽에서 왼쪽으로 쌓는다
    var flags = C.flags(stageNo);
    var x = W - 3;
    for (var f = 0; f < flags.length && x > 100; f++) {
      var spec = S.FLAG_SPEC[flags[f]];
      x -= spec.w + 1;
      S.flag(ctx, x, H - spec.h - 2, flags[f]);
    }
  }

  function centerText(str, y, color) {
    S.text(ctx, str, W / 2, y, color, 'center');
  }

  function drawOverlays() {
    var i;
    for (i = 0; i < floaters.length; i++) {
      var f = floaters[i];
      ctx.globalAlpha = Math.min(1, f.t / 18);
      S.text(ctx, f.text, f.x, f.y - 4, f.color, 'center');
      ctx.globalAlpha = 1;
    }

    if (mode === 'stageIntro') {
      if (stage.challenge) {
        centerText('CHALLENGING STAGE', 130, '#ffd400');
      } else {
        centerText('STAGE ' + stageNo, 130, '#00e6e6');
      }
    }

    if (mode === 'respawn' && lives >= 0) {
      centerText('READY', 150, '#ff3b30');
    }

    if (mode === 'challengeEnd') {
      centerText('NUMBER OF HITS', 108, '#ffffff');
      centerText(String(stage.hits), 122, '#ffd400');
      if (stage.hits >= 40) {
        centerText('PERFECT !', 142, '#00e6e6');
        centerText('SPECIAL BONUS 10000 PTS', 156, '#ffd400');
      } else {
        centerText('BONUS ' + (stage.hits * 100) + ' PTS', 142, '#ffd400');
      }
    }

    if (mode === 'gameOver') {
      centerText('GAME OVER', 130, '#ff3b30');
    }

    if (mode === 'results') {
      centerText('-RESULTS-', 84, '#ffd400');
      S.text(ctx, 'SHOTS FIRED', 34, 108, '#ffffff');
      S.text(ctx, String(shotsFired), 190, 108, '#00e6e6', 'right');
      S.text(ctx, 'NUMBER OF HITS', 34, 124, '#ffffff');
      S.text(ctx, String(shotsHit), 190, 124, '#00e6e6', 'right');
      centerText('HIT-MISS RATIO  ' + C.accuracy(shotsFired, shotsHit).toFixed(1) + ' %', 148, '#ffd400');
      if (modeTimer <= 0 && Math.floor(frame / 22) % 2 === 0) {
        centerText('PRESS START', 190, '#ffffff');
      }
    }

    if (paused && mode === 'play') {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, W, H);
      centerText('PAUSE', 138, '#ffffff');
    }
  }

  function drawTitle() {
    // 큰 글자는 폰트를 두 배로 늘려 찍는다
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(W / 2, 40);
    ctx.scale(3, 3);
    S.text(ctx, 'GALAGA', 0, 0, '#ff3b30', 'center');
    ctx.restore();

    centerText('- SCORE -', 78, '#00e6e6');
    var rows = [
      { sprite: 'zako0', a: '50', b: '100' },
      { sprite: 'goei0', a: '80', b: '160' },
      { sprite: 'boss0', a: '150', b: '400' }
    ];
    for (var i = 0; i < rows.length; i++) {
      var y = 98 + i * 24;
      S.draw(ctx, rows[i].sprite, 62, y + 4, 0);
      S.text(ctx, rows[i].a, 118, y, '#ffffff', 'right');
      S.text(ctx, 'PTS', 122, y, '#ffffff');
      S.text(ctx, rows[i].b, 118, y + 9, '#ffd400', 'right');
      S.text(ctx, 'PTS', 122, y + 9, '#ffd400');
    }
    S.text(ctx, '800', 118, 98 + 2 * 24 + 18, '#ffd400', 'right');
    S.text(ctx, 'PTS', 122, 98 + 2 * 24 + 18, '#ffd400');
    S.text(ctx, '1600', 118, 98 + 2 * 24 + 27, '#ffd400', 'right');
    S.text(ctx, 'PTS', 122, 98 + 2 * 24 + 27, '#ffd400');

    if (Math.floor(modeTimer / 24) % 2 === 0) {
      centerText('PRESS START', 212, '#ffffff');
    }
    centerText('SPACE  OR  TAP SCREEN', 230, '#8b93a6');
    centerText('WEB REMAKE OF NAMCO 1981', 252, '#5a6070');
  }

  function render() {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
    drawStars();

    if (mode === 'title') {
      drawTitle();
      drawHudTitle();
      return;
    }

    // 결과 화면에서는 판을 걷어낸다 — 원작도 빈 화면에 성적만 띄운다
    if (stage && mode !== 'results') { drawStage(); }
    drawPlayer();

    var i;
    for (i = 0; i < shots.length; i++) { S.draw(ctx, 'shot', shots[i].x, shots[i].y, 0); }
    for (i = 0; i < bullets.length; i++) { S.draw(ctx, 'ebullet', bullets[i].x, bullets[i].y, 0); }
    for (i = 0; i < booms.length; i++) {
      S.explosion(ctx, booms[i].x, booms[i].y, booms[i].frame, booms[i].big);
    }

    drawHud();
    drawOverlays();
  }

  function drawHudTitle() {
    S.text(ctx, 'HIGH SCORE', 130, 1, '#ff3b30');
    S.text(ctx, String(high), 159, 9, '#ffffff', 'center');
  }

  // ---- 입력 -----------------------------------------------------------------

  function start() {
    A.wake();
    if (mode === 'title' || (mode === 'results' && modeTimer <= 0)) {
      newGame();
      return true;
    }
    return false;
  }

  /**
   * 누른 키가 무슨 역할인지 가려낸다.
   *
   * ★ev.code 를 먼저 본다 — 자판의 물리 위치라 입력기(IME)가 켜져 있어도 변하지 않는다.
   *   ev.key 로만 보면 한글 입력 상태에서 A·D 가 'ㅁ'·'ㅇ' 으로 들어와 조작이 통째로
   *   먹히지 않는다. code 가 없는 옛 브라우저를 위해 key 로도 한 번 더 본다.
   */
  function keyRole(ev) {
    switch (ev.code) {
      case 'ArrowLeft': case 'KeyA': return 'left';
      case 'ArrowRight': case 'KeyD': return 'right';
      case 'Space': return 'fire';
      case 'Enter': case 'NumpadEnter': return 'start';
      case 'KeyP': return 'pause';
      case 'KeyG': return 'god';
      default: break;
    }
    var k = ev.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { return 'left'; }
    if (k === 'ArrowRight' || k === 'd' || k === 'D') { return 'right'; }
    if (k === ' ' || k === 'Spacebar') { return 'fire'; }
    if (k === 'Enter') { return 'start'; }
    if (k === 'p' || k === 'P') { return 'pause'; }
    if (k === 'g' || k === 'G') { return 'god'; }
    return null;
  }

  function onKeyDown(ev) {
    var role = keyRole(ev);
    if (!role) { return; }

    if (role === 'left') { input.left = true; input.aim = null; }
    else if (role === 'right') { input.right = true; input.aim = null; }
    else if (role === 'fire') { input.fire = true; }
    else if (role === 'pause' && !ev.repeat && mode === 'play') { paused = !paused; }
    else if (role === 'god' && !ev.repeat) { Game.setGod(!god); }

    // 자동 반복으로 들어온 키로는 판을 새로 시작하지 않는다 —
    // 결과 화면에서 스페이스를 누르고 있으면 매 프레임 새 판이 열린다.
    if ((role === 'fire' || role === 'start') && !ev.repeat) {
      A.wake();
      start();
    }

    // 스페이스로 화면이 스크롤되거나, 포커스가 남은 상단 버튼이 다시 눌리지 않게 한다
    ev.preventDefault();
  }

  function onKeyUp(ev) {
    var role = keyRole(ev);
    if (role === 'left') { input.left = false; }
    else if (role === 'right') { input.right = false; }
    else if (role === 'fire') { input.fire = autoFire; }
  }

  /** 창이 포커스를 잃으면 keyup 이 오지 않는다 — 눌린 채로 남지 않게 털어 낸다. */
  function releaseAll() {
    input.left = false;
    input.right = false;
    input.aim = null;
    input.fire = autoFire;
    touching = false;
  }

  function canvasX(clientX) {
    var r = canvas.getBoundingClientRect();
    return (clientX - r.left) / r.width * W;
  }

  function onTouchStart(ev) {
    ev.preventDefault();
    A.wake();
    if (start()) { return; }
    touching = true;
    input.aim = canvasX(ev.touches[0].clientX);
    input.fire = true;
  }

  function onTouchMove(ev) {
    ev.preventDefault();
    if (!touching) { return; }
    input.aim = canvasX(ev.touches[0].clientX);
  }

  function onTouchEnd(ev) {
    ev.preventDefault();
    touching = false;
    input.aim = null;
    input.fire = autoFire;
  }

  // ---- 화면 맞추기 ------------------------------------------------------------

  function resize() {
    // 좁은 화면에서는 여백을 거의 두지 않는다 — 폭이 곧 화면 크기를 정하기 때문이다
    var pad = root.innerWidth < 520 ? 2 : 12;
    var availW = Math.max(160, root.innerWidth - pad * 2);
    var availH = Math.max(200, root.innerHeight - (canvas.parentElement.offsetTop || 0) - 24);
    var s = Math.min(availW / W, availH / H);
    if (s >= 2) { s = Math.floor(s); }
    s = Math.max(1, s);
    canvas.style.width = (W * s) + 'px';
    canvas.style.height = (H * s) + 'px';
  }

  // ---- 루프 -----------------------------------------------------------------

  var acc = 0;
  var last = 0;

  function loop(now) {
    root.requestAnimationFrame(loop);
    if (!last) { last = now; }
    var dt = now - last;
    last = now;
    if (dt > 250) { dt = 250; }       // 탭을 오래 떠나 있었으면 몰아서 돌리지 않는다
    acc += dt * speed;
    var guard = 0;
    while (acc >= FRAME && guard < 6 * speed) {
      acc -= FRAME;
      guard++;
      if (!paused) { step(); }
      else { frame++; }
    }
    render();
  }

  // ---- 바깥에서 부르는 것 ------------------------------------------------------

  var Game = {
    boot: function (canvasEl) {
      canvas = canvasEl;
      canvas.width = W;
      canvas.height = H;
      ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      S.init();
      initStars();
      loadHigh();

      root.addEventListener('keydown', onKeyDown);
      root.addEventListener('keyup', onKeyUp);
      root.addEventListener('blur', releaseAll);
      canvas.addEventListener('touchstart', onTouchStart, { passive: false });
      canvas.addEventListener('touchmove', onTouchMove, { passive: false });
      canvas.addEventListener('touchend', onTouchEnd, { passive: false });
      canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });
      canvas.addEventListener('mousedown', function () { A.wake(); start(); });
      root.addEventListener('resize', resize);
      root.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

      resize();
      root.requestAnimationFrame(loop);
    },

    newGame: function () {
      A.wake();
      newGame();
    },

    togglePause: function () {
      if (mode === 'play') { paused = !paused; }
      return paused;
    },

    setAutoFire: function (v) {
      autoFire = !!v;
      if (!touching) { input.fire = autoFire; }
      return autoFire;
    },

    autoFire: function () { return autoFire; },

    /**
     * 관전 모드. 켜면 자동으로 조종하고 잔기를 잃지 않아 멈출 때까지 판이 이어진다.
     * 맞는 것 자체는 그대로라 폭발도 리스폰도 보인다 — 자동 조종은 탄을 실제로 피한다.
     * @returns 켜졌는지
     */
    setGod: function (v) {
      god = !!v;
      if (!god) {
        input.aim = null;
        input.fire = autoFire;
      }
      return god;
    },

    god: function () { return god; },

    /**
     * 배속. 1~16 의 정수만 받고 그 밖의 값은 무시한다.
     * 한 화면에 여러 프레임을 몰아 돌릴 뿐이라 궤적과 발사 간격은 등속과 같다.
     * @returns 적용된 배속
     */
    setSpeed: function (v) {
      var n = C.parseSpeed(v);
      if (n !== null) { speed = n; }
      return speed;
    },

    speed: function () { return speed; },

    /**
     * 새 게임이 시작할 판을 정한다. 0~255 의 정수만 받고 그 밖의 값은 무시한다.
     * 이미 돌고 있는 판에는 영향이 없다 — 다음 새 게임부터 적용된다.
     * @returns 적용된 시작 판 번호
     */
    setStartStage: function (value) {
      var n = C.parseStage(value);
      if (n !== null) { startAt = n; }
      return startAt;
    },

    startStage: function () { return startAt; },
    playIntro: function () { A.wake(); A.intro(); },
    resize: resize,

    // 검사·디버깅용 창구
    debug: function () {
      return {
        mode: mode, frame: frame, stage: stage, player: player, score: score, lives: lives,
        stageNo: stageNo, shots: shots, bullets: bullets, high: high,
        shotsFired: shotsFired, shotsHit: shotsHit, deaths: deaths, hitsBy: hitsBy,
        god: god, speed: speed
      };
    },
    force: function (patch) {
      if (patch.stageNo !== undefined) { stageNo = patch.stageNo - 1; nextStage(); }
      if (patch.mode) { mode = patch.mode; }
      if (patch.lives !== undefined) { lives = patch.lives; }
      if (patch.dual !== undefined) { player.dual = patch.dual; }
    }
  };

  root.Galaga.Game = Game;
})(typeof window !== 'undefined' ? window : this);
