# GALAGA

A browser remake of Namco's 1981 arcade game. The formation flies in and takes its places,
a Boss Galaga stops overhead to open its tractor beam and hauls your fighter away, and
shooting that boss down wins it back as a dual fighter — the same game, not a game like it.

**▶ [Play it](https://civilian7.github.io/galaga/)**

<table>
  <tr>
    <td width="50%"><img src="docs/shots/shot-title.png" alt="Title screen listing what each enemy is worth"></td>
    <td width="50%"><img src="docs/shots/shot-formation.png" alt="Forty enemies in formation with two zako peeling off to dive"></td>
  </tr>
  <tr>
    <td align="center"><sub>The score chart, as on the cabinet</sub></td>
    <td align="center"><sub>Forty in formation, two peeling off</sub></td>
  </tr>
  <tr>
    <td><img src="docs/shots/shot-beam.png" alt="A Boss Galaga hauling the fighter up its tractor beam"></td>
    <td><img src="docs/shots/shot-results.png" alt="Results screen showing shots fired, hits and hit-miss ratio"></td>
  </tr>
  <tr>
    <td align="center"><sub>The beam taking the fighter &mdash; that costs a life</sub></td>
    <td align="center"><sub>Hit-miss ratio at the end, like the original</sub></td>
  </tr>
</table>

*[한국어 설명은 아래에](#갤러그)*

## What is in it

- **The original rules** — a 40-strong formation (20 zako · 16 goei · 4 bosses) arriving in
  five flights, diving attacks, the original score table, an extra fighter at 20,000 points
  and every 70,000 after that.
- **Tractor beam and dual fighter** — a boss stops and opens its beam; getting caught costs
  a life. Shoot that boss down and win the fighter back: twice the firepower, twice the hitbox.
- **Challenging stages** — stage 3, then every fourth stage. Forty enemies fly through without
  shooting back; clearing all forty pays 10,000.
- **Hit-miss ratio** — shots fired, hits and accuracy on the game-over screen, like the original.
- **The dots live in the source** — there is not one image file. Each 16×16 pattern is an array
  of strings, baked onto a canvas at boot.
- **No sound files either** — everything is synthesised with Web Audio on the spot.
- **60fps fixed timestep** — a 120Hz display does not make the game run twice as fast.
- Works on a phone: drag to move, hold to keep firing.

## Controls

| | |
|---|---|
| Move | `←` `→` or `A` `D` |
| Fire | `Space` — **hold it down** for rapid fire · tap the screen |
| Start | `Enter` or `Space` |
| Pause | `P` |
| Phone | **Drag** to move; hold to keep firing |

Only **two shots** may be on screen at once, as in the original — holding fire sends the next
one the instant a shot lands or leaves the screen, about **5 shots a second**. A dual fighter gets four.

## Scoring

| | In formation | In flight |
|---|---:|---:|
| Zako (blue bee) | 50 | 100 |
| Goei (red butterfly) | 80 | 160 |
| Boss Galaga | 150 | 400 / 800 / 1600 |
| Captured fighter | — | 1000 |

A boss takes **two hits** — the first turns it from cyan to violet. A boss that dives with
escorts is worth more while they live: 400 alone, 800 with one, **1600** with two.

## Tractor beam

A boss breaks off, stops overhead and opens its beam. Get caught and your fighter is pulled up
under the boss, and that **costs you a life**. Shoot that boss down and the captured fighter
comes back for you — **touch it to merge**. Shoot it by mistake and you get 1000 points and lose
it, a profit you did not want.

## Layout

No build step and no dependencies. Open `index.html` in a browser and it runs.

```
index.html        markup · CSS · boot
js/sprites.js     dot patterns · sprite cache · 5×7 font        (pure)
js/audio.js       Web Audio effects and music                   (pure)
js/paths.js       path builder · formation slots · entry/dive    (pure)
js/scoring.js     score table · extras · flags · accuracy        (pure)
js/entities.js    fighter · enemies · shots · explosions
js/stage.js       stage flow · flight launches · challenge stages
js/game.js        loop · state machine · input · HUD · drawing
tests.html        self check over the pure modules — open it in a browser
docs/superpowers/ design document and implementation plan
docs/prompts.md   the prompts this was built from
docs/shots/       the screenshots above
```

Paths are drawn with a **turtle** — it carries a position and a heading, and you tell it to go
forward or to turn. The drawn path is then resampled at 1px intervals, so an entity only has to
carry *how far it has travelled*; changing its speed never distorts the trajectory.

```js
// up from the bottom left, one full loop, then away to the top
turtle(64, H + 40, -PI/2).forward(120).turn(28, 360).forward(66).turn(34, 90).forward(46)
```

## Running it

```
git clone https://github.com/civilian7/galaga.git
cd galaga
start index.html          # open on macOS, xdg-open on Linux
```

`tests.html` runs the moment you open it — it checks scoring, formation coordinates, path
sampling, stage flags, accuracy and sprite dimensions. It does not check motion or colour;
running the game and looking at it is faster and more accurate for those.

## Licence

Code and documents written here are under [CC BY-NC-SA 4.0](LICENSE).

GALAGA is a trademark of Bandai Namco Entertainment. This repository is unaffiliated and
unauthorised, and **uses none of the original graphics or audio** — the sprites were drawn from
scratch and the sound is synthesised. See [LICENSE](LICENSE).

---

# 갤러그

1981년 남코 「갤러가」를 브라우저로 옮긴 것입니다.
편대가 날아 들어와 자리를 잡고, 보스가 빔으로 기체를 끌어가고,
그것을 되찾아 두 대가 되는 — 오락실에서 하던 그 게임 그대로입니다.

**▶ [바로 플레이](https://civilian7.github.io/galaga/)**

<table>
  <tr>
    <td width="50%"><img src="docs/shots/shot-title.png" alt="적별 점수가 적힌 시작 화면"></td>
    <td width="50%"><img src="docs/shots/shot-formation.png" alt="40기 편대와 강하하는 자코 두 기"></td>
  </tr>
  <tr>
    <td align="center"><sub>오락실 기계에 붙어 있던 그 점수표</sub></td>
    <td align="center"><sub>40기 편대, 두 기가 이탈해 내려온다</sub></td>
  </tr>
  <tr>
    <td><img src="docs/shots/shot-beam.png" alt="트랙터 빔이 파이터를 끌어 올리는 장면"></td>
    <td><img src="docs/shots/shot-results.png" alt="쏜 수·맞힌 수·명중률을 보여 주는 결과 화면"></td>
  </tr>
  <tr>
    <td align="center"><sub>빔에 끌려 올라가는 중 &mdash; 잔기 한 대를 잃는다</sub></td>
    <td align="center"><sub>끝나면 원작처럼 명중률이 뜬다</sub></td>
  </tr>
</table>

화면에 나오는 글자는 원작을 따라 모두 영문입니다.

## 특징

- **원작 규칙 그대로** — 40기 편대(자코 20 · 고에이 16 · 보스 4), 다섯 무리로 나뉜
  진입 비행, 강하 공격, 원작 점수표, 20,000점과 이후 70,000점마다 오는 엑스트라 기체.
- **트랙터 빔과 듀얼 파이터** — 보스가 멈춰 서서 빔을 펼치고, 닿으면 기체를 끌어갑니다.
  그 보스를 잡아 되찾으면 두 대가 되어 화력이 배가 됩니다. 대신 맞을 면적도 배가 됩니다.
- **챌린지 스테이지** — 3스테이지, 그 뒤로 네 판마다. 40기가 반격 없이 지나가고
  전부 잡으면 10,000점입니다.
- **명중률** — 끝나면 원작처럼 쏜 수·맞힌 수·명중률을 보여 줍니다.
- **255판 롤오버** — 원작의 스테이지 카운터는 8비트라 255판 다음이 `STAGE 0` 입니다.
  그 버그까지 그대로 두었습니다. 0판은 255판만큼 어렵고, 1판으로 넘어가면 다시 쉬워집니다.
- **시작 판 고르기** — 주소 뒤에 `?stage=15` 를 붙이면 그 판부터 시작합니다.
  0~255 의 정수만 받고 나머지는 조용히 무시합니다.
- **관전 모드** — `?god=1` 로 열면 혼자 플레이합니다. <kbd>G</kbd> 로도 켜고 끕니다.
  잔기를 잃지 않아 멈출 때까지 판을 이어 가지만 **탄은 실제로 피합니다** —
  적의 강하 경로를 앞질러 읽어 맞지 않을 자리로 옮겨 섭니다. `?speed=8` 과 함께 쓰면
  8배속으로 돕니다. 16배속이면 1판부터 255판까지 혼자 깨고 `STAGE 0` 으로 넘어가는 데
  실시간 5분이 채 걸리지 않습니다 &mdash; 실제로 돌려 확인했습니다.
- **도트는 코드 안에** — 이미지 파일이 하나도 없습니다. 16×16 패턴이 문자열 배열로
  들어 있고 부팅 때 캔버스에 구워 씁니다.
- **소리도 파일 없이** — Web Audio 로 그때그때 합성합니다.
- **60fps 고정 타임스텝** — 화면이 120Hz 여도 게임 속도는 변하지 않습니다.
- 휴대폰 지원 — 화면을 끌어 움직이고, 누르고 있으면 계속 쏩니다.

## 조작

| | |
|---|---|
| 이동 | `←` `→` 또는 `A` `D` |
| 발사 | `Space` — **누르고 있으면 연사** · 화면을 탭 |
| 시작 | `Enter` 또는 `Space` |
| 일시정지 | `P` |
| 휴대폰 | 화면을 **끌어** 움직이고, 누르고 있으면 계속 쏩니다 |

총알은 원작처럼 화면에 **동시 두 발**까지 나갑니다. 누르고 있으면 한 발이 맞거나 화면을
벗어나는 즉시 다음 발이 나가 **초당 다섯 발**쯤 됩니다. 듀얼 파이터가 되면 네 발입니다.

## 점수

| | 편대에 있을 때 | 날고 있을 때 |
|---|---:|---:|
| 자코 (파란 벌) | 50 | 100 |
| 고에이 (붉은 나비) | 80 | 160 |
| 보스 갤러그 | 150 | 400 / 800 / 1600 |
| 포획된 아군 | — | 1000 |

보스는 **두 대**를 맞아야 죽습니다. 첫 대에 청록에서 보라로 바뀝니다.
호위를 데리고 내려온 보스는 호위가 살아 있을수록 값이 뜁니다 —
단독 400, 한 기 800, 두 기 **1600**.

## 트랙터 빔

보스가 내려오다 멈춰 빔을 펼칩니다. 빔에 닿으면 기체가 빨려 올라가 보스 아래에 붙고
**잔기 한 대를 잃습니다**. 그 보스를 격추하면 붙잡혔던 기체가 내려오고, **닿으면 합체**
— 폭도 화력도 두 배가 되지만 맞을 면적도 두 배입니다.

내려오는 아군을 쏘면 1000점과 함께 사라집니다. 벌긴 하지만 손해입니다.

## 구성

빌드 도구도 의존성도 없습니다. `index.html` 을 브라우저로 열면 그대로 실행됩니다.

```
index.html        화면 골격 · CSS · 부팅
js/sprites.js     도트 패턴 데이터 · 스프라이트 캐시 · 5×7 폰트   (순수)
js/audio.js       Web Audio 효과음과 음악                        (순수)
js/paths.js       경로 빌더 · 편대 자리 · 진입/강하 궤적          (순수)
js/scoring.js     점수표 · 엑스트라 기준 · 플래그 · 명중률         (순수)
js/entities.js    파이터 · 적 · 탄 · 폭발의 갱신 규칙
js/stage.js       스테이지 진행 · 무리 투입 · 챌린지 스테이지
js/autopilot.js   자동 조종 — 어디에 설지와 쏠지만 정한다              (순수)
js/game.js        루프 · 상태기계 · 입력 · HUD · 그리기 지휘
tests.html        순수 모듈 자체 검사 — 브라우저로 열면 실행
docs/superpowers/ 설계서와 구현 계획
docs/prompts.md   이 게임을 만든 프롬프트 정리
docs/shots/       위 스크린샷
```

경로는 **거북이(turtle)** 로 그립니다 — 지금 자리와 향한 방향을 들고 앞으로 가거나
도는 식입니다. 그렇게 그린 길을 1px 간격으로 다시 뽑아 두고, 개체는 「지금까지 간 거리」
하나만 들고 다닙니다. 속도를 바꿔도 궤적은 그대로입니다.

```js
// 아래 왼쪽에서 올라와 큰 고리를 돈 뒤 위로 빠진다
turtle(64, H + 40, -PI/2).forward(120).turn(28, 360).forward(66).turn(34, 90).forward(46)
```

## 실행

```
git clone https://github.com/civilian7/galaga.git
cd galaga
start index.html          # macOS 는 open, Linux 는 xdg-open
```

자체 검사는 `tests.html` 을 브라우저로 열면 바로 돌아갑니다 —
점수 계산, 편대 좌표, 경로 샘플링, 플래그, 명중률, 스프라이트 규격을 확인합니다.
움직임과 색은 검사하지 않습니다. 그건 띄워서 눈으로 보는 편이 빠릅니다.

## 라이선스

직접 작성한 코드와 문서는 [CC BY-NC-SA 4.0](LICENSE).

「갤러가」의 상표와 저작권은 반다이남코엔터테인먼트에 있습니다.
이 저장소는 그 회사와 아무 관계가 없으며, **원작의 그래픽·음원을 가져다 쓰지 않고**
규칙만 참고해 처음부터 다시 만든 팬 리메이크입니다. 자세한 것은 [LICENSE](LICENSE) 참조.
