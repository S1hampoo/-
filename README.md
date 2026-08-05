# Ball-Drop 인터랙션 프로토타입

관객 폰(모바일 웹) → Socket.IO 서버 → **Unreal 전광판** 연결 검증용 프로토타입.
중앙 미디어아트 공모전(팀 에이랩 — 송해민·강준혁) 인터랙션 파이프라인의 테스트 베드로,
폰 터치가 UE 화면의 공 스폰까지 이어지는 end-to-end 연결을 검증한다.

```
[모바일 웹]  --drop(x,force)-->  [Node/Socket.IO 서버]  --Player1_BallDrop-->  [Unreal / SocketIOClient-Unreal]
  P1/P2/P3                        슬롯배정·쿨다운·대기큐     Player2_BallDrop        공 스폰 (색은 이벤트별로 이미 바인딩)
                                                          Player3_BallDrop

[모바일 웹]  <--cue(name)--   [Node/Socket.IO 서버]  <--Sound / Effect_3--  [Unreal]
  사운드 재생                     이름 검증·브로드캐스트                        충돌·계절 전환
```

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

준혁님이 이미 만든 `Player1_BallDrop` / `Player2_BallDrop` / `Player3_BallDrop` 세 이벤트를 **그대로** 씀.
이 서버가 슬롯(P1/P2/P3)에 따라 해당 이벤트를 emit한다. Unreal 측 추가 작업 없음.

### 서버가 보내는 payload (각 `Player{n}_BallDrop`)

```json
{ "value": true, "playerId": "P1", "x": 5.2, "force": 0.62 }
```

| 필드 | 범위 | Unreal에서 쓰는 곳 |
|------|------|--------------------|
| `value` | 항상 true | 기존 BP 호환용 (안 깨지게 유지) |
| `playerId` | P1 / P2 / P3 | 로그·구분용 (색은 이벤트로 이미 구분됨) |
| `x` | **-10 ~ 10** | Spawn Transform **Location X** (지금 Random Float 자리에 그대로 대입) |
| `force` | **0 ~ 1** | 아래 방향 초기 임펄스 세기 (원하는 최대 임펄스에 곱해서 사용) |

> `x` 범위를 지금 BP의 `Random Float in Range(-10, 10)` 과 똑같이 맞춰뒀으니,
> Random 노드를 payload의 `x`로 교체만 하면 바로 붙는다.
> `force`는 핀볼 방식 확정 후 붙이면 되고, 안 붙여도 공은 떨어진다.
> **색은 이벤트별로 이미 바인딩돼 있으니 payload에 안 실림.**

## ⚠️ 확인 필요 — 색 ↔ 플레이어 순서

폰 UI 색을 **Unreal이 각 이벤트에 박아둔 볼 색**과 맞춰야 함 (안 맞으면 폰은 마젠타인데 공은 노랑).
영상에서 뽑은 실제 볼 색은 **초록 `#4BE87F` · 마젠타 `#E71CA7` · 노랑 `#FFDE3D`**.
현재 `server.js`의 `SLOTS`는:

| 슬롯 | 이벤트 | 폰 UI 색 (임시) |
|------|--------|------|
| P1 | Player1_BallDrop | 마젠타 `#E71CA7` |
| P2 | Player2_BallDrop | 초록 `#4BE87F` |
| P3 | Player3_BallDrop | 노랑 `#FFDE3D` |

준혁님의 Player1/2/3 ↔ 색 실제 순서를 알려주면 `SLOTS`의 `color` 한 줄만 바꾸면 됨.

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

> 폰 오디오는 iOS 정책상 **첫 터치 이후에** 열린다. 접속 첫 화면의 튜토리얼 오버레이(`ui/Tutorial.tsx`)
> "시작하기" 탭이 그 관문 역할을 겸한다 — 조작법 안내와 **무음 모드 해제·볼륨 안내**가 같이 붙어 있다.
> (아이폰 측면 무음 스위치가 켜져 있으면 웹 오디오는 그냥 안 들린다. 폰이 스피커인 이 작업에선 치명적.)

**준혁님 전달용 안내**(GitHub Desktop pull 절차 + UE 작업 목록)는 저장소에 두지 않는다 —
repo 사본이 낡으면 준혁님이 옛 판을 보게 되므로, PDF를 직접 전달하는 쪽으로 일원화했다.

## 웹 → 서버 이벤트 (참고)

| 방향 | 이벤트 | payload |
|------|--------|---------|
| 웹 → 서버 | `join` | (없음) — 슬롯 요청 |
| 서버 → 웹 | `assigned` | `{ id, color, rgb }` |
| 서버 → 웹 | `full` | 자리 없음 → 대기 큐 등록 (자리 나면 자동 배정) |
| 웹 → 서버 | `drop` | `{ x, force }` |
| 서버 → **Unreal** | `Player{n}_BallDrop` | 위 payload |
| **Unreal** → 서버 | `Sound` (또는 큐 이름 자체) | `{ name }` — 위 사운드 절 |
| 서버 → 웹 | `cue` | `{ name }` — 폰이 해당 사운드 재생 |

## 설계 메모

- **슬롯 3개**: 웹 클라가 `join` 하면 P1/P2/P3 중 빈 자리 배정. 슬롯이 곧 emit할 이벤트를 결정. Unreal은 `join` 안 하므로 슬롯 안 먹음.
- **대기 큐**: 4번째 이후 접속은 FIFO 대기, 자리가 나면 오래 기다린 순으로 자동 승격.
- **쿨다운**: 플레이어별 `COOLDOWN_MS`(기본 800ms) 서버측 강제 → 연속 스팸 차단. 슬롯 반납 시 잔여 쿨다운은 초기화.
- **셀룰러 대비**: ping 10s/8s(죽은 연결이 슬롯을 오래 못 잡게), 드롭은 volatile emit(끊김 중 입력은 버림), 탭 이탈 시 즉시 슬롯 반납.
- 핀볼 룰 확정 시 `drop` payload와 `Player{n}_BallDrop` payload만 확장하면 됨 (스키마 한 곳).

## 스모크 테스트

```bash
npm start                     # 다른 터미널에서
node test-client.js           # 4명 접속 + 대기 승격 + null 내성 + Unreal 리스너 시뮬 -> PASS
URL=https://balldrop-web.onrender.com node test-client.js   # 배포된 서버 검증
```
