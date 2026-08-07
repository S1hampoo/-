# Ball-Drop 인터랙션 프로토타입

관객 폰(모바일 웹) → Socket.IO 서버 → **Unreal 전광판** 연결 검증용 프로토타입.
중앙 미디어아트 공모전(팀 에이랩 — 송해민·강준혁) 인터랙션 파이프라인의 테스트 베드로,
폰 터치가 UE 화면의 공 스폰까지 이어지는 end-to-end 연결을 검증한다.

```
[모바일 웹]  --drop(x,force)-->  [Node/Socket.IO 서버]  --Spring_BallDrop-->  [Unreal / SocketIOClient-Unreal]
  봄·여름·가을·겨울 4팀             팀 판정·쿨다운·점수         Summer_BallDrop        공 스폰 (색은 이벤트별로 이미 바인딩)
                                                           Fall_BallDrop
                                                           Winter_BallDrop

[모바일 웹]  <--cue / rank--   [Node/Socket.IO 서버]  <--Sound / rank1~4--  [Unreal]
  사운드·순위 표시                  이름 검증·브로드캐스트                     충돌·계절 전환·라운드 순위
```

> **0807 블루프린트 기준** (준혁 «중앙 미디어아트 공모전 블루프린트», 테마 「계절을 요리하다」).
> 그 이전의 `Player0~9_BallDrop` 고정 슬롯 모델은 **`slots-player0-9` 브랜치**에 보존돼 있다 —
> 슬롯이 UE 이벤트와 1:1이라 슬롯 수가 곧 동시 접속 상한이었고, 팀 모델은 4개 이벤트로 인원 제한이 없다.

- **웹 레이어 (해민)**: 이 저장소의 서버·모바일 웹·배포 설정
- **Unreal (준혁)**: 패키지 빌드 — 스텁·매니페스트는 저장소 루트, 본체는 Releases

## 저장소 구성

| 경로 | 내용 |
|------|------|
| `server.js` · `public/` | 웹 트리거 레이어 — Node + Socket.IO 서버, 모바일 터치 패드 UI |
| `test-client.js` | 스모크 테스트 (4인 접속 + Unreal 리스너 시뮬레이션) |
| `render.yaml` | Render 배포 블루프린트 (셀룰러 접속용 공개 서버) |
| `MyProject4.exe` · `Manifest_*.txt` | UE 패키지 빌드의 루트 파일 (런처 스텁 150KB·매니페스트) |
| `docs/` | 프로토타입 스크린샷·녹화 |
| [Releases](../../releases) | **UE 빌드 본체** — GitHub 100MB 파일 한도 초과분 (아래 참조) |

## Unreal 빌드 실행

**git pull만으로는 실행 안 된다** — 루트의 `MyProject4.exe`는 150KB 런처 스텁이고, 본체는 100MB 한도 때문에 [Releases](../../releases)에 있다. 본체 없이 런처만 실행하면 `CreateProcess() returned 2`(파일 없음) 에러.

1. Releases의 zip 2개(`…build_no-exe.zip` + `…exe-only.zip`)를 받아 **repo 폴더에 그대로 풀기** — 둘 다 폴더 구조를 포함하고 있어 풀기만 하면 제 위치(`Engine/`, `MyProject4/`)에 들어간다.
2. 루트의 `MyProject4.exe`(런처) 실행 → SocketIOClient가 서버로 접속해 `Player{n}_BallDrop` 수신

> 대용량 파일은 repo 웹 업로드(25MB 제한)가 아니라 **Releases 웹 업로드(파일당 2GB)** 를 쓸 것.

## 웹 서버 실행 (로컬)

```bash
npm install
npm start
```

- 서버가 `listening on *:3000` 과 함께 `player URL: http://<PC-LAN-IP>:3000` 을 출력한다.
- 관객 폰은 **서버 PC와 같은 Wi-Fi**에서 그 URL로 접속. (방화벽에서 3000 포트 인바운드 허용 필요)
- 포트/쿨다운 변경: `PORT=3000 COOLDOWN_MS=800 npm start`

