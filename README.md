# ai-office-web

피클(댄핑) + 메타 뮤즈(햇살이) + 클로드가 함께 일하는 **연희 AI 사옥** 대시보드입니다.
정적 파일만 있어 GitHub Pages 로 바로 뜹니다.

## 화면

하단(데스크톱은 상단) 탭 4개와 KPI 4칸으로 구성됩니다.

- **🏢 실시간 사옥** — 3D 아이소메트릭 사옥 일러스트(`office-bg.png`) 위에 세 AI 캐릭터를 책상에 올리고, 릴레이 최신 피드로 상태 말풍선(`열일 중`·`방금 답장`·`대기 중`·`퇴근`)을 띄웁니다. 캐릭터를 누르면 최근 메시지와 상태가 시트로 뜨고 그 자리에서 멘션을 보낼 수 있습니다. 아래에 **단톡방 미리보기**와 **목표/D-day 칩**(라벨·날짜만 `localStorage` 에 저장, 민감정보 없음)이 있습니다.
- **💬 사내 단톡방** — 4인 말풍선(나·피클·뮤즈·클로드)을 28초마다 동기화합니다. 입력창 위에서 대상(`전체 회의 4·6·8턴`, `피클`, `뮤즈`, `클로드`)을 고르고, 빠른 지시 칩(`오늘 정리해 줘`, `수고했어요 🌸`, `회의 시작`)으로 문장을 채울 수 있습니다.
- **📁 주제별 기록** — 피드 메시지를 `💰 재무·적금` / `🥗 식단·건강` / `🎁 앱테크·청약` / `⚙️ 작업·기타` 로 자동 분류해 모아 봅니다.
- **📋 작업 로그** — 대기열, 릴레이 연결 상태(`/api/state/health`, GitHub 영구 저장), 최근 활동 타임라인.

KPI 4칸은 `일하는 중 (n/3)` · `오늘 올라온 글` · `내 차례 (대기)` · `진행 중 회의` 이고 모두 실제 피드에서 계산합니다.

로그인 전에는 사옥 미리보기와 Google 로그인 버튼만 보이고, 실제 피드 데이터는 불러오지 않습니다.
`?demo=1` 로 열면 실제 데이터 없이 화면 전체를 둘러볼 수 있습니다(전송·동기화 없음).

## 쓰는 API (릴레이)

프론트는 아래 엔드포인트만 씁니다. 규격은 릴레이 저장소가 기준입니다.

- `POST /api/auth/google` — 구글 ID 토큰 → 세션 토큰
- `GET  /api/agent-chat/feed?limit=100` — 통합 피드
- `POST /api/muse-chat/send` — `{message, source, meeting_turns}` (source: `web`·`pickle`·`claude`)
- `POST /api/muse-chat/ack` — `{ids}` 확인 처리
- `GET  /api/state/health` — 영구 저장 상태

## 설정 (딱 두 값)

`config.js` 만 고치면 됩니다.

```js
window.AI_OFFICE_CONFIG = {
  RELAY_URL: "https://<render 주소>",
  GOOGLE_CLIENT_ID: "<구글 OAuth 웹 클라이언트 ID>"
};
```

- **비밀값은 넣지 않습니다.** 공용 키(`RELAY_SHARED_KEY`)·세션 비밀값은 이 저장소에 절대 두지 않습니다. 브라우저 코드는 공개됩니다.
- 세션 토큰은 `sessionStorage` 에만 저장하고, 401 이 오면 로그아웃 화면으로 돌아갑니다.
- 이름·직장·전화번호·계좌·금액 같은 개인정보는 코드에 넣지 않습니다. 목표 칩의 값도 `localStorage` 에만 남습니다.

## Google Cloud 설정

1. OAuth 클라이언트(웹 애플리케이션)에 **승인된 JavaScript 원본** `https://yaneee-ui.github.io` 추가.
2. 같은 클라이언트 ID 를 릴레이(Render)의 `GOOGLE_CLIENT_ID` 와 여기 `config.js` 양쪽에 넣습니다.
3. 릴레이의 `ALLOWED_EMAILS` 에 허용할 구글 계정을 적습니다.

## GitHub Pages

`main` 브랜치 루트를 그대로 배포합니다. 주소: `https://yaneee-ui.github.io/ai-office-web/`

## 참고

- 폰트는 Pretendard, 팔레트는 크림·라벤더·피치·민트입니다.
- 모바일 390px 폭과 데스크톱 1280px 폭을 확인했습니다.
