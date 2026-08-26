// 스테이지 — 누가 언제 나오는가.
//
// 판 하나는 세 마디로 흐른다: 다섯 무리가 날아 들어오고(entering),
// 다 앉으면 번갈아 내려오고(battle), 다 잡히면 끝난다(clear).
// 챌린지 스테이지는 편대를 만들지 않고 여덟 무리가 지나가기만 한다.

(function (root) {
  'use strict';

  var Paths = root.Galaga.Paths;
  var Ent = root.Galaga.Entities;
  var Scoring = root.Galaga.Scoring;

  var WAVE_GAP = 74;          // 무리 사이 간격(프레임)
  var ENTER_STAGGER = 20;     // 같은 무리 안에서 한 기씩 벌리는 간격
  var SWAY_PERIOD = 200;      // 편대가 좌우로 한 번 왕복하는 프레임 수

  var CH_GROUP_GAP = 62;
  var CH_STAGGER = 15;
  var CH_PER_GROUP = 5;

  function create(number) {
    var challenge = Scoring.isChallenge(number);
    var st = {
      number: number,
      challenge: challenge,
      phase: 'entering',
      enemies: [],
      rescues: [],
      waveIndex: 0,
      waveTimer: 0,
      released: 0,
      total: 40,
      settled: 0,
      sway: 0,
      diveTimer: 90,
      hits: 0,
      clearTimer: 0,
      beamer: null
    };
    if (!challenge) {
      Paths.slots().forEach(function (slot) {
        st.enemies.push(Ent.createEnemy(slot));
      });
    }
    return st;
  }

  /** 편대 전체의 좌우 흔들림. 남은 적이 적을수록 크게 흔들린다. */
  function formOffset(st) {
    if (st.challenge) { return 0; }
    var alive = aliveInFormation(st);
    var ratio = alive / 40;
    var amp = 5 + 11 * (1 - ratio);
    return Math.sin(st.sway / SWAY_PERIOD * Math.PI * 2) * amp;
  }

  function aliveInFormation(st) {
    var n = 0;
    for (var i = 0; i < st.enemies.length; i++) {
      if (!st.enemies[i].dead) { n++; }
    }
    return n;
  }

  function aliveCount(st) {
    return aliveInFormation(st);
  }

  function slotOf(st, row, col) {
    for (var i = 0; i < st.enemies.length; i++) {
      var e = st.enemies[i];
      if (!e.dead && e.row === row && e.col === col) { return e; }
    }
    return null;
  }

  // ---- 진입 ------------------------------------------------------------------

  function launchWave(st, world) {
    var wave = Paths.WAVES[st.waveIndex];
    if (!wave) { return; }
    var path = Paths.entry(wave.path);
    var speed = world.difficulty.entrySpeed;
    wave.slots.forEach(function (rc, k) {
      var e = slotOf(st, rc[0], rc[1]);
      if (!e) { return; }
      Ent.sendEntering(e, path, k * ENTER_STAGGER, speed);
      st.released++;
    });
    st.waveIndex++;
    st.waveTimer = WAVE_GAP;
  }

  function launchChallengeGroup(st, world) {
    var g = st.waveIndex;
    var path = Paths.challenge(g);
    var kinds = ['zako', 'goei', 'boss', 'goei', 'zako', 'goei', 'zako', 'boss'];
    var kind = kinds[g % kinds.length];
    for (var k = 0; k < CH_PER_GROUP; k++) {
      var e = Ent.createEnemy({ kind: kind, row: 0, col: 0, hx: 112, hy: 60 });
      e.hp = 1;                       // 챌린지에서는 보스도 한 방이다
      e.state = 'crossing';
      e.path = path;
      e.dist = -k * CH_STAGGER;
      e.speed = world.difficulty.entrySpeed + 0.35;
      var p = Paths.at(path, 0);
      e.x = p.x;
      e.y = p.y;
      e.h = p.h;
      st.enemies.push(e);
      st.released++;
    }
    st.waveIndex++;
    st.waveTimer = CH_GROUP_GAP;
  }

  // ---- 강하 고르기 -------------------------------------------------------------

  function formationList(st) {
    return st.enemies.filter(function (e) {
      return !e.dead && e.state === 'formation';
    });
  }

  function pickEscorts(st, boss) {
    // 보스 바로 아래 열의 고에이를 최대 두 기까지 데리고 나간다
    var out = [];
    var candidates = [
      slotOf(st, 1, boss.col), slotOf(st, 2, boss.col),
      slotOf(st, 1, boss.col - 1), slotOf(st, 1, boss.col + 1),
      slotOf(st, 2, boss.col - 1), slotOf(st, 2, boss.col + 1)
    ];
    for (var i = 0; i < candidates.length && out.length < 2; i++) {
      var c = candidates[i];
      if (c && c.state === 'formation' && !c.dead && c.kind === 'goei') { out.push(c); }
    }
    return out;
  }

  function launchDive(st, world) {
    var pool = formationList(st);
    if (pool.length === 0) { return; }
    var d = world.difficulty;

    var flying = st.enemies.filter(function (e) {
      return !e.dead && (e.state === 'diving' || e.state === 'beamdive' || e.state === 'beaming');
    });
    if (flying.length >= d.maxDivers) { return; }

    var offset = formOffset(st);
    var p = world.player;

    // 트랙터 빔 — 플레이어가 성하고 듀얼이 아닐 때만, 그리고 한 번에 하나만
    var beamActive = st.beamer && !st.beamer.dead &&
                     (st.beamer.state === 'beamdive' || st.beamer.state === 'beaming');
    if (!beamActive && p.state === 'active' && !p.dual && Math.random() < d.beamChance) {
      var bosses = pool.filter(function (e) { return e.kind === 'boss' && !e.holding; });
      if (bosses.length) {
        var boss = bosses[Math.floor(Math.random() * bosses.length)];
        Ent.sendBeamDive(boss, p.x, d.diveSpeed * 0.8, offset);
        boss.escorts = null;
        st.beamer = boss;
        return;
      }
    }

    var lead = pool[Math.floor(Math.random() * pool.length)];
    var variant = Math.floor(Math.random() * Paths.diveCount);
    // 화면 밖으로 나가지 않도록 안쪽으로 휘게 한다
    var dir = lead.hx < Paths.W / 2 ? 1 : -1;

    Ent.sendDiving(lead, variant, dir, d.diveSpeed, offset);
    world.onDive(lead);

    if (lead.kind === 'boss') {
      var escorts = pickEscorts(st, lead);
      lead.escorts = escorts;
      escorts.forEach(function (esc, i) {
        esc.state = 'diving';
        esc.path = lead.path;
        esc.dist = -(i + 1) * 15;
        esc.speed = lead.speed;
        esc.escortOf = lead;
        esc.fireLock = 24;
      });
    } else {
      lead.escorts = null;
      // 이따금 옆의 한 기가 따라 나선다
      if (Math.random() < 0.5) {
        var mates = pool.filter(function (e) {
          return e !== lead && e.row === lead.row && Math.abs(e.col - lead.col) <= 2;
        });
        if (mates.length) {
          var mate = mates[Math.floor(Math.random() * mates.length)];
          mate.state = 'diving';
          mate.path = lead.path;
          mate.dist = -16;
          mate.speed = lead.speed;
          mate.escortOf = null;
          mate.fireLock = 24;
        }
      }
    }
  }

  // ---- 한 프레임 --------------------------------------------------------------

  function update(st, world) {
    st.sway++;

    if (st.phase === 'entering') {
      st.waveTimer--;
      if (st.waveTimer <= 0) {
        if (st.challenge) {
          if (st.waveIndex < Paths.challengeCount) { launchChallengeGroup(st, world); }
          else { st.phase = 'battle'; }
        } else {
          if (st.waveIndex < Paths.WAVES.length) { launchWave(st, world); }
          else { st.phase = 'battle'; }
        }
      }
    } else if (st.phase === 'battle' && !st.challenge) {
      // 마지막 무리가 아직 들어오는 중이어도 강하는 시작된다 — 원작이 그랬다.
      // 자리에 앉은 적만 강하 대상이 되므로 진입과 겹쳐도 어그러지지 않는다.
      st.diveTimer--;
      if (st.diveTimer <= 0) {
        launchDive(st, world);
        st.diveTimer = world.difficulty.diveInterval;
      }
    }

    for (var i = 0; i < st.enemies.length; i++) {
      var e = st.enemies[i];
      if (e.dead) { continue; }
      Ent.updateEnemy(e, world);
    }

    for (var j = 0; j < st.rescues.length; j++) {
      if (!st.rescues[j].dead) { Ent.updateRescue(st.rescues[j]); }
    }
    st.rescues = st.rescues.filter(function (r) { return !r.dead; });

    if (st.challenge) {
      st.enemies = st.enemies.filter(function (e) { return !e.dead; });
      if (st.phase === 'battle' && st.enemies.length === 0) { st.phase = 'clear'; }
    } else if (aliveInFormation(st) === 0 && st.released > 0 && st.rescues.length === 0) {
      // 되찾을 아군이 아직 내려오는 중이면 판을 끝내지 않는다 — 받을 기회는 줘야 한다
      st.phase = 'clear';
    }
  }

  /** 잔기를 잃었을 때 — 날고 있던 적은 모두 제자리로 돌아간다. */
  function recall(st) {
    st.beamer = null;
    st.enemies.forEach(function (e) {
      if (e.dead || e.state === 'crossing') { return; }
      if (e.state === 'diving' || e.state === 'beamdive' || e.state === 'beaming') {
        Ent.sendHome(e, 0);
      }
      e.escorts = null;
      e.escortOf = null;
    });
  }

  /** 보스가 데리고 나온 살아 있는 호위 수 — 격추 점수를 정한다. */
  function livingEscorts(boss) {
    if (!boss.escorts) { return 0; }
    return boss.escorts.filter(function (e) {
      return e && !e.dead && (e.state === 'diving' || e.state === 'returning');
    }).length;
  }

  var Stage = {
    WAVE_GAP: WAVE_GAP,
    ENTER_STAGGER: ENTER_STAGGER,
    SWAY_PERIOD: SWAY_PERIOD,
    create: create,
    update: update,
    recall: recall,
    formOffset: formOffset,
    aliveCount: aliveCount,
    aliveInFormation: aliveInFormation,
    livingEscorts: livingEscorts,
    formationList: formationList
  };

  root.Galaga = root.Galaga || {};
  root.Galaga.Stage = Stage;
})(typeof window !== 'undefined' ? window : this);