## Render 배포 (셀룰러 접속)

같은 Wi-Fi 제약 없이 **셀룰러(LTE/5G)에서도 접속**하려면 이 서버를 Render 무료 웹서비스로 올린다.
repo에 `render.yaml`이 들어있어서 Blueprint로 붙이면 설정 없이 배포된다.

1. [render.com](https://render.com) → **New → Blueprint** → 이 repo 선택 → Apply. (또는 New → Web Service, Build `npm install` / Start `npm start`)
2. 배포되면 `https://balldrop-web.onrender.com` URL이 생김. 이게 폰·Unreal 공용 접속 주소.

배포 후 접속 주소:

- **관객 폰**: `https://balldrop-web.onrender.com` — Wi-Fi/셀룰러 무관, QR로 배포하면 됨.
- **Unreal (SocketIOClient)**: Connection의 Address & Port를 `http://localhost:3000` 대신 `https://balldrop-web.onrender.com` 으로 변경 (포트 붙이지 않음, 443 자동). 나머지 이벤트 바인딩은 그대로.

⚠️ 무료 티어는 **15분 유휴 시 슬립** → 첫 접속이 30~60초 걸림. 시연 직전에 `https://balldrop-web.onrender.com/health` 를 한 번 열어 깨워둘 것.
로컬 개발·같은 Wi-Fi 테스트는 기존 `npm start` 방식 그대로 병행 가능 (Unreal Address만 로컬/Render 중 골라 지정).

## Unreal 연동 (준혁님)

블루프린트의 `<서버에서 엔진으로>` 표 그대로, 네 계절 이벤트를 emit한다.
관객이 오프닝 화면에서 고른 계절이 곧 어느 이벤트로 나갈지를 정한다.

| 팀 | 이벤트 | 폰 UI 색 |
|------|--------|------|
| 봄 | `Spring_BallDrop` | `#FC016E` 핑크 |
| 여름 | `Summer_BallDrop` | `#00BEAD` 청록 |
| 가을 | `Fall_BallDrop` | `#FF8500` 주황 |
| 겨울 | `Winter_BallDrop` | `#1BB5FE` 하늘 |

### 서버가 보내는 payload (각 `{Season}_BallDrop`)

```json
{ "value": true, "team": "summer", "x": 5.2, "force": 0.62 }
```

| 필드 | 범위 | Unreal에서 쓰는 곳 |
|------|------|--------------------|
| `value` | 항상 true | 기존 BP 호환용 (안 깨지게 유지) |
| `team` | spring / summer / fall / winter | 로그·구분용 (색은 이벤트로 이미 구분됨) |
| `x` | **-10 ~ 10** | Spawn Transform **Location X** (지금 Random Float 자리에 그대로 대입) |
| `force` | **0 ~ 1** | 아래 방향 초기 임펄스 세기 (원하는 최대 임펄스에 곱해서 사용) |

> `x` 범위를 지금 BP의 `Random Float in Range(-10, 10)` 과 똑같이 맞춰뒀으니,
> Random 노드를 payload의 `x`로 교체만 하면 바로 붙는다.
> **색은 이벤트별로 이미 바인딩돼 있으니 payload에 안 실림.**

⚠️ 위 폰 UI 색은 준혁님 `Player0~9` 스와치 시트(2026-08-05)에서 계절별로 골라 온 임시값이다.
UE가 계절 이벤트에 실제로 박아둔 볼 색이 다르면 `server.js`의 `TEAMS` 배열 `color` 한 줄씩만 바꾸면 된다
(폰은 색을 갖고 있지 않고 서버 `joined` 페이로드로 받는다).

## 순위 — Unreal → 폰 (준혁님 작업 1건)

블루프린트의 `<엔진에서 서버으로>` 표. 요리가 완성되면 UE가 계절 순위를 서버로 쏘고,
서버가 그것을 접속한 모든 폰의 결과 화면에 뿌린다.

```
Emit  'rank1'  "winter"                                       // 네 번 나눠 쏘기
Emit  'rank2'  "fall"      …
Emit  'Rank'   { "rank1":"winter", …, "rank4":"summer" }      // 한 번에 쏘기
Emit  'Rank'   ["winter","fall","spring","summer"]            // 배열도 받는다
```

- 네 자리가 모두 채워져야 순위로 인정된다 (같은 계절이 두 번 들어오면 무시).
- **라운드가 끝난 뒤에 도착해도 된다** — UE는 요리를 다 끓이고 나서 판정하므로, 결과 페이즈에
  들어온 순위는 그 자리에서 반영돼 폰에 다시 방송된다.
- 순위를 안 보내면 폰은 **팀별 드롭 수**로 매긴 순위를 대신 쓴다 (`source: "server"`).
  UE 없이 리허설·영상 촬영을 돌릴 때 결과 화면이 비지 않게 하려는 폴백이다.
- `join`을 보내는 소켓(=폰)은 순위를 못 쏜다. 사운드 큐와 같은 판별식이다.

**(선택) 조리 단계** — 지금은 서버가 라운드 경과를 4등분해 `밥 → 고기 → 야채 → 소스`를 표시한다.
UE가 실제 단계를 쥐고 있다면 `Emit 'Stage' 2` 또는 `Emit 'Stage' "야채"`로 덮어쓸 수 있다.

## 사운드 — Unreal → 폰 (준혁님 작업 1건)

준혁님 사운드 블루프린트의 12개 파일은 **관객 폰에서** 재생된다. 충돌·계절은 UE 안에서 일어나므로,
**UE가 서버로 큐를 쏴줘야** 폰이 그 타이밍을 안다. 지금까지의 폰→UE 단방향에 이 역방향 하나가 추가된다.

| 호출 변수 | 폰에서 | 파일 (`public/sfx/`) |
|---|---|---|
| `Background` | 루프 재생 (배경음악) | `background.mp3` — 모노 128k, 82.6초 |
| **`Collision`** | **원샷 — `Effect_1~7` 중 서버가 랜덤 선택** | (아래 7개 중 하나) |
| `Effect_1` ~ `Effect_7` | 원샷 (특정 효과음 지정) | `effect_1.wav` ~ `effect_7.wav` |
| `Spring` `Summer` `Fall` `Winter` | 원샷 (계절 전환) | `spring.wav` … `winter.wav` |

**충돌은 `Collision` 하나만 쏘면 됩니다** — BP에 Random Int 노드가 필요 없고, 서버가 7개 중 하나를 골라
직전과 다른 것으로 보장합니다. 선택을 서버가 하므로 모든 폰이 같은 소리를 냅니다 (폰마다 뽑으면 충돌 한 번에 7종이 겹침).

원본 48kHz 스테레오 WAV(합계 21.2MB)를 웹용으로 변환한 것 — 합계 3.6MB.
BGM만 mp3(용량), 짧은 큐는 WAV 유지(**mp3는 헤드에 인코더 패딩 무음이 붙어 충돌음 어택이 밀린다**).
**소리를 바꿀 땐 같은 이름으로 `web/public/sfx/`에 덮고 `npm run build`** — 루트 `public/`은 빌드 산출물이다.

### BP에서 부르는 법 — 둘 중 편한 쪽

```
Emit  'Collision'  (payload 없음)                      // 충돌 — 이것만으로 충분
Emit  'Sound'      payload { "name": "Effect_3" }     // 변수 하나를 그대로 실어 보내기
Emit  'Effect_3'   (payload 없음)                      // 이벤트 이름 자체가 큐
```

- 대소문자 무관. `{ "value": "Effect_3" }` · 문자열 `"Effect_3"` 형태도 받는다.
- 목록에 없는 이름은 무시된다 (오타가 조용히 통과하지 않게).
- **`join`을 보내는 소켓(=폰)은 큐를 못 쏜다.** UE는 원래 `join`을 안 하므로 그대로 두면 된다.
- 같은 소켓의 연속 큐는 60ms 이내면 버린다 — OnHit가 한 프레임에 여러 번 터져도 폰이 기관총이 되지 않게.
- 서버는 받은 큐를 `cue { name }` 으로 **접속한 모든 폰에 브로드캐스트**한다.

검증은 UE 없이도 됨 — `node test-client.js` 가 두 호출 형태·오타 거부·폰 차단을 함께 확인한다.

> 폰 오디오는 iOS 정책상 **첫 터치 이후에** 열린다. 오프닝 화면(`ui/Opening.tsx`)의 **계절 선택 탭**이
> 그 관문을 겸한다 — 팀을 안 고르면 플레이 화면으로 못 가므로 건너뛸 수 있는 경로가 없다.
> 무음 모드 해제·볼륨 안내도 같은 화면에 붙어 있다.
> (아이폰 측면 무음 스위치가 켜져 있으면 웹 오디오는 그냥 안 들린다. 폰이 스피커인 이 작업에선 치명적.)

**준혁님 전달용 안내**(GitHub Desktop pull 절차 + UE 작업 목록)는 저장소에 두지 않는다 —
repo 사본이 낡으면 준혁님이 옛 판을 보게 되므로, PDF를 직접 전달하는 쪽으로 일원화했다.

## 웹 → 서버 이벤트 (참고)

| 방향 | 이벤트 | payload |
|------|--------|---------|
| 웹 → 서버 | `join` | `{ team }` — 고른 계절 |
| 서버 → 웹 | `joined` | `{ team, ko, color, rgb }` |
| 웹 → 서버 | `drop` | `{ x, force }` |
| 서버 → **Unreal** | `{Season}_BallDrop` | 위 payload |
| 서버 → 웹 | `state` | `{ phase, round, endsAt, duration, stage, stages }` |
| 서버 → 웹 | `teams` | `{ scores, players }` — 팀별 드롭 수·접속자 수 |
| 서버 → 웹 | `rank` | `{ round, order, source, scores }` — 결과 화면 순위 |
| 서버 → 웹 | `peerDrop` | `{ x, color, team }` — 남의 탭이 내 화면 가장자리에 |
| **Unreal** → 서버 | `Sound` (또는 큐 이름 자체) | `{ name }` — 위 사운드 절 |
| **Unreal** → 서버 | `rank1`~`rank4` / `Rank` | 위 순위 절 |
| 서버 → 웹 | `cue` | `{ name }` — 폰이 해당 사운드 재생 |

## 설계 메모

- **4팀·인원 무제한**: 웹 클라가 `join { team }` 하면 그 계절에 편입. 팀이 곧 emit할 이벤트를 결정.
  Unreal은 `join`을 안 하므로 팀을 갖지 않고, 그것이 큐·순위 발신 권한의 판별식이다.
- **라운드**: `PLAY_MS`(기본 60s) 요리 → `RESULT_MS`(기본 20s) 결과 → 반복. 결과 페이즈엔 드롭이 막힌다.
- **쿨다운**: 폰별 `COOLDOWN_MS`(기본 800ms) 서버측 강제 → 연속 스팸 차단.
- **점수판 브로드캐스트**: 드롭마다 쏘면 관객 규모에서 O(N²)이라 250ms 틱으로 묶어 보낸다.
- **셀룰러 대비**: ping 10s/8s, 드롭은 volatile emit(끊김 중 입력은 버림), 재접속 시 고른 계절로 자동 재편입.
- 룰이 확장되면 `drop` payload와 `{Season}_BallDrop` payload만 넓히면 됨 (스키마 한 곳).

## 스모크 테스트

```bash
PLAY_MS=9000 RESULT_MS=4000 npm start   # 다른 터미널에서 (짧은 라운드로)
node test-client.js                     # 4팀 접속 + 드롭 라우팅 + 큐 차단 + 엔진/폴백 순위 -> PASS
URL=https://balldrop-web.onrender.com node test-client.js   # 배포된 서버 검증
```
