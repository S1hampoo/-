# balldrop-web

Unreal 볼-드롭 사이니지용 **웹 트리거 레이어**.
관객이 모바일 브라우저로 접속 → 패드 터치/플릭 → Socket.IO로 Unreal에 `Player{n}_BallDrop` 발신 → 공 스폰.

```
[모바일 웹]  --drop(x,force)-->  [이 서버 :3000]  --Player1_BallDrop-->  [Unreal / SocketIOClient-Unreal]
  P1/P2/P3                        슬롯배정·쿨다운       Player2_BallDrop        공 스폰 (색은 이벤트별로 이미 바인딩)
                                                     Player3_BallDrop
```

## 실행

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

1. 이 repo를 GitHub에 push.
2. [render.com](https://render.com) → **New → Blueprint** → repo 선택 → Apply. (또는 New → Web Service, Build `npm install` / Start `npm start`)
3. 배포되면 `https://<서비스명>.onrender.com` URL이 생김. 이게 폰·Unreal 공용 접속 주소.

배포 후 접속 주소:

- **관객 폰**: `https://<서비스명>.onrender.com` — Wi-Fi/셀룰러 무관, QR로 배포하면 됨.
- **Unreal (SocketIOClient)**: Connection의 Address & Port를 `http://localhost:3000` 대신 `https://<서비스명>.onrender.com` 으로 변경 (포트 붙이지 않음, 443 자동). 나머지 이벤트 바인딩은 그대로.

⚠️ 무료 티어는 **15분 유휴 시 슬립** → 첫 접속이 30~60초 걸림. 시연 직전에 `https://<서비스명>.onrender.com/health` 를 한 번 열어 깨워둘 것.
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

## 웹 → 서버 이벤트 (참고)

| 방향 | 이벤트 | payload |
|------|--------|---------|
| 웹 → 서버 | `join` | (없음) — 슬롯 요청 |
| 서버 → 웹 | `assigned` | `{ id, color, rgb }` |
| 서버 → 웹 | `full` | 자리 없음 (관람 모드) |
| 웹 → 서버 | `drop` | `{ x, force }` |
| 서버 → **Unreal** | `Player{n}_BallDrop` | 위 payload |

## 설계 메모

- **슬롯 3개**: 웹 클라가 `join` 하면 P1/P2/P3 중 빈 자리 배정. 슬롯이 곧 emit할 이벤트를 결정. Unreal은 `join` 안 하므로 슬롯 안 먹음.
- **쿨다운**: 플레이어별 `COOLDOWN_MS`(기본 800ms) 서버측 강제 → 연속 스팸 차단.
- **4번째 접속**: `full` → 폰에 "자리 없음" 표시, 한 명 나가면 자동 참여.
- 핀볼 룰 확정 시 `drop` payload와 `Player{n}_BallDrop` payload만 확장하면 됨 (스키마 한 곳).

## 스모크 테스트

```bash
npm start                     # 다른 터미널에서
node test-client.js           # 4명 접속 + Unreal 리스너 시뮬레이션 -> PASS
```
