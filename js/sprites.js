// 도트 패턴 데이터와 스프라이트 캐시.
//
// 패턴은 문자열 배열이고 문자 한 자가 픽셀 하나다. '.' 은 투명, 나머지는 팔레트 키다.
// 부팅 때 각 패턴을 오프스크린 캔버스에 한 번 찍어 두고, 이후에는 drawImage 만 한다.
// 이 파일은 게임 규칙을 전혀 모른다 — 무엇을 어떻게 그리는지만 안다.

(function (root) {
  'use strict';

  var PALETTE = {
    w: '#ffffff',
    W: '#b8c0d0',
    r: '#ff3b30',
    d: '#a01008',
    y: '#ffd400',
    o: '#ff8c00',
    b: '#3a6bff',
    B: '#1030b0',
    c: '#00e6e6',
    g: '#30d030',
    m: '#ff54ff',
    p: '#9040ff',
    k: '#000000'
  };

  // 보스 갤러그는 한 대 맞으면 색이 바뀐다. 패턴은 하나만 두고 팔레트를 갈아 끼운다.
  var HIT_REMAP = { c: 'p', w: 'm' };

  var PATTERNS = {
    // 플레이어 파이터 — 흰 몸체에 붉은 날개
    fighter: [
      '................',
      '................',
      '.......ww.......',
      '.......ww.......',
      '......wwww......',
      '......wwww......',
      '......wwww......',
      '.....wwwwww.....',
      '.....wwwwww.....',
      '..r..wwwwww..r..',
      '..rr.wwwwww.rr..',
      '.rrrwwwwwwwwrrr.',
      '.rrrwwwwwwwwrrr.',
      '.rrrww.ww.wwrrr.',
      '.r.r...ww...r.r.',
      '................'
    ],

    // 자코(벌) — 파란 몸에 노란 날개. 두 프레임으로 날갯짓한다.
    zako0: [
      '................',
      '................',
      '....y......y....',
      '....yy....yy....',
      '.....yy..yy.....',
      '......bbbb......',
      '.....bbbbbb.....',
      '....bbwbbwbb....',
      '....bbwbbwbb....',
      '.....bbbbbb.....',
      '....yybbbbyy....',
      '...yy.bbbb.yy...',
      '...y..b..b..y...',
      '......b..b......',
      '................',
      '................'
    ],
    zako1: [
      '................',
      '................',
      '................',
      '...yy......yy...',
      '....yy....yy....',
      '......bbbb......',
      '.....bbbbbb.....',
      '....bbwbbwbb....',
      '....bbwbbwbb....',
      '.....bbbbbb.....',
      '.....bbbbbb.....',
      '...yyybbbbyyy...',
      '..yy..b..b..yy..',
      '......b..b......',
      '................',
      '................'
    ],

    // 고에이(나비) — 붉은 몸에 푸른 아랫날개
    goei0: [
      '................',
      '......r..r......',
      '.....rr..rr.....',
      '....rrr..rrr....',
      '...rrrrrrrrrr...',
      '..rrwwrrrrwwrr..',
      '..rrwwrrrrwwrr..',
      '...rrrrrrrrrr...',
      '....rrrrrrrr....',
      '...rrbbbbbbrr...',
      '..rrbb.bb.bbrr..',
      '.rrbb..bb..bbrr.',
      '.rr....bb....rr.',
      '........bb......',
      '................',
      '................'
    ],
    goei1: [
      '................',
      '................',
      '......r..r......',
      '.....rr..rr.....',
      '....rrrrrrrr....',
      '...rrwwrrwwrr...',
      '...rrwwrrwwrr...',
      '....rrrrrrrr....',
      '....rrrrrrrr....',
      '....bbbbbbbb....',
      '...bbb.bb.bbb...',
      '..bbb..bb..bbb..',
      '..bb...bb...bb..',
      '........bb......',
      '................',
      '................'
    ],

    // 보스 갤러그 — 두 대를 맞아야 죽는다
    boss0: [
      '................',
      '.....cccccc.....',
      '....cccccccc....',
      '...cc.cccc.cc...',
      '...cc.cccc.cc...',
      '..cccccccccccc..',
      '..ccwwccccwwcc..',
      '..ccwwccccwwcc..',
      '..cccccccccccc..',
      '...cccccccccc...',
      '...cc.cccc.cc...',
      '..ccc.cccc.ccc..',
      '..cc..cccc..cc..',
      '.cc...cccc...cc.',
      '.c.....cc.....c.',
      '................'
    ],
    boss1: [
      '................',
      '....cc....cc....',
      '....cccccccc....',
      '...cccccccccc...',
      '...cc.cccc.cc...',
      '..cccccccccccc..',
      '..ccwwccccwwcc..',
      '..ccwwccccwwcc..',
      '..cccccccccccc..',
      '...cccccccccc...',
      '...cc.cccc.cc...',
      '..ccc.cccc.ccc..',
      '..cc..cccc..cc..',
      '.cc...cccc...cc.',
      '.c.....cc.....c.',
      '................'
    ],

    // 탄
    shot: [
      '.w.',
      '.w.',
      '.w.',
      '.w.',
      '.r.',
      '.r.',
      '.d.',
      '.d.'
    ],
    ebullet: [
      '.b.',
      '.b.',
      'bwb',
      'bwb',
      'bwb',
      '.b.',
      '.b.'
    ]
  };

  // 보스의 피격 후 모습은 패턴을 그대로 두고 팔레트만 바꿔 만든다.
  function remap(pattern, table) {
    return pattern.map(function (row) {
      var out = '';
      for (var i = 0; i < row.length; i++) {
        var ch = row[i];
        out += (table[ch] || ch);
      }
      return out;
    });
  }
  PATTERNS.bossHit0 = remap(PATTERNS.boss0, HIT_REMAP);
  PATTERNS.bossHit1 = remap(PATTERNS.boss1, HIT_REMAP);

  // ---- 5×7 폰트 -------------------------------------------------------------
  // 한 글자는 7행이고 각 행은 5비트다(비트 4가 왼쪽 끝).
  var FONT = {
    '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
    '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
    '2': [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
    '3': [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
    '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
    '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
    '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
    '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
    '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
    '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
    'A': [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
    'B': [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
    'C': [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
    'D': [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
    'E': [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
    'F': [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
    'G': [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
    'H': [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
    'I': [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
    'J': [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
    'K': [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
    'L': [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
    'M': [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
    'N': [0x11, 0x11, 0x19, 0x15, 0x13, 0x11, 0x11],
    'O': [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
    'P': [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
    'Q': [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
    'R': [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
    'S': [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
    'T': [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
    'U': [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
    'V': [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
    'W': [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
    'X': [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
    'Y': [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
    'Z': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
    '-': [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00],
    '.': [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c],
    ',': [0x00, 0x00, 0x00, 0x00, 0x0c, 0x04, 0x08],
    ':': [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x00],
    '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
    '?': [0x0e, 0x11, 0x01, 0x02, 0x04, 0x00, 0x04],
    '/': [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
    '%': [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
    '*': [0x00, 0x0a, 0x04, 0x1f, 0x04, 0x0a, 0x00],
    '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
    ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
    '<': [0x02, 0x04, 0x08, 0x10, 0x08, 0x04, 0x02],
    '>': [0x08, 0x04, 0x02, 0x01, 0x02, 0x04, 0x08],
    '=': [0x00, 0x00, 0x1f, 0x00, 0x1f, 0x00, 0x00],
    '+': [0x00, 0x04, 0x04, 0x1f, 0x04, 0x04, 0x00],
    ' ': [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]
  };

  var GLYPH_W = 5;
  var GLYPH_H = 7;
  var ADVANCE = 6;

  var cache = {};        // 이름 → 캔버스
  var glyphCache = {};   // 색 → { 글자 → 캔버스 }
  var ready = false;

  function makeCanvas(w, h) {
    var cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return cv;
  }

  function bake(pattern) {
    var h = pattern.length;
    var w = pattern[0].length;
    var cv = makeCanvas(w, h);
    var g = cv.getContext('2d');
    for (var y = 0; y < h; y++) {
      var row = pattern[y];
      for (var x = 0; x < w; x++) {
        var ch = row[x];
        if (ch === '.') { continue; }
        var color = PALETTE[ch];
        if (!color) { continue; }
        g.fillStyle = color;
        g.fillRect(x, y, 1, 1);
      }
    }
    return cv;
  }

  function glyphsFor(color) {
    if (glyphCache[color]) { return glyphCache[color]; }
    var set = {};
    Object.keys(FONT).forEach(function (ch) {
      var rows = FONT[ch];
      var cv = makeCanvas(GLYPH_W, GLYPH_H);
      var g = cv.getContext('2d');
      g.fillStyle = color;
      for (var y = 0; y < GLYPH_H; y++) {
        for (var x = 0; x < GLYPH_W; x++) {
          if (rows[y] & (1 << (GLYPH_W - 1 - x))) { g.fillRect(x, y, 1, 1); }
        }
      }
      set[ch] = cv;
    });
    glyphCache[color] = set;
    return set;
  }

  var Sprites = {
    PALETTE: PALETTE,
    PATTERNS: PATTERNS,
    FONT: FONT,
    GLYPH_W: GLYPH_W,
    GLYPH_H: GLYPH_H,
    ADVANCE: ADVANCE,

    init: function () {
      if (ready) { return; }
      Object.keys(PATTERNS).forEach(function (name) {
        cache[name] = bake(PATTERNS[name]);
      });
      ready = true;
    },

    get: function (name) { return cache[name]; },

    /** 중심 좌표 기준으로 찍는다. angle 이 있으면 그 각도로 돌려 찍는다. */
    draw: function (ctx, name, cx, cy, angle) {
      var cv = cache[name];
      if (!cv) { return; }
      var hw = cv.width / 2;
      var hh = cv.height / 2;
      if (!angle) {
        ctx.drawImage(cv, Math.round(cx - hw), Math.round(cy - hh));
        return;
      }
      ctx.save();
      ctx.translate(Math.round(cx), Math.round(cy));
      ctx.rotate(angle);
      ctx.drawImage(cv, -hw, -hh);
      ctx.restore();
    },

    /** 글자를 찍고 그 폭을 돌려준다. align 은 'left'|'center'|'right'. */
    text: function (ctx, str, x, y, color, align) {
      str = String(str).toUpperCase();
      var set = glyphsFor(color || '#ffffff');
      var w = Sprites.textWidth(str);
      var sx = x;
      if (align === 'center') { sx = Math.round(x - w / 2); }
      else if (align === 'right') { sx = Math.round(x - w); }
      for (var i = 0; i < str.length; i++) {
        var cv = set[str[i]] || set[' '];
        ctx.drawImage(cv, sx + i * ADVANCE, Math.round(y));
      }
      return w;
    },

    textWidth: function (str) {
      var n = String(str).length;
      return n === 0 ? 0 : n * ADVANCE - 1;
    },

    /**
     * 폭발. 스프라이트 대신 매 프레임 그린다 — 갤러그 특유의 「퍼지는 조각」이라
     * 반지름과 조각 크기를 프레임에 따라 키우는 편이 데이터로 두는 것보다 정확하다.
     * frame 은 0..EXPLOSION_FRAMES-1.
     */
    explosion: function (ctx, cx, cy, frame, big) {
      var radii = big ? [2, 6, 10, 14, 18, 22, 26] : [2, 6, 10, 14, 18];
      var sizes = big ? [4, 4, 4, 3, 3, 2, 2] : [3, 3, 3, 2, 2];
      if (frame < 0 || frame >= radii.length) { return; }
      var r = radii[frame];
      var chunk = sizes[frame];
      var colors = ['#ffffff', '#ffd400', '#ff8c00', '#ff3b30', '#a01008', '#a01008', '#601008'];
      ctx.fillStyle = colors[Math.min(frame, colors.length - 1)];
      var arms = big ? 8 : 4;
      for (var i = 0; i < arms; i++) {
        var a = (i / arms) * Math.PI * 2 + Math.PI / 4;
        var x = Math.round(cx + Math.cos(a) * r - chunk / 2);
        var y = Math.round(cy + Math.sin(a) * r - chunk / 2);
        ctx.fillRect(x, y, chunk, chunk);
      }
      // 바깥으로 퍼져 나간 뒤에는 가운데가 비어야 「터졌다」로 보인다
      if (frame >= 1 && frame <= 2) {
        ctx.fillRect(Math.round(cx - 1), Math.round(cy - 1), 2, 2);
      }
    },

    EXPLOSION_FRAMES: 5,
    EXPLOSION_FRAMES_BIG: 7,

    /** 스테이지 플래그. 폴대와 삼각 페넌트를 그린다. 반환값은 차지한 폭. */
    flag: function (ctx, x, y, kind) {
      var spec = Sprites.FLAG_SPEC[kind];
      if (!spec) { return 0; }
      var w = spec.w;
      var h = spec.h;
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(x, y, 1, h);
      ctx.fillStyle = spec.color;
      for (var i = 0; i < h - 2; i++) {
        var len = Math.round((w - 1) * (1 - Math.abs(i - (h - 2) / 2) / ((h - 2) / 2)) * 0.6 + (w - 1) * 0.4);
        ctx.fillRect(x + 1, y + i, Math.max(1, len), 1);
      }
      ctx.fillStyle = spec.mark;
      ctx.fillRect(x + 2, y + Math.floor(h / 2) - 1, Math.max(1, w - 4), 1);
      return w + 1;
    },

    FLAG_SPEC: {
      50: { w: 9, h: 12, color: '#ff3b30', mark: '#ffd400' },
      30: { w: 8, h: 11, color: '#ff8c00', mark: '#ffffff' },
      20: { w: 8, h: 10, color: '#3a6bff', mark: '#ffffff' },
      10: { w: 7, h: 9, color: '#30d030', mark: '#ffffff' },
      5:  { w: 6, h: 8, color: '#00e6e6', mark: '#1030b0' },
      1:  { w: 5, h: 7, color: '#ffd400', mark: '#a01008' }
    }
  };

  root.Galaga = root.Galaga || {};
  root.Galaga.Sprites = Sprites;
})(typeof window !== 'undefined' ? window : this);
