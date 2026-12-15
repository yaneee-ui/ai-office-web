/* 🌸 연희 AI 사옥 — 실시간 사옥 · 사내 단톡방 · 주제별 기록 · 작업 로그
 * 세션 토큰은 sessionStorage 에만 둡니다. 비밀값은 이 파일에 없습니다.
 * 기존 릴레이 API 규격(/api/auth/google, /api/muse-chat/*, /api/agent-chat/feed,
 * /api/state/health)과 config.js 는 그대로 씁니다.
 */
(function () {
  "use strict";

  const CFG = window.AI_OFFICE_CONFIG || {};
  const SESSION_KEY = "ai-office.session";
  const TAB_KEY = "ai-office.tab";
  const TARGET_KEY = "ai-office.target";
  const TURNS_KEY = "ai-office.turns";
  const GOALS_KEY = "ai-office.goals";
  const RESUME_KEY = "ai-office.resume";

  const FEED_POLL_MS = 28000;

  const SOURCE_OF = { pickle: "pickle", muse: "web", claude: "claude" };

  const AGENTS = [
    // 댄핑은 이모지 대신 주황색 ㄴ 캐릭터 SVG(PICKLE_MARK)로 그립니다.
    { key: "pickle", name: "댄핑", role: "피클 AI", sources: ["pickle"], x: 33.5, y: 45,
      preview: "머니로그 4색 개편", previewStatus: "idle" },
    { key: "muse", name: "뮤즈", role: "메타 뮤즈 · 햇살이", sources: ["web", "agent-room"], x: 48.5, y: 45,
      preview: "청약·퀴즈 점검", previewStatus: "busy" },
    { key: "claude", name: "클로드", role: "클로드 앱 커넥터", sources: ["claude"], x: 64, y: 45,
      preview: "예산 점검 메모", previewStatus: "fresh" },
  ];

  const STATUS = {
    busy: { label: "열일 중", cls: "busy" },
    fresh: { label: "방금 답장", cls: "fresh" },
    idle: { label: "대기 중", cls: "idle" },
    off: { label: "퇴근", cls: "off" },
  };

  const TOPICS = [
    {
      key: "money", label: "💰 재무·적금",
      words: ["적금", "예금", "저축", "금리", "이자", "연금", "irp", "isa", "투자", "주식", "종목",
        "시세", "재무", "자산", "머니로그", "환율", "주가", "펀드", "배당", "연말정산", "세금",
        "절세", "카드", "대출", "예산", "지출", "가계부", "월급", "수익", "코인", "업비트", "저축률"],
    },
    {
      key: "health", label: "🥗 식단·건강",
      words: ["식단", "체중", "몸무게", "칼로리", "다이어트", "식사", "아침", "점심", "저녁", "간식",
        "운동", "헬스", "유산소", "근력", "수면", "단백질", "건강", "산책", "걷기", "스트레칭",
        "감량", "체지방", "클린식", "물 마시"],
    },
    {
      key: "apptech", label: "🎁 앱테크·청약",
      words: ["청약", "공고", "분양", "아파트", "당첨", "이벤트", "퀴즈", "포인트", "앱테크", "설문",
        "리뷰", "응모", "쿠폰", "적립", "출석", "패널", "미션", "리워드", "마일리지", "페이",
        "상품권", "추첨", "경품", "입주", "모집공고", "특공", "청약홈", "스탬프"],
    },
    {
      key: "travel", label: "✈️ 여행",
      words: ["여행", "비행", "항공", "항공권", "항공편", "숙소", "숙박", "호텔", "리조트", "료칸", "온천",
        "규슈", "후쿠오카", "유후인", "벳푸", "오키나와", "도쿄", "오사카", "다낭", "호이안", "대만", "타이베이",
        "제주", "휴양", "투어", "모녀", "모녀 여행", "여행 일정", "엄마", "여권", "환전", "공항",
        "체크인", "체크아웃", "자유여행"],
    },
    { key: "work", label: "⚙️ 작업·기타", words: [] },
  ];

  const DEMO_ITEMS = (function () {
    const now = Date.now();
    const at = (min) => new Date(now - min * 60000).toISOString();
    const mk = (o) => Object.assign({
      id: "demo" + Math.random().toString(16).slice(2, 8),
      reply: null, replied_at: null, acked: true, acked_at: null,
      meeting_id: "demo-meeting", topic: "", turn_index: 1, max_turns: 1, turns_left: 0,
    }, o);
    return [
      mk({
        source: "agent-room", status: "done", created_at: at(118), replied_at: at(117),
        topic: "12월 넷째 주 계획", turn_index: 1, max_turns: 4, turns_left: 3,
        meeting_id: "demo-week",
        message: "[자동 회의 1/4] 12월 넷째 주 계획\n\n사용자 요청:\n12월 넷째 주 계획을 같이 세워 줘.\n\n첫 턴으로 기회·아이디어를 내 주세요.",
        reply: "이번 주는 연말정산 서류 챙기기와 자동이체 정리, 두 갈래로 나눠 보면 좋겠어요.",
      }),
      mk({
        source: "pickle", status: "done", created_at: at(116), replied_at: at(114),
        topic: "12월 넷째 주 계획", turn_index: 2, max_turns: 4, turns_left: 2,
        meeting_id: "demo-week",
        message: "[자동 회의 2/4] 12월 넷째 주 계획\n\n상대 직전 답변:\n\"두 갈래로 나눠 보면 좋겠어요\"\n\n이어서 답변해 주세요.",
        reply: "자동이체는 일요일 저녁에 몰아서 정리하고, 남는 시간은 예산 점검에 쓰는 걸 추천해요.",
      }),
      mk({
        source: "agent-room", status: "done", created_at: at(112), replied_at: at(110),
        topic: "12월 넷째 주 계획", turn_index: 3, max_turns: 4, turns_left: 1,
        meeting_id: "demo-week",
        message: "[자동 회의 3/4] 12월 넷째 주 계획\n\n상대 직전 답변:\n\"일요일 저녁에 몰아서 정리\"\n\n이어서 답변해 주세요.",
        reply: "예산 점검은 변동비부터 보는 게 좋아요. 카테고리마다 신호등을 달아 두면 한눈에 보여요.",
      }),
      mk({
        source: "pickle", status: "done", created_at: at(108), replied_at: at(107),
        topic: "12월 넷째 주 계획", turn_index: 4, max_turns: 4, turns_left: 0,
        meeting_id: "demo-week",
        message: "[자동 회의 4/4] 12월 넷째 주 계획\n\n상대 직전 답변:\n\"변동비부터 보는 게 좋아요\"\n\n마지막 턴입니다.",
        reply: "그럼 이번 주는 '일요일 정리 + 변동비 신호등' 두 가지로 정리해서 굴려 볼게요.\n\n✅ 합의안\n일요일 저녁 자동이체 정리 · 변동비 신호등 점검\n\n⚠️ 반대 의견\n주말 약속이 생기면 밀릴 수 있어요 — 토요일 저녁에 예비 시간을 남겨 두는 게 안전해요.",
      }),
      mk({
        source: "agent-room", status: "done", created_at: at(46), replied_at: at(44),
        topic: "2027 자산 증식 계획", turn_index: 1, max_turns: 4, turns_left: 3,
        meeting_id: "demo-live",
        message: "[자동 회의 1/4] 2027 자산 증식 계획\n\n사용자 요청:\n2027년 자산 증식 계획을 회의로 정리해 줘.\n\n첫 턴으로 기회·아이디어를 내 주세요.",
        reply: "적금은 지금처럼 유지하고, 남는 돈은 ISA 적립식으로 돌리는 안을 먼저 보고 싶어요.\n\n⚠️ 반대 의견: 변동비가 많은 달에는 적립이 밀릴 수 있어요.",
      }),
      mk({
        source: "pickle", status: "pending", created_at: at(14), replied_at: null,
        topic: "2027 자산 증식 계획", turn_index: 2, max_turns: 4, turns_left: 2,
        meeting_id: "demo-live",
        message: "[자동 회의 2/4] 2027 자산 증식 계획\n\n상대 직전 답변:\n\"적금은 유지하고 ISA 적립식으로\"\n\n이어서 답변해 주세요.",
      }),
      mk({
        source: "pickle", status: "done", created_at: at(74), replied_at: at(74),
        topic: "머니로그 4색 개편",
        meeting_id: "demo-note-money",
        message: "[피클 기록] 머니로그 4색 개편",
        reply: "머니로그 미니앱 개편 완료 — 변동비·고정비·투자·저축 4색 구분과 예산 신호등, 서브탭 정리를 마쳤어요.",
      }),
      mk({
        source: "agent-room", status: "done", created_at: at(52), replied_at: at(52),
        topic: "청약·퀴즈 점검",
        meeting_id: "demo-note-muse",
        message: "[뮤즈 기록] 청약·퀴즈 점검",
        reply: "아침 청약 공고 2건과 공공기관 퀴즈 5건을 훑었어요. 마감이 가까운 건 따로 표시해 뒀어요.",
      }),
      mk({
        source: "claude", status: "done", created_at: at(33), replied_at: at(33),
        topic: "예산 점검 메모",
        meeting_id: "demo-note-claude",
        message: "[클로드 의견] 예산 점검 메모",
        reply: "고정비는 그대로 두고 변동비만 조정하는 편이 안전해 보여요. 목표선은 지난달 평균보다 10% 낮게 잡아 보세요.",
      }),
      mk({
        source: "web", status: "pending", created_at: at(6), replied_at: null,
        topic: "약정 만료 알림 확인",
        message: "약정 만료일 알림 문구를 다시 확인해 줘",
      }),
      mk({
        source: "pickle", status: "done", created_at: at(2), replied_at: at(2),
        topic: "식단 노트 내보내기",
        meeting_id: "demo-note-diet",
        message: "[피클 기록] 식단 노트 내보내기",
        reply: "공유용 기록 내보내기를 마쳤어요. 이번 주 식단은 표로 정리해 두었어요.",
      }),
    ];
  })();

  const state = {
    demo: false,
    tab: "building",
    target: "meeting",
    turns: 4,
    feed: [],
    agents: {},
    topic: "all",
    goals: [],
    sending: false,
    stopping: false,
    resume: null,
    resumed: [],
    sheetWho: null,
    feedCount: 0,
    countdown: FEED_POLL_MS / 1000,
    feedTimer: null,
    clockTimer: null,
    live: "unknown",
    health: null,
    healthAt: null,
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    loginView: $("loginView"),
    appView: $("appView"),
    demoBanner: $("demoBanner"),
    gsiSlot: $("gsiButton"),
    loginMsg: $("loginMsg"),
    loginSetupHint: $("loginSetupHint"),
    configWarn: $("configWarn"),
    whoBox: $("whoBox"),
    userEmail: $("userEmail"),
    logout: $("logoutBtn"),
    headerLogin: $("headerLogin"),
    demoBtn: $("demoBtn"),
    liveBadge: $("liveBadge"),
    liveText: $("liveText"),
    todayLabel: $("todayLabel"),
    kpiWorking: $("kpiWorking"),
    kpiToday: $("kpiToday"),
    kpiPending: $("kpiPending"),
    kpiMeetings: $("kpiMeetings"),
    flowDate: $("flowDate"),
    doneCount: $("doneCount"),
    doneList: $("doneList"),
    doneEmpty: $("doneEmpty"),
    liveList: $("liveList"),
    meetingBar: $("meetingBar"),
    meetingBarTitle: $("meetingBarTitle"),
    meetingBarCount: $("meetingBarCount"),
    meetingBarList: $("meetingBarList"),
    resumeChip: $("resumeChip"),
    resumeLabel: $("resumeLabel"),
    resumeClose: $("resumeClose"),
    agentChips: $("agentChips"),
    sceneSub: $("sceneSub"),
    tabbar: document.querySelector(".tabbar"),
    actorLayer: $("actorLayer"),
    previewActors: $("previewActors"),
    previewImg: $("previewImg"),
    sceneImg: $("sceneImg"),
    peekList: $("peekList"),
    peekEmpty: $("peekEmpty"),
    peekTime: $("peekTime"),
    goalChips: $("goalChips"),
    goalEdit: $("goalEdit"),
    goalForm: $("goalForm"),
    goalRows: $("goalRows"),
    goalCancel: $("goalCancel"),
    feed: $("feed"),
    feedEmpty: $("feedEmpty"),
    roomSync: $("roomSync"),
    statusBar: $("statusBar"),
    statusText: $("statusText"),
    refreshRoom: $("refreshRoom"),
    topicChips: $("topicChips"),
    topicList: $("topicList"),
    topicEmpty: $("topicEmpty"),
    topicCount: $("topicCount"),
    healthKv: $("healthKv"),
    healthTime: $("healthTime"),
    healthRefresh: $("healthRefresh"),
    queueList: $("queueList"),
    queueCount: $("queueCount"),
    queueEmpty: $("queueEmpty"),
    timeline: $("timeline"),
    chatDot: $("chatDot"),
    sheet: $("actorSheet"),
    sheetAva: $("sheetAva"),
    sheetName: $("sheetName"),
    sheetRole: $("sheetRole"),
    sheetStatus: $("sheetStatus"),
    sheetList: $("sheetList"),
    mentionInput: $("mentionInput"),
    mentionSend: $("mentionSend"),
    toast: $("toast"),
  };

  /* ---------------- helpers ---------------- */
  function relayBase() {
    return String(CFG.RELAY_URL || "").replace(/\/+$/, "");
  }
  function configReady() {
    const url = relayBase();
    const id = String(CFG.GOOGLE_CLIENT_ID || "");
    return Boolean(url) && !/YOUR-|your-relay|example\.com/i.test(url) &&
      Boolean(id) && !/^YOUR_/.test(id);
  }
  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !data.token) return null;
      if (data.expiresAt && Date.parse(data.expiresAt) <= Date.now()) return null;
      return data;
    } catch (error) {
      return null;
    }
  }
  function saveSession(data) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
  }
  function toast(message, ms) {
    el.toast.textContent = message;
    el.toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.toast.classList.remove("show"), ms || 2400);
  }
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function timeAgo(iso) {
    if (!iso) return "";
    const diff = Math.max(0, Date.now() - Date.parse(iso));
    const min = Math.floor(diff / 60000);
    if (min < 1) return "방금";
    if (min < 60) return min + "분 전";
    const hours = Math.floor(min / 60);
    if (hours < 24) return hours + "시간 전";
    const date = new Date(iso);
    return (date.getMonth() + 1) + "/" + date.getDate();
  }
  function clockText(iso) {
    const d = iso ? new Date(iso) : new Date();
    const h = d.getHours();
    const ampm = h < 12 ? "오전" : "오후";
    const hh = h % 12 === 0 ? 12 : h % 12;
    return ampm + " " + hh + ":" + pad(d.getMinutes());
  }
  function hhmm(iso) {
    const d = iso ? new Date(iso) : new Date();
    return pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function dayKey(d) {
    const date = d instanceof Date ? d : new Date(d);
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }
  function todayLabelText() {
    const d = new Date();
    const days = ["일", "월", "화", "수", "목", "금", "토"];
    return (d.getMonth() + 1) + "월 " + d.getDate() + "일 (" + days[d.getDay()] + ") · " + clockText();
  }
  function excerpt(text, limit) {
    const flat = String(text || "").replace(/\s+/g, " ").trim();
    if (flat.length <= limit) return flat;
    return flat.slice(0, limit).trim() + "…";
  }
  /* 피클·뮤즈·클로드가 스스로 남긴 기록(Note)은 머리말로 주인을 알아봅니다. */
  const NOTE_PREFIX = /^\[(클로드|피클|뮤즈)\s*(의견|기록|요약|메모)\]/;
  function noteWho(item) {
    const found = NOTE_PREFIX.exec(String((item && item.message) || ""));
    if (!found) return null;
    if (found[1] === "클로드") return "claude";
    return found[1] === "피클" ? "pickle" : "muse";
  }
  function noteKind(item) {
    const found = NOTE_PREFIX.exec(String((item && item.message) || ""));
    return found ? found[2] : "기록";
  }
  function roleOf(item) {
    if (!item) return "muse";
    const note = noteWho(item);
    if (note) return note;
    if (item.source === "claude") return "claude";
    return item.source === "pickle" ? "pickle" : "muse";
  }
  function agentByKey(key) {
    return AGENTS.find((a) => a.key === key) || AGENTS[0];
  }
  function nameOf(who) {
    if (who === "claude") return "클로드";
    if (who === "pickle") return "댄핑";
    return "뮤즈";
  }
  function avatarOf(who) {
    return markOf(who);
  }
  /* 댄핑의 실제 모습: 피클 앱 '내 피클' 화면의 주황색 'ㄴ' 캐릭터를 그대로 떠서
     배경만 투명하게 딴 danping-icon.png를 씁니다(새로 그리지 않음). */
  const PICKLE_MARK =
    '<img class="ai-mark pickle-mark" src="danping-icon.png?v=saok7" alt="">';

  /* 클로드 공식 로고: 테라코타(#D97757) 빛살(선버스트). 길이를 조금씩 달리해 손그림 느낌을 냅니다. */
  const CLAUDE_MARK = (function () {
    const rays = [38, 31, 36, 30, 38, 32, 37, 30, 36, 31, 38, 33];
    const widths = [5.2, 4.4, 5, 4.2, 5.2, 4.4, 5, 4.2, 5, 4.4, 5.2, 4.4];
    let body = "";
    rays.forEach((length, index) => {
      const angle = index * 30 + 8;
      const w = widths[index];
      const petal =
        'M0 -4C' + -w + ' -13 ' + -w + ' ' + (7 - length) + ' 0 ' + -length +
        'C' + w + ' ' + (7 - length) + ' ' + w + ' -13 0 -4Z';
      body +=
        '<path d="' + petal + '" transform="translate(50 50) rotate(' + angle + ')" fill="#D97757"/>';
    });
    return (
      '<svg class="ai-mark claude-mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
        body +
      "</svg>"
    );
  })();

  /* 메타 공식 로고: 파랑(#0081FB)→보라(#4F6DF5) 그라데이션 무한대 리본.
     같은 페이지에 여러 번 그려지므로 그라데이션 id는 그릴 때마다 새로 붙입니다
     (id가 겹치면 숨겨진 첫 사본을 참조해 아이콘이 비어 보입니다). */
  let markSeq = 0;
  function museMark() {
    markSeq += 1;
    const gradientId = "museMarkGrad" + markSeq;
    const points = [];
    for (let step = 0; step <= 72; step += 1) {
      const t = (step / 72) * Math.PI * 2;
      const x = 50 + 29 * Math.cos(t);
      const y = 50 + 21 * Math.sin(t) * Math.cos(t);
      points.push((step ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2));
    }
    return (
      '<svg class="ai-mark muse-mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
        '<defs><linearGradient id="' + gradientId + '" x1="12" y1="66" x2="88" y2="34" ' +
          'gradientUnits="userSpaceOnUse">' +
          '<stop offset="0" stop-color="#0081FB"/>' +
          '<stop offset=".5" stop-color="#1877F2"/>' +
          '<stop offset="1" stop-color="#4F6DF5"/>' +
        "</linearGradient></defs>" +
        '<path d="' + points.join(" ") + '" fill="none" stroke="url(#' + gradientId + ')" ' +
          'stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>' +
      "</svg>"
    );
  }

  const MARKS = { pickle: () => PICKLE_MARK, claude: () => CLAUDE_MARK, muse: museMark };
  function markOf(who) {
    return (MARKS[who] || museMark)();
  }
  function markOfAgent(agent) {
    return markOf(agent.key);
  }
  function stripHeader(message) {
    let text = String(message || "");
    text = text.replace(/^\[자동 회의 \d+\/\d+\][^\n]*\n+/, "");
    text = text.replace(/^\[(클로드|피클|뮤즈)\s*(의견|기록|요약|메모)\]\s*/, "");
    text = text.replace(/^사용자 요청:\n?/, "");
    text = text.replace(/^상대 직전 답변:\n?/, "");
    text = text.replace(/\n+첫 턴으로[\s\S]*$/, "");
    text = text.replace(/\n+(이어서 답변해 주세요|마지막 턴입니다)[\s\S]*$/, "");
    text = text.replace(/^"([\s\S]*)"$/, "$1");
    text = text.trim();
    return text || "(내용 없음)";
  }
  function questionText(item) {
    if (isNote(item)) return "";
    if (Number(item.max_turns) > 1 && Number(item.turn_index) >= 2) return "";
    if (Number(item.max_turns) > 1 && Number(item.turn_index) === 1) {
      return item.topic || stripHeader(item.message);
    }
    return stripHeader(item.message);
  }
  /* 멈춘 회의를 이어서 말할 때는 맥락 머리말을 떼고 연희님이 쓴 말만 보여 줍니다. */
  function ownWords(message) {
    const raw = String(message || "");
    const marker = "연희님 추가 의견:";
    const at = raw.indexOf(marker);
    if (at < 0) return "";
    return raw.slice(at + marker.length)
      .replace(/\n+(첫 턴으로|이어서 답변해 주세요|마지막 턴입니다)[\s\S]*$/, "")
      .trim();
  }
  function isNote(item) {
    return Boolean(noteWho(item));
  }
  function lineText(item) {
    const own = String(item.reply || "").trim() || stripHeader(item.message);
    return excerpt(own, 400);
  }
  /* 말풍선 한 줄: 주제가 있으면 주제를, 없으면 본문 앞부분을 16자로 줄여 씁니다. */
  function headlineOf(item) {
    if (!item) return "";
    let text = String(item.topic || "").trim();
    if (!text || /^\[/.test(text)) text = stripHeader(item.reply || item.message || "");
    text = text.replace(/^\[[^\]]*\]\s*/, "").replace(/\s+/g, " ").trim();
    return text ? excerpt(text, 16) : "";
  }
  function bubbleText(key) {
    const st = agentState(key);
    return headlineOf(st.focus) || STATUS[st.status].label;
  }

  /* ---------------- 회의 멈춤 · 이어서 말하기 ---------------- */
  /* 회의 하나는 여러 턴(항목)으로 이루어져 있습니다. 상태별로 회의 단위로 묶어
     '진행 중' 과 '중단됨' 카드를 만들고, 멈춤·이어서 말하기에서 같은 묶음을 씁니다. */
  function meetingGroups(status) {
    const byId = {};
    state.feed.forEach((item) => {
      if (!item.meeting_id || Number(item.max_turns) < 2) return;
      const group = byId[item.meeting_id] ||
        (byId[item.meeting_id] = { id: item.meeting_id, topic: item.topic || "", items: [] });
      group.items.push(item);
      if (!group.topic && item.topic) group.topic = item.topic;
    });
    return Object.keys(byId).map((key) => {
      const group = byId[key];
      const mine = group.items.slice().sort((a, b) => Number(a.turn_index || 0) - Number(b.turn_index || 0));
      const picked = mine.filter((item) => item.status === status);
      if (!picked.length) return null;
      const latest = picked[picked.length - 1];
      return {
        id: group.id,
        topic: excerpt(group.topic || "", 40) || "회의",
        items: mine,
        current: latest,
        maxTurns: Number(latest.max_turns) || 4,
        turn: Number(latest.turn_index) || 1,
        at: latest.created_at,
      };
    }).filter(Boolean).sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  }
  function runningMeetings() {
    return meetingGroups("pending");
  }
  function stoppedMeetings() {
    const resumed = state.resumed || [];
    return meetingGroups("stopped").filter((meeting) => resumed.indexOf(meeting.id) < 0);
  }
  function meetingSummary(meeting) {
    const lines = meeting.items
      .filter((item) => item.reply && String(item.reply).trim())
      .slice(-2)
      .map((item) => nameOf(roleOf(item)) + ": " + excerpt(item.reply, 140));
    return lines.length ? lines.join("\n") : "이전 답변 없음";
  }
  function resumeMessage(resume, text) {
    const summary = String(resume.summary || "").trim() || "이전 답변 없음";
    return "[이전 회의 이어서: " + resume.topic + "]\n" +
      "이전 논의 요약: " + summary + "\n\n" +
      "연희님 추가 의견:\n" + text;
  }
  function loadResume() {
    try {
      const raw = sessionStorage.getItem(RESUME_KEY);
      const saved = raw ? JSON.parse(raw) : null;
      state.resume = saved && saved.resume && saved.resume.meetingId ? saved.resume : null;
      state.resumed = saved && Array.isArray(saved.resumed) ? saved.resumed : [];
    } catch (error) {
      state.resume = null;
      state.resumed = [];
    }
  }
  function saveResume() {
    try {
      sessionStorage.setItem(RESUME_KEY, JSON.stringify({ resume: state.resume, resumed: state.resumed }));
    } catch (error) { /* noop */ }
  }
  /* 저장해 둔 '이어서 말하기'가 사라진 회의를 가리키면 조용히 접습니다. */
  function pruneResume() {
    if (!state.resume) return;
    const found = meetingGroups("stopped").concat(runningMeetings())
      .find((meeting) => meeting.id === state.resume.meetingId);
    if (!found) {
      state.resume = null;
      saveResume();
      return;
    }
    state.resume.topic = found.topic || state.resume.topic;
    state.resume.summary = meetingSummary(found);
  }
  function setResume(meeting) {
    state.resume = { meetingId: meeting.id, topic: meeting.topic, summary: meetingSummary(meeting) };
    saveResume();
  }
  function beginResume(meetingId) {
    const meeting = meetingGroups("stopped").concat(runningMeetings())
      .find((entry) => entry.id === meetingId);
    if (!meeting) return;
    setResume(meeting);
    renderAll();
    switchTab("chat");
    focusComposer();
  }
  function focusComposer() {
    const input = $("roomInput");
    try {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    } catch (error) { /* noop */ }
  }
  function renderResumeChip() {
    const resume = state.resume;
    el.resumeChip.hidden = !resume;
    const input = $("roomInput");
    if (resume) {
      el.resumeLabel.textContent = "💬 '" + resume.topic + "' 이어서 말하기";
      input.placeholder = "멈춘 회의에 이어서 할 말을 적어 주세요";
      return;
    }
    input.placeholder = state.target === "meeting"
      ? "회의 주제나 첫 아이디어를 적어 주세요"
      : "@" + agentByKey(state.target).name + "에게 한마디";
  }
  function demoStopMeeting(meetingId) {
    const now = new Date().toISOString();
    state.feed = state.feed.map((item) => (
      item.meeting_id === meetingId && item.status === "pending"
        ? Object.assign({}, item, { status: "stopped", turns_left: 0, replied_at: item.replied_at || now, stopped_at: now })
        : item
    ));
    return true;
  }
  async function stopMeeting(meetingId) {
    if (state.stopping) return;
    const meeting = runningMeetings().find((entry) => entry.id === meetingId);
    if (!meeting) return;
    state.stopping = true;
    document.querySelectorAll('[data-stop="' + meetingId + '"]').forEach((button) => { button.disabled = true; });
    try {
      if (state.demo) {
        demoStopMeeting(meetingId);
      } else {
        await api("/api/muse-chat/meeting/stop", { method: "POST", body: { meeting_id: meetingId } });
        await syncFeed(true);
      }
      // 멈춤이 실제로 끝난 뒤에 입력창을 잡습니다(실패했는데 "이어서 말하기"로
      // 넘어가면 회의가 아직 도는 줄 모른 채 새 회의를 열게 되니).
      const stopped = meetingGroups("stopped").find((entry) => entry.id === meetingId);
      setResume(stopped || meeting);
      renderAll();
      switchTab("chat");
      focusComposer();
      toast(state.demo
        ? "⏸️ 미리보기 · 회의를 멈췄어요 (실제 전송은 아니에요)"
        : "⏸️ 회의를 멈췄어요 · 아래에 이어서 할 말을 적어 주세요", 3200);
    } catch (error) {
      if (error.message !== "unauthorized") toast(error.message);
    } finally {
      state.stopping = false;
    }
  }

  /* 회의 답변에 섞여 오는 “⚠️ 반대 의견 / ✅ 합의안” 줄을 따로 떼어 냅니다. */
  const RISK_LABEL = /^(?:[⚠❗]\uFE0F?\s*)?(반대\s*의견|반대\s*변호사|리스크|우려|걸리는\s*점)[\s:：·-]*/;
  const DEAL_LABEL = /^(?:[✅✔☑]\uFE0F?\s*)?(합의안|최종\s*합의|합의\s*사항)[\s:：·-]*/;
  function splitCallouts(raw) {
    const text = String(raw || "");
    if (!/[⚠✅✔☑]|반대 의견|리스크|합의안|최종 합의/.test(text)) return null;
    const main = [];
    const risk = [];
    const deal = [];
    let mode = null;
    text.split("\n").forEach((line) => {
      const t = line.trim();
      if (!t) return;
      const riskHit = RISK_LABEL.exec(t);
      if (riskHit) {
        mode = "risk";
        const rest = t.slice(riskHit[0].length).trim();
        if (rest) risk.push(rest);
        return;
      }
      const dealHit = DEAL_LABEL.exec(t);
      if (dealHit) {
        mode = "deal";
        const rest = t.slice(dealHit[0].length).trim();
        if (rest) deal.push(rest);
        return;
      }
      if (mode === "risk") risk.push(t);
      else if (mode === "deal") deal.push(t);
      else main.push(t);
    });
    if (!risk.length && !deal.length) return null;
    return {
      main: main.join("\n").trim(),
      risk: risk.slice(0, 3).join("\n"),
      deal: deal.slice(0, 3).join("\n"),
    };
  }
  function renderCallouts(callout) {
    if (!callout) return "";
    let html = '<div class="callouts">';
    if (callout.risk) {
      html += '<div class="callout risk"><b>⚠️ 반대 의견</b><p>' + escapeHtml(callout.risk) + "</p></div>";
    }
    if (callout.deal) {
      html += '<div class="callout deal"><b>✅ 합의안</b><p>' + escapeHtml(callout.deal) + "</p></div>";
    }
    return html + "</div>";
  }

  /* ---------------- 주제 분류 ---------------- */
  function classify(item) {
    const fields = [
      [String(item.topic || ""), 3],
      [String(item.message || ""), 2],
      [String(item.reply || ""), 1],
    ];
    let best = { key: "work", score: 0 };
    TOPICS.forEach((topic) => {
      if (!topic.words.length) return;
      let score = 0;
      topic.words.forEach((word) => {
        fields.forEach(([text, weight]) => {
          if (!text) return;
          const lower = text.toLowerCase();
          let index = lower.indexOf(word);
          let hits = 0;
          while (index >= 0 && hits < 6) {
            hits += 1;
            index = lower.indexOf(word, index + word.length);
          }
          score += hits * weight;
        });
      });
      if (score > best.score) best = { key: topic.key, score: score };
    });
    return best.key;
  }
  function topicLabel(key) {
    const found = TOPICS.find((t) => t.key === key);
    const fallback = TOPICS.find((t) => t.key === "work") || TOPICS[TOPICS.length - 1];
    return found ? found.label : fallback.label;
  }

  /* ---------------- API ---------------- */
  function demoResponse(path) {
    if (path.indexOf("/api/agent-chat/feed") === 0) {
      return { ok: true, items: DEMO_ITEMS.slice(), count: DEMO_ITEMS.length };
    }
    if (path.indexOf("/api/state/health") === 0) {
      return {
        ok: true,
        github: { enabled: true, repo: "sample/relay", branch: "state", path: "relay_state.json", pushes: 42, last_ok_at: new Date().toISOString(), last_error: null },
        server_time: new Date().toISOString(),
      };
    }
    return { ok: true };
  }

  async function api(path, options) {
    const opts = options || {};
    if (state.demo) return demoResponse(path);
    const session = getSession();
    const headers = { Accept: "application/json" };
    if (session) headers.Authorization = "Bearer " + session.token;
    let body;
    if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.body);
    }
    let response;
    try {
      response = await fetch(relayBase() + path, {
        method: opts.method || "GET",
        headers: headers,
        body: body,
        cache: "no-store",
      });
    } catch (error) {
      setLive("down");
      throw new Error("릴레이에 연결하지 못했어요. 잠시 뒤 다시 시도할게요.");
    }
    if (response.status === 401) {
      logout("세션이 만료됐어요. 다시 로그인해 주세요.");
      throw new Error("unauthorized");
    }
    if (response.status === 429) {
      const wait = response.headers.get("Retry-After") || "잠시";
      throw new Error("요청이 잠깐 몰렸어요. " + wait + "초 뒤에 다시 해 주세요.");
    }
    let data = {};
    try { data = await response.json(); } catch (error) { data = {}; }
    if (!response.ok) {
      setLive("down");
      throw new Error(data.detail || data.error || "요청을 처리하지 못했어요 (" + response.status + ")");
    }
    setLive("up");
    return data;
  }

  function setLive(status) {
    state.live = status;
    el.liveBadge.classList.remove("down", "demo");
    if (state.demo) {
      el.liveBadge.classList.add("demo");
      el.liveText.textContent = "미리보기";
      return;
    }
    if (status === "up") {
      el.liveText.textContent = "LIVE";
    } else if (status === "down") {
      el.liveBadge.classList.add("down");
      el.liveText.textContent = "오프라인";
    } else {
      el.liveText.textContent = "연결 확인 중";
    }
  }

  /* ---------------- 로그인 ---------------- */
  let googleReady = false;

  function initGoogle() {
    if (!configReady()) return false;
    if (!(window.google && window.google.accounts && window.google.accounts.id)) return false;
    window.google.accounts.id.initialize({
      client_id: CFG.GOOGLE_CLIENT_ID,
      callback: handleCredential,
      auto_select: false,
      cancel_on_tap_outside: true,
    });
    window.google.accounts.id.renderButton(el.gsiSlot, {
      type: "standard",
      theme: "outline",
      size: "large",
      shape: "pill",
      text: "signin_with",
      locale: "ko",
    });
    googleReady = true;
    return true;
  }

  async function handleCredential(response) {
    el.loginMsg.textContent = "";
    try {
      const data = await api("/api/auth/google", {
        method: "POST",
        body: { credential: response.credential },
      });
      saveSession({ token: data.token, email: data.email, expiresAt: data.expires_at });
      boot();
      toast("입장했어요. 오늘도 반가워요 🌸");
    } catch (error) {
      if (error.message !== "unauthorized") el.loginMsg.textContent = error.message;
    }
  }

  function logout(message) {
    sessionStorage.removeItem(SESSION_KEY);
    stopTimers();
    el.appView.hidden = true;
    el.whoBox.hidden = true;
    el.headerLogin.hidden = false;
    el.loginView.hidden = false;
    el.loginMsg.textContent = message || "";
    el.sheet.hidden = true;
    renderPreviewActors();
    if (googleReady) {
      try { window.google.accounts.id.disableAutoSelect(); } catch (error) { /* noop */ }
    }
  }

  function showLogin() {
    el.appView.hidden = true;
    el.loginView.hidden = false;
    el.whoBox.hidden = true;
    el.headerLogin.hidden = false;
    el.tabbar.hidden = true;
    renderPreviewActors();
    if (!configReady()) {
      el.configWarn.hidden = false;
      el.gsiSlot.hidden = true;
      el.loginSetupHint.hidden = false;
      setLive("unknown");
    } else if (state.live === "unknown") {
      pingPublicHealth();
    }
  }

  async function pingPublicHealth() {
    try {
      const response = await fetch(relayBase() + "/health", { cache: "no-store" });
      if (!response.ok) throw new Error("bad");
      setLive("up");
    } catch (error) {
      setLive("down");
    }
  }

  function renderPreviewActors() {
    if (!el.previewActors) return;
    el.previewActors.innerHTML = AGENTS.map((agent) => (
      '<span class="actor ' + (agent.previewStatus || "idle") + '" style="--x:' + agent.x + '%;--y:' + agent.y + '%">' +
        '<span class="bubble"><span class="bx">' + escapeHtml(agent.preview || "") + "</span></span>" +
        '<span class="face">' + markOfAgent(agent) + "</span>" +
        '<span class="plate">' + agent.name + "</span>" +
      "</span>"
    )).join("");
  }

  /* ---------------- 에이전트 상태 ---------------- */
  function itemsOf(key) {
    const agent = agentByKey(key);
    return state.feed.filter((item) => agent.sources.indexOf(item.source) >= 0);
  }
  function agentState(key) {
    const mine = itemsOf(key);
    const pending = mine.filter((item) => item.status === "pending");
    const done = mine
      .filter((item) => item.status === "done")
      .sort((a, b) => String(b.replied_at || b.created_at).localeCompare(String(a.replied_at || a.created_at)));
    const last = done[0];
    let status = "off";
    if (pending.length) status = "busy";
    else if (last) {
      const at = Date.parse(last.replied_at || last.created_at);
      const age = Date.now() - at;
      if (age < 10 * 60000) status = "fresh";
      else if (dayKey(at) === dayKey(new Date())) status = "idle";
      else status = "off";
    }
    return {
      status: status,
      pending: pending.length,
      last: last || pending[0] || null,
      // 말풍선은 지금 붙잡고 있는 일(대기 턴)을 먼저, 없으면 최근 답장을 보여 줍니다.
      focus: pending[0] || last || null,
      lastAt: last ? (last.replied_at || last.created_at) : null,
      count: mine.length,
    };
  }
  function statusOf(key) { return STATUS[agentState(key).status]; }
  function statusLabel(key) { return STATUS[agentState(key).status].label; }

  /* ---------------- 렌더: KPI · 칩 · 씬 ---------------- */
  function renderKpi() {
    const states = AGENTS.map((a) => agentState(a.key));
    const working = states.filter((s) => s.status === "busy" || s.status === "fresh").length;
    const today = dayKey(new Date());
    const todayCount = state.feed.filter((item) => item.created_at && dayKey(item.created_at) === today).length;
    const pending = state.feed.filter((item) => item.status === "pending").length;
    const meetings = new Set(
      state.feed
        .filter((item) => item.status === "pending" && Number(item.max_turns) > 1)
        .map((item) => item.meeting_id)
        .filter(Boolean)
    ).size;
    el.kpiWorking.textContent = working + "/3";
    el.kpiToday.textContent = String(todayCount);
    el.kpiPending.textContent = String(pending);
    el.kpiMeetings.textContent = String(meetings);
    el.chatDot.hidden = pending === 0;
    el.chatDot.textContent = pending > 9 ? "9+" : String(pending);
    const busy = states.filter((s) => s.status === "busy").length;
    if (state.feed.length === 0) el.sceneSub.textContent = "아직 조용해요";
    else if (busy) el.sceneSub.textContent = AGENTS.length + "명 중 " + working + "명 일하는 중이에요";
    else el.sceneSub.textContent = working ? working + "명이 방금까지 일했어요" : "모두 쉬는 중이에요";
  }

  function renderAgentChips() {
    el.agentChips.innerHTML = AGENTS.map((agent) => {
      const st = agentState(agent.key);
      return (
        '<button type="button" class="agent-chip ' + st.status + '" data-who="' + agent.key + '">' +
          '<span class="ava" aria-hidden="true">' + markOfAgent(agent) + "</span>" +
          agent.name + ' <span class="st">· ' + STATUS[st.status].label +
          (st.pending ? " " + st.pending : "") + "</span>" +
        "</button>"
      );
    }).join("");
  }

  function renderActors() {
    el.actorLayer.innerHTML = AGENTS.map((agent) => {
      const st = agentState(agent.key);
      const head = bubbleText(agent.key);
      const label = agent.name + " " + STATUS[st.status].label + " · " + head + " · 최근 상태 보기";
      return (
        '<button type="button" class="actor ' + st.status + '" data-who="' + agent.key + '" ' +
          'style="--x:' + agent.x + '%;--y:' + agent.y + '%" ' +
          'aria-label="' + escapeHtml(label) + '">' +
          '<span class="bubble"><span class="bx">' + escapeHtml(head) + "</span></span>" +
          '<span class="face">' + markOfAgent(agent) + "</span>" +
          '<span class="plate">' + agent.name + "</span>" +
        "</button>"
      );
    }).join("");
  }

  /* ---------------- 렌더: 단톡방 ---------------- */
  function buildEntries(items) {
    const entries = [];
    items.forEach((item) => {
      const meeting = Number(item.max_turns) > 1;
      const responder = roleOf(item);
      const badge = meeting ? item.turn_index + "/" + item.max_turns : "";
      const stamp = item.replied_at || item.created_at;
      let emittedStopped = false;
      if (isNote(item)) {
        const noteCallout = splitCallouts(item.reply || "");
        entries.push({
          kind: "reply", item: item, who: roleOf(item), stamp: stamp, badge: "",
          text: noteCallout ? noteCallout.main : (item.reply || stripHeader(item.message)),
          callout: noteCallout, note: true,
        });
        return;
      }
      if (meeting && Number(item.turn_index) >= 2) {
        if (item.status === "stopped") {
          emittedStopped = true;
          entries.push({
            kind: "stopped", item: item, stamp: item.stopped_at || item.created_at,
            text: "⏸️ " + nameOf(responder) + " " + item.turn_index + "/" + item.max_turns + "턴에서 회의 중단됨",
          });
        } else {
          entries.push({
            kind: "badge", item: item, stamp: item.created_at,
            text: "🤝 회의 " + item.turn_index + "/" + item.max_turns + " · " +
              nameOf(responder) + (item.status === "done" ? "에게 전달됨" : "에게 전달 중"),
          });
        }
      } else {
        entries.push({ kind: "me", item: item, text: ownWords(item.message) || questionText(item) || "(회의 주제)", badge: badge, stamp: item.created_at });
      }
      if (item.status === "done" && item.reply) {
        const callout = splitCallouts(item.reply);
        entries.push({
          kind: "reply", item: item, who: responder, badge: badge, stamp: stamp,
          text: callout ? callout.main : item.reply, callout: callout,
        });
      } else if (item.status === "pending") {
        entries.push({ kind: "pending", item: item, who: responder, badge: badge, stamp: item.created_at });
      } else if (item.status === "stopped" && !emittedStopped) {
        entries.push({
          kind: "stopped", item: item, stamp: item.stopped_at || item.created_at,
          text: "⏸️ 회의 중단됨 · " + item.turn_index + "/" + item.max_turns + "턴에서 멈췄어요",
        });
      }    });
    return entries;
  }

  function renderEntry(entry) {
    if (entry.kind === "badge") return '<div class="badge-line">' + escapeHtml(entry.text) + "</div>";
    if (entry.kind === "stopped") return '<div class="badge-line stopped">' + escapeHtml(entry.text) + "</div>";
    if (entry.kind === "me") {
      return (
        '<div class="msg me"><div class="bubble-wrap">' +
          '<div class="nameplate">' +
            (entry.badge ? '<span class="turn-badge">회의 ' + entry.badge + "</span>" : "") +
            '<span>연희</span><time>' + clockText(entry.stamp) + "</time></div>" +
          '<div class="bubble me">' + escapeHtml(entry.text) + "</div>" +
        "</div></div>"
      );
    }
    if (entry.kind === "pending") {
      return (
        '<div class="msg"><div class="avatar ' + entry.who + '" aria-hidden="true">' + markOf(entry.who) + "</div>" +
          '<div class="bubble-wrap"><div class="nameplate">' +
            '<span class="who-' + entry.who + '">' + nameOf(entry.who) + "</span>" +
            (entry.badge ? '<span class="turn-badge">회의 ' + entry.badge + "</span>" : "") +
            "<time>" + clockText(entry.stamp) + "</time></div>" +
            '<div class="bubble ' + entry.who + ' pending" aria-label="답변 작성 중"><i></i><i></i><i></i></div>' +
          "</div></div>"
      );
    }
    return (
      '<div class="msg"><div class="avatar ' + entry.who + '" aria-hidden="true">' + markOf(entry.who) + "</div>" +
        '<div class="bubble-wrap"><div class="nameplate">' +
          '<span class="who-' + entry.who + '">' + nameOf(entry.who) + "</span>" +
          (entry.note ? '<span class="turn-badge note">기록</span>' : "") +
          (entry.badge ? '<span class="turn-badge">회의 ' + entry.badge + "</span>" : "") +
          "<time>" + clockText(entry.stamp) + "</time></div>" +
          (entry.text ? '<div class="bubble ' + entry.who + '">' + escapeHtml(entry.text) + "</div>" : "") +
          renderCallouts(entry.callout) +
        "</div></div>"
    );
  }

  function renderChat() {
    const entries = buildEntries(state.feed);
    const nearBottom = (window.innerHeight + window.scrollY) >= (document.body.scrollHeight - 260);
    const grew = state.feed.length !== state.feedCount;
    state.feedCount = state.feed.length;
    el.feedEmpty.hidden = entries.length > 0;
    el.feed.innerHTML = entries.map(renderEntry).join("");
    updateStatusBar();
    if (state.tab === "chat" && (nearBottom || grew)) scrollChatToEnd();
  }

  function scrollChatToEnd() {
    requestAnimationFrame(() => {
      window.scrollTo(0, document.body.scrollHeight);
    });
  }

  function updateStatusBar() {
    const pending = state.feed.filter((item) => item.status === "pending");
    el.statusBar.classList.toggle("waiting", pending.length > 0);
    if (!pending.length) {
      el.statusText.textContent = state.feed.length
        ? "최신 상태예요 · 새 답변이 오면 " + Math.max(0, Math.round(state.countdown)) + "초 안에 보여 드려요"
        : "아직 대화가 없어요 · 아래에 첫 질문을 남겨 보세요";
      return;
    }
    const who = pending[pending.length - 1];
    const key = roleOf(who);
    const hint = key === "pickle" ? "피클은 5분 안에 확인해요"
      : key === "claude" ? "클로드는 앱에서 커넥터로 답해요"
        : "뮤즈가 쓰는 중이에요";
    el.statusText.textContent = pending.length + "턴 기다리는 중 · " + nameOf(key) + " · " + hint;
  }

  function renderPeek() {
    const entries = buildEntries(state.feed).slice(-4).reverse();
    const top = entries.filter((entry) => entry.kind !== "badge" && entry.kind !== "stopped").slice(0, 3);
    el.peekEmpty.hidden = top.length > 0;
    el.peekTime.textContent = top[0] && top[0].stamp ? timeAgo(top[0].stamp) : "";
    el.peekList.innerHTML = top.map((entry) => {
      const who = entry.kind === "me" ? "me" : entry.who;
      const whoName = entry.kind === "me" ? "연희" : nameOf(entry.who);
      const text = entry.kind === "pending" ? "답변을 쓰고 있어요…" : entry.text;
      return (
        '<div class="peek"><span class="ava ' + who + '" aria-hidden="true">' +
          (who === "me" ? "🙋" : markOf(entry.who)) + "</span>" +
          '<div class="body"><div class="who-line"><b>' + whoName + "</b><time>" + timeAgo(entry.stamp) + "</time></div>" +
          '<div class="text">' + escapeHtml(excerpt(text, 90)) + "</div></div></div>"
      );
    }).join("");
  }

  /* ---------------- 렌더: 주제별 기록 ---------------- */
  function renderTopics() {
    const tagged = state.feed.map((item) => ({ item: item, topic: classify(item) })).reverse();
    const counts = { all: tagged.length };
    TOPICS.forEach((topic) => { counts[topic.key] = 0; });
    tagged.forEach((entry) => { counts[entry.topic] = (counts[entry.topic] || 0) + 1; });

    el.topicChips.innerHTML = [{ key: "all", label: "전체" }].concat(TOPICS).map((topic) => (
      '<button type="button" class="topic-chip' + (state.topic === topic.key ? " on" : "") + '" ' +
        'data-topic="' + topic.key + '" aria-pressed="' + (state.topic === topic.key ? "true" : "false") + '">' +
        topic.label + '<span class="n">' + (counts[topic.key] || 0) + "</span></button>"
    )).join("");

    const list = state.topic === "all" ? tagged : tagged.filter((entry) => entry.topic === state.topic);
    el.topicCount.textContent = list.length + "건";
    el.topicEmpty.hidden = list.length > 0;
    el.topicList.innerHTML = list.slice(0, 60).map((entry) => {
      const item = entry.item;
      const who = roleOf(item);
      const note = isNote(item);
      const head = String(item.topic || "").trim() || (note ? stripHeader(item.message) : questionText(item));
      const body = String(item.reply || "").trim();
      return (
        '<article class="note-item' + (note ? " is-note" : "") + '">' +
          '<div class="note-top">' +
            '<b class="who-' + who + '">' + markOf(who) + " " + nameOf(who) + "</b>" +
            (note ? '<span class="note-kind">' + escapeHtml(noteKind(item)) + "</span>" : "") +
            '<time>' + timeAgo(item.replied_at || item.created_at) + "</time>" +
            '<span class="note-tag">' + topicLabel(entry.topic) + "</span>" +
            (Number(item.max_turns) > 1 ? '<span class="note-tag">회의 ' + item.turn_index + "/" + item.max_turns + "</span>" : "") +
          "</div>" +
          '<div class="note-text">' + escapeHtml(head || "(내용 없음)") + "</div>" +
          (body ? '<div class="note-reply">' + escapeHtml(body) + "</div>" : "") +
        "</article>"
      );
    }).join("");
  }

  /* ---------------- 렌더: 작업 로그 ---------------- */
  function renderHealth() {
    const rows = [];
    const h = state.health;
    if (!h) {
      rows.push(kv("서버 상태", state.demo ? "미리보기" : "확인 중", "warn"));
    } else {
      const gh = h.github || {};
      rows.push(kv("릴레이", h.ok ? "정상 응답" : "응답 이상", h.ok ? "ok" : "bad"));
      rows.push(kv("영구 저장(GitHub)", gh.enabled ? "켜짐" : "꺼짐", gh.enabled ? "ok" : "warn"));
      rows.push(kv("마지막 저장", gh.last_ok_at ? timeAgo(gh.last_ok_at) + " (" + clockText(gh.last_ok_at) + ")" : "기록 없음", gh.last_ok_at ? "ok" : "warn"));
      rows.push(kv("상태 푸시", (gh.pushes || 0) + "회", ""));
      if (gh.last_error) rows.push(kv("마지막 오류", gh.last_error, "bad"));
      rows.push(kv("서버 시각", h.server_time ? clockText(h.server_time) : "-", ""));
    }
    rows.push(kv("마지막 확인", state.healthAt ? timeAgo(state.healthAt) : "-", ""));
    el.healthKv.innerHTML = rows.join("");
    el.healthTime.textContent = state.healthAt ? timeAgo(state.healthAt) : "";
  }
  function kv(k, v, cls) {
    return '<div class="kv-row"><span class="k">' + escapeHtml(k) + '</span><span class="v ' +
      (cls || "") + '">' + escapeHtml(String(v)) + "</span></div>";
  }

  function renderQueue() {
    const pending = state.feed.filter((item) => item.status === "pending");
    el.queueCount.textContent = pending.length + "건";
    el.queueEmpty.hidden = pending.length > 0;
    el.queueList.innerHTML = pending.map((item) => {
      const who = roleOf(item);
      return (
        '<div class="queue-item">' +
          '<span class="q-target ' + who + '">' + nameOf(who) + "</span>" +
          '<span class="q-text">' + escapeHtml(excerpt(item.topic || questionText(item), 60)) + "</span>" +
          "<time>" + timeAgo(item.created_at) + "</time>" +
        "</div>"
      );
    }).join("");
  }

  function renderTimeline() {
    const items = state.feed.slice().reverse().slice(0, 12);
    el.timeline.innerHTML = items.map((item) => {
      const who = roleOf(item);
      const pending = item.status === "pending";
      const paused = item.status === "stopped";
      const stamp = item.replied_at || item.created_at;
      return (
        '<li class="tl-item"><span class="tl-dot" aria-hidden="true">' + (paused ? "⏸️" : pending ? "⏳" : "💬") + "</span>" +
          '<div class="tl-body"><div class="tl-line">' +
            "<b>" + markOf(who) + " " + nameOf(who) + "</b>" +
            "<time>" + timeAgo(stamp) + "</time>" +
            '<span class="note-tag">' + (paused ? "중단" : pending ? "대기" : "완료") + "</span>" +
          "</div>" +
          '<div class="tl-text">' + escapeHtml(lineText(item)) + "</div></div></li>"
      );
    }).join("");
    if (!items.length) el.timeline.innerHTML = '<li class="tl-item"><div class="tl-body"><div class="tl-text">아직 활동이 없어요.</div></div></li>';
  }

  /* ---------------- 렌더: DONE / LIVE 현황 ---------------- */
  function flowTitle(item) {
    const text = String(item.topic || "").trim() || stripHeader(item.message);
    return excerpt(text.replace(/^\[[^\]]*\]\s*/, ""), 26);
  }
  function renderFlow() {
    const today = dayKey(new Date());
    const done = state.feed
      .filter((item) => item.status === "done")
      .sort((a, b) => String(b.replied_at || b.created_at).localeCompare(String(a.replied_at || a.created_at)));
    const todayDone = done.filter((item) => dayKey(item.replied_at || item.created_at) === today);
    const shown = (todayDone.length ? todayDone : done).slice(0, 4);
    el.flowDate.textContent = todayDone.length
      ? (new Date().getMonth() + 1) + "/" + new Date().getDate() + " 오늘"
      : "가장 최근 기록";
    el.doneCount.textContent = (todayDone.length || done.length) + "건";
    el.doneEmpty.hidden = shown.length > 0;
    el.doneList.innerHTML = shown.map((item) => {
      const who = roleOf(item);
      return (
        '<li class="flow-row">' +
          '<span class="flow-badge ' + who + '">' + markOf(who) + nameOf(who) + "</span>" +
          '<span class="flow-title">' + escapeHtml(flowTitle(item)) + "</span>" +
          "<time>" + hhmm(item.replied_at || item.created_at) + "</time>" +
        "</li>"
      );
    }).join("");

    const running = runningMeetings();
    const stopped = stoppedMeetings().slice(0, 1);
    const singles = state.feed
      .filter((item) => item.status === "pending" && Number(item.max_turns) < 2)
      .slice(0, 2);
    if (!running.length && !stopped.length && !singles.length) {
      el.liveList.innerHTML = '<p class="flow-idle">지금은 모두 대기 중이에요 🌸</p>';
      return;
    }
    const parts = [];
    running.forEach((meeting) => {
      const who = roleOf(meeting.current);
      const maxTurns = meeting.maxTurns;
      const turn = meeting.turn;
      const pct = Math.round(Math.min(1, turn / maxTurns) * 100);
      parts.push(
        '<div class="flow-live-group">' +
          '<div class="flow-live-row">' +
            '<span class="flow-badge ' + who + '">' + markOf(who) + nameOf(who) + "</span>" +
            '<span class="flow-title">' + escapeHtml(meeting.topic) + "</span>" +
            '<button type="button" class="stop-btn" data-stop="' + escapeHtml(meeting.id) + '" ' +
              'aria-label="' + escapeHtml(meeting.topic) + ' 회의 멈춤">⏸️ 회의 멈춤</button>' +
          "</div>" +
          '<div class="flow-bar"><i style="width:' + pct + '%"></i></div>' +
          '<div class="flow-bar-info"><span>회의 진행</span><span>' + turn + "/" + maxTurns +
            "턴 · " + Math.max(0, maxTurns - turn) + "턴 남음</span></div>" +
        "</div>"
      );
    });
    stopped.forEach((meeting) => {
      parts.push(
        '<div class="flow-live-group stopped">' +
          '<div class="flow-live-row">' +
            '<span class="flow-badge paused" aria-hidden="true">⏸️</span>' +
            '<span class="flow-title">' + escapeHtml(meeting.topic) + "</span>" +
            '<button type="button" class="resume-btn" data-resume="' + escapeHtml(meeting.id) + '">💬 이어서 말하기</button>' +
          "</div>" +
          '<div class="flow-bar-info"><span>⏸️ 중단됨</span><span>' + meeting.turn + "/" + meeting.maxTurns +
            "턴에서 멈춤</span></div>" +
        "</div>"
      );
    });
    singles.forEach((item) => {
      const who = roleOf(item);
      parts.push(
        '<div class="flow-live-group">' +
          '<div class="flow-live-row">' +
            '<span class="flow-badge ' + who + '">' + markOf(who) + nameOf(who) + "</span>" +
            '<span class="flow-title">' + escapeHtml(flowTitle(item)) + "</span>" +
          "</div>" +
          '<div class="flow-bar wait"><i style="width:100%"></i></div>' +
          '<div class="flow-bar-info"><span>답변 작성 중</span><span>답변 대기</span></div>' +
        "</div>"
      );
    });
    el.liveList.innerHTML = parts.join("");
  }

  /* 단톡방 입력창 바로 위의 '진행 중인 회의' 배너. 멈춘 회의는 이어서 말하기 칩이
     떠 있는 동안에는 숨기고, 칩을 닫으면 다시 나와 길을 잃지 않게 합니다. */
  function renderMeetingBar() {
    const running = runningMeetings();
    const resumeId = state.resume ? state.resume.meetingId : null;
    const stopped = stoppedMeetings().filter((meeting) => meeting.id !== resumeId);
    const empty = !running.length && !stopped.length;
    el.meetingBar.hidden = empty;
    if (empty) {
      el.meetingBarList.innerHTML = "";
      el.meetingBarCount.textContent = "";
      return;
    }
    el.meetingBarCount.textContent = running.length ? running.length + "개 진행 중" : "이어서 말할 수 있어요";
    el.meetingBarTitle.textContent = running.length ? "🤝 진행 중인 회의" : "⏸️ 멈춘 회의";
    const rows = [];
    running.forEach((meeting) => {
      rows.push(
        '<div class="meeting-item running">' +
          '<span class="meeting-ico" aria-hidden="true">🤝</span>' +
          '<span class="meeting-body"><b>' + escapeHtml(meeting.topic) + "</b>" +
            "<small>" + meeting.turn + "/" + meeting.maxTurns + "턴 · " + nameOf(roleOf(meeting.current)) + " 차례</small></span>" +
          '<button type="button" class="stop-btn" data-stop="' + escapeHtml(meeting.id) + '">⏸️ 회의 멈춤</button>' +
        "</div>"
      );
    });
    stopped.forEach((meeting) => {
      rows.push(
        '<div class="meeting-item stopped">' +
          '<span class="meeting-ico" aria-hidden="true">⏸️</span>' +
          '<span class="meeting-body"><b>' + escapeHtml(meeting.topic) + "</b>" +
            "<small>중단됨 · " + meeting.turn + "/" + meeting.maxTurns + "턴에서 멈춤</small></span>" +
          '<button type="button" class="resume-btn" data-resume="' + escapeHtml(meeting.id) + '">💬 이어서 말하기</button>' +
        "</div>"
      );
    });
    el.meetingBarList.innerHTML = rows.join("");
  }

  function renderAll() {
    pruneResume();
    renderKpi();
    renderAgentChips();
    renderActors();
    renderFlow();
    renderMeetingBar();
    renderResumeChip();
    renderPeek();
    renderTopics();
    renderQueue();
    renderTimeline();
    if (state.tab === "chat") renderChat();
    if (state.tab === "log") renderHealth();
  }

  /* ---------------- 목표 칩 ---------------- */
  const DEFAULT_GOALS = [
    { label: "2027 플랜", date: "2027-01-01" },
    { label: "목표 체중", date: "" },
    { label: "적금 루틴", date: "" },
  ];
  function loadGoals() {
    try {
      const raw = localStorage.getItem(GOALS_KEY);
      const saved = raw ? JSON.parse(raw) : null;
      state.goals = Array.isArray(saved) && saved.length === 3 ? saved : DEFAULT_GOALS.map((g) => Object.assign({}, g));
    } catch (error) {
      state.goals = DEFAULT_GOALS.map((g) => Object.assign({}, g));
    }
  }
  function saveGoals() {
    try { localStorage.setItem(GOALS_KEY, JSON.stringify(state.goals)); } catch (error) { /* noop */ }
  }
  function dday(dateText) {
    if (!dateText) return null;
    const target = new Date(dateText + "T00:00:00");
    if (Number.isNaN(target.getTime())) return null;
    const today = new Date();
    const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const days = Math.round((target - base) / 86400000);
    if (days === 0) return { text: "D-DAY", cls: "soon" };
    if (days > 0) return { text: "D-" + days, cls: days <= 30 ? "soon" : "" };
    return { text: "D+" + Math.abs(days), cls: "done" };
  }
  function renderGoals() {
    el.goalChips.innerHTML = state.goals.map((goal) => {
      const dd = dday(goal.date);
      return (
        '<span class="goal-chip">' + escapeHtml(goal.label) +
          (dd ? '<span class="dday ' + dd.cls + '">' + dd.text + "</span>" : "") +
        "</span>"
      );
    }).join("");
  }
  function openGoalEditor() {
    el.goalRows.innerHTML = state.goals.map((goal, index) => (
      '<div class="goal-row">' +
        '<input type="text" maxlength="18" data-goal-label="' + index + '" value="' + escapeHtml(goal.label) + '" placeholder="목표 이름">' +
        '<input type="date" data-goal-date="' + index + '" value="' + escapeHtml(goal.date || "") + '" aria-label="날짜">' +
      "</div>"
    )).join("");
    el.goalForm.hidden = false;
    el.goalChips.hidden = true;
    el.goalEdit.hidden = true;
  }
  function closeGoalEditor() {
    el.goalForm.hidden = true;
    el.goalChips.hidden = false;
    el.goalEdit.hidden = false;
  }
  function submitGoals(event) {
    event.preventDefault();
    const next = state.goals.map((goal, index) => {
      const labelInput = el.goalRows.querySelector('[data-goal-label="' + index + '"]');
      const dateInput = el.goalRows.querySelector('[data-goal-date="' + index + '"]');
      return {
        label: (labelInput && labelInput.value.trim()) || goal.label,
        date: (dateInput && dateInput.value) || "",
      };
    });
    state.goals = next;
    saveGoals();
    renderGoals();
    closeGoalEditor();
    toast("목표 칩을 저장했어요");
  }

  /* ---------------- 시트(캐릭터 상세) ---------------- */
  function openSheet(key) {
    const agent = agentByKey(key);
    const st = agentState(key);
    state.sheetWho = key;
    el.sheetAva.innerHTML = markOf(key);
    el.sheetAva.style.background = key === "pickle" ? "var(--mint)" : key === "muse" ? "var(--lav)" : "var(--peach)";
    el.sheetName.textContent = agent.name;
    el.sheetRole.textContent = agent.role;
    el.sheetStatus.textContent = STATUS[st.status].label;
    el.sheetStatus.className = "sheet-status " + st.status;
    const mine = itemsOf(key).slice().reverse().slice(0, 5);
    el.sheetList.innerHTML = mine.length ? mine.map((item) => (
      '<div class="sheet-note">' + escapeHtml(excerpt(lineText(item), 220)) +
        '<span class="t">' + (item.status === "pending" ? "답변 대기 · " : "") + timeAgo(item.replied_at || item.created_at) + "</span>" +
      "</div>"
    )).join("") : '<p class="empty small">아직 이 AI의 기록이 없어요.</p>';
    el.mentionInput.placeholder = "@" + agent.name + "에게 한마디";
    el.mentionInput.value = "";
    el.sheet.hidden = false;
    setTimeout(() => { try { el.mentionInput.focus(); } catch (error) { /* noop */ } }, 60);
  }
  function closeSheet() {
    el.sheet.hidden = true;
    state.sheetWho = null;
  }

  async function sendMention() {
    const key = state.sheetWho;
    const text = el.mentionInput.value.trim();
    if (!key || !text || state.sending) return;
    if (state.demo) { toast("미리보기 모드에서는 전송되지 않아요"); return; }
    state.sending = true;
    el.mentionSend.disabled = true;
    try {
      await api("/api/muse-chat/send", {
        method: "POST",
        body: { message: text, source: SOURCE_OF[key], meeting_turns: 1 },
      });
      el.mentionInput.value = "";
      closeSheet();
      toast(agentByKey(key).name + "에게 전달했어요");
      await syncFeed(true);
      switchTab("chat");
    } catch (error) {
      if (error.message !== "unauthorized") toast(error.message);
    } finally {
      state.sending = false;
      el.mentionSend.disabled = false;
    }
  }

  /* ---------------- 보내기 ---------------- */
  async function sendTo(target, text, extra) {
    const meeting = target === "meeting";
    const source = meeting ? "web" : SOURCE_OF[target];
    const body = {
      message: text,
      source: source,
      meeting_turns: meeting ? state.turns : 1,
    };
    if (extra && extra.topic) body.topic = extra.topic;
    if (state.demo) {
      toast("미리보기 모드에서는 실제로 전송되지 않아요");
      return false;
    }
    await api("/api/muse-chat/send", { method: "POST", body: body });
    return true;
  }

  function finishResume(resume) {
    if (!resume) return;
    state.resumed = (state.resumed || []).concat([resume.meetingId]).slice(-40);
    state.resume = null;
    saveResume();
    renderResumeChip();
  }
  /* 미리보기에서는 전송 대신 화면 안에서만 새 회의 카드를 만들어 흐름을 보여 줍니다. */
  function demoAppendMeeting(message, resume) {
    const now = new Date().toISOString();
    const topic = resume ? resume.topic : excerpt(String(message).split("\n")[0], 40);
    const maxTurns = state.turns;
    const id = "demo" + Math.random().toString(16).slice(2, 8);
    state.feed = state.feed.concat([{
      id: id,
      message: "[자동 회의 1/" + maxTurns + "] " + topic + "\n\n사용자 요청:\n" + message +
        "\n\n첫 턴으로 기회·아이디어를 내 주세요.",
      source: "agent-room",
      status: "pending",
      reply: null,
      created_at: now,
      replied_at: null,
      acked: false,
      acked_at: null,
      meeting_id: "demo-" + id,
      topic: topic,
      turn_index: 1,
      max_turns: maxTurns,
      turns_left: Math.max(0, maxTurns - 1),
    }]);
  }

  async function sendComposer() {
    const input = $("roomInput");
    const text = input.value.trim();
    if (!text || state.sending) return;
    const resume = state.resume;
    const target = resume ? "meeting" : state.target;
    const message = resume ? resumeMessage(resume, text) : text;
    state.sending = true;
    $("roomSend").disabled = true;
    try {
      if (resume) setTarget("meeting");
      if (state.demo && resume) {
        demoAppendMeeting(message, resume);
        input.value = "";
        autosize(input);
        finishResume(resume);
        renderAll();
        toast("미리보기 · 이전 회의 맥락을 붙여 새 회의를 열었어요");
        return;
      }
      const ok = await sendTo(target, message, resume ? { topic: resume.topic } : null);
      if (ok) {
        input.value = "";
        autosize(input);
        finishResume(resume);
        await syncFeed(true);
        toast(resume
          ? "이전 회의 맥락을 붙여 새 회의로 이어 갈게요 · " + state.turns + "턴"
          : target === "meeting"
            ? "회의를 열었어요 · " + state.turns + "턴"
            : agentByKey(target).name + "에게 보냈어요");
      }
    } catch (error) {
      if (error.message !== "unauthorized") toast(error.message);
    } finally {
      state.sending = false;
      $("roomSend").disabled = false;
      $("roomSend").classList.remove("ready");
    }
  }

  function applyQuick(kind) {
    const input = $("roomInput");
    if (kind === "tidy") {
      setTarget("pickle");
      input.value = "오늘 한 일 정리해 줘";
    } else if (kind === "thanks") {
      setTarget("muse");
      input.value = "오늘도 수고했어요 🌸";
    } else if (kind === "meeting") {
      setTarget("meeting");
      input.value = "";
      input.placeholder = "회의 주제를 적고 보내기를 눌러 주세요";
    }
    autosize(input);
    input.focus();
    $("roomSend").classList.add("ready");
    setTimeout(() => { try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* noop */ } }, 10);
  }

  function setTarget(target) {
    state.target = ["meeting", "pickle", "muse", "claude"].indexOf(target) >= 0 ? target : "meeting";
    // 회의가 아닌 대상을 고르면 '이어서 말하기' 맥락은 집어 둡니다.
    if (state.target !== "meeting" && state.resume) {
      state.resume = null;
      saveResume();
      renderResumeChip();
    }
    sessionStorage.setItem(TARGET_KEY, state.target);
    document.querySelectorAll("#targetChips .tchip").forEach((chip) => {
      const on = chip.dataset.target === state.target;
      chip.classList.toggle("on", on);
      chip.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $("turnPills").hidden = state.target !== "meeting";
    const input = $("roomInput");
    input.placeholder = state.target === "meeting"
      ? "회의 주제나 첫 아이디어를 적어 주세요"
      : "@" + agentByKey(state.target).name + "에게 한마디";
  }

  function setTurns(turns) {
    state.turns = [4, 6, 8].indexOf(turns) >= 0 ? turns : 4;
    sessionStorage.setItem(TURNS_KEY, String(state.turns));
    document.querySelectorAll("#turnPills .turn-pill").forEach((pill) => {
      pill.classList.toggle("on", Number(pill.dataset.turns) === state.turns);
    });
  }

  /* ---------------- 동기화 ---------------- */
  async function syncFeed(force) {
    if (!getSession() && !state.demo) return;
    try {
      const data = await api("/api/agent-chat/feed?limit=100");
      const items = Array.isArray(data.items) ? data.items : [];
      state.feed = items;
      state.countdown = FEED_POLL_MS / 1000;
      renderAll();
      if (state.tab === "chat" && !state.demo) ackVisible();
    } catch (error) {
      if (error.message !== "unauthorized") {
        el.statusText.textContent = error.message;
        el.roomSync.textContent = "연결을 다시 시도할게요";
      }
    }
    renderSyncLabel();
  }

  async function ackVisible() {
    if (document.hidden) return;
    const ids = state.feed
      .filter((item) => (item.status === "done" || item.status === "stopped") && item.acked !== true)
      .map((item) => item.id);
    if (!ids.length) return;
    try {
      await api("/api/muse-chat/ack", { method: "POST", body: { ids: ids } });
      const wanted = new Set(ids);
      state.feed = state.feed.map((item) => wanted.has(item.id) ? Object.assign({}, item, { acked: true }) : item);
    } catch (error) { /* ack 실패는 치명적이지 않아요 */ }
  }

  async function syncHealth() {
    try {
      const data = await api("/api/state/health");
      state.health = data;
      state.healthAt = new Date().toISOString();
    } catch (error) {
      state.health = { ok: false };
      state.healthAt = new Date().toISOString();
    }
    renderHealth();
  }

  function renderSyncLabel() {
    if (state.demo) { el.roomSync.textContent = "미리보기 · 자동 동기화 없음"; return; }
    el.roomSync.textContent = "28초마다 동기화 · 다음 " + Math.max(0, Math.round(state.countdown)) + "초";
  }

  /* ---------------- 탭 ---------------- */
  function switchTab(tab) {
    const allowed = ["building", "chat", "topics", "log"];
    state.tab = allowed.indexOf(tab) >= 0 ? tab : "building";
    sessionStorage.setItem(TAB_KEY, state.tab);
    document.body.dataset.tab = state.tab;
    document.querySelectorAll(".tab").forEach((button) => {
      button.setAttribute("aria-selected", button.dataset.tab === state.tab ? "true" : "false");
    });
    allowed.forEach((key) => {
      const panel = $("tab-" + key);
      if (panel) panel.hidden = key !== state.tab;
    });
    if (state.tab === "chat") {
      renderChat();
      if (!state.demo) ackVisible();
      scrollChatToEnd();
    } else if (state.tab === "log") {
      renderQueue();
      renderTimeline();
      syncHealth();
    } else if (state.tab === "topics") {
      renderTopics();
    } else {
      renderPeek();
    }
    if (state.tab !== "chat") window.scrollTo(0, 0);
  }

  /* ---------------- 타이머 ---------------- */
  function startTimers() {
    stopTimers();
    state.feedTimer = setInterval(() => {
      if (document.hidden) return;
      if (state.demo) return;
      state.countdown -= 1;
      if (state.countdown <= 0) syncFeed(false);
      else if (state.tab === "chat") updateStatusBar();
      renderSyncLabel();
    }, 1000);
    state.clockTimer = setInterval(() => {
      el.todayLabel.textContent = todayLabelText();
    }, 30000);
  }
  function stopTimers() {
    if (state.feedTimer) clearInterval(state.feedTimer);
    if (state.clockTimer) clearInterval(state.clockTimer);
    state.feedTimer = null;
    state.clockTimer = null;
  }

  /* ---------------- 부트 ---------------- */
  function boot() {
    const session = getSession();
    if (!session) { showLogin(); return; }
    el.loginView.hidden = true;
    el.appView.hidden = false;
    el.tabbar.hidden = false;
    el.whoBox.hidden = false;
    el.headerLogin.hidden = true;
    el.userEmail.textContent = session.email || "";
    state.demo = false;
    el.demoBanner.hidden = true;
    el.todayLabel.textContent = todayLabelText();
    loadGoals();
    renderGoals();
    setLive("unknown");
    setTarget(sessionStorage.getItem(TARGET_KEY) || "meeting");
    setTurns(Number(sessionStorage.getItem(TURNS_KEY)) || 4);
    // 저장해 둔 '이어서 말하기'는 대상 복원 뒤에 읽습니다
    // (대상이 회의가 아니면 위 setTarget 이 맥락을 접어 버리기 때문).
    loadResume();
    switchTab(sessionStorage.getItem(TAB_KEY) || "building");
    renderAll();
    syncFeed(true);
    startTimers();
  }

  function bootDemo() {
    state.demo = true;
    state.feed = DEMO_ITEMS.slice();
    el.loginView.hidden = true;
    el.appView.hidden = false;
    el.tabbar.hidden = false;
    el.whoBox.hidden = true;
    el.headerLogin.hidden = true;
    el.demoBanner.hidden = false;
    setLive("demo");
    el.todayLabel.textContent = todayLabelText();
    loadGoals();
    renderGoals();
    setTarget(sessionStorage.getItem(TARGET_KEY) || "meeting");
    setTurns(Number(sessionStorage.getItem(TURNS_KEY)) || 4);
    loadResume();
    switchTab(sessionStorage.getItem(TAB_KEY) || "building");
    renderAll();
    renderSyncLabel();
  }

  /* ---------------- 이벤트 ---------------- */
  function autosize(field) {
    field.style.height = "auto";
    field.style.height = Math.min(field.scrollHeight, 132) + "px";
  }

  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => switchTab(button.dataset.tab));
  });
  document.querySelectorAll("[data-goto]").forEach((button) => {
    button.addEventListener("click", () => switchTab(button.dataset.goto));
  });

  el.agentChips.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-who]");
    if (chip) openSheet(chip.dataset.who);
  });
  el.actorLayer.addEventListener("click", (event) => {
    const actor = event.target.closest("[data-who]");
    if (actor) openSheet(actor.dataset.who);
  });

  el.sheet.addEventListener("click", (event) => {
    if (event.target.closest("[data-close]")) closeSheet();
  });
  el.mentionSend.addEventListener("click", sendMention);
  el.mentionInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); sendMention(); }
  });

  $("targetChips").addEventListener("click", (event) => {
    const chip = event.target.closest(".tchip");
    if (chip) setTarget(chip.dataset.target);
    const pill = event.target.closest(".turn-pill");
    if (pill) setTurns(Number(pill.dataset.turns));
  });
  document.querySelectorAll(".quick").forEach((chip) => {
    chip.addEventListener("click", () => applyQuick(chip.dataset.quick));
  });
  const roomInput = $("roomInput");
  $("roomSend").addEventListener("click", sendComposer);
  roomInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendComposer();
    }
  });
  roomInput.addEventListener("input", () => autosize(roomInput));
  el.refreshRoom.addEventListener("click", () => { syncFeed(true); toast("새로고침했어요"); });

  /* ⏸️ 회의 멈춤 · 💬 이어서 말하기 버튼은 렌더할 때마다 새로 그려지므로
     문서 위에서 한 번만 받아 둡니다. */
  document.addEventListener("click", (event) => {
    const node = event.target instanceof Element ? event.target : null;
    if (!node) return;
    const stopBtn = node.closest("[data-stop]");
    if (stopBtn) {
      event.preventDefault();
      stopMeeting(stopBtn.getAttribute("data-stop"));
      return;
    }
    const resumeBtn = node.closest("[data-resume]");
    if (resumeBtn) {
      event.preventDefault();
      beginResume(resumeBtn.getAttribute("data-resume"));
    }
  });
  el.resumeClose.addEventListener("click", () => {
    state.resume = null;
    saveResume();
    renderAll();
    toast("이어서 말하기를 접었어요 · 회의 배너에서 다시 열 수 있어요");
  });

  el.topicChips.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-topic]");
    if (!chip) return;
    state.topic = chip.dataset.topic;
    renderTopics();
  });

  el.goalEdit.addEventListener("click", openGoalEditor);
  el.goalCancel.addEventListener("click", closeGoalEditor);
  el.goalForm.addEventListener("submit", submitGoals);

  el.healthRefresh.addEventListener("click", () => { syncHealth(); toast("연결 상태를 다시 확인했어요"); });

  el.logout.addEventListener("click", () => logout("로그아웃했어요."));
  el.headerLogin.addEventListener("click", () => {
    if (googleReady) {
      try { window.google.accounts.id.prompt(); return; } catch (error) { /* noop */ }
    }
    el.loginView.hidden = false;
    const card = document.querySelector(".login-card");
    if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  el.demoBtn.addEventListener("click", bootDemo);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden || state.demo) return;
    if (state.tab === "log") syncHealth();
    else syncFeed(false);
  });

  /* ---------------- 시작 ---------------- */
  /* 상단 대상 칩과 상세 시트 아바타를 앱 로고(공식 마크)로 채웁니다. */
  function paintMarks() {
    document.querySelectorAll(".tchip").forEach((chip) => {
      const who = chip.getAttribute("data-target");
      const slot = chip.querySelector(".em");
      if (!slot || !MARKS[who]) return;
      slot.innerHTML = markOf(who);
    });
    if (el.sheetAva && !el.sheetAva.innerHTML.trim()) el.sheetAva.innerHTML = markOf("pickle");
  }

  function start() {
    paintMarks();
    el.todayLabel.textContent = todayLabelText();
    setTarget(sessionStorage.getItem(TARGET_KEY) || "meeting");
    setTurns(Number(sessionStorage.getItem(TURNS_KEY)) || 4);
    loadGoals();
    renderGoals();
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") { bootDemo(); return; }

    if (configReady()) {
      let tries = 0;
      const waitForGoogle = setInterval(() => {
        tries += 1;
        if (initGoogle()) clearInterval(waitForGoogle);
        if (tries > 40 && !googleReady) {
          clearInterval(waitForGoogle);
          el.loginMsg.textContent = "구글 로그인을 불러오지 못했어요. 새로고침해 주세요.";
        }
      }, 300);
    } else {
      el.configWarn.hidden = false;
      el.gsiSlot.hidden = true;
      el.loginSetupHint.hidden = false;
    }

    if (getSession()) boot();
    else showLogin();
  }

  start();
})();
