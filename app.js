/* AI 비서실 대시보드 — 피클 + 메타 뮤즈 + 클로드
 * 세션 토큰은 sessionStorage 에만 둡니다. 비밀값은 이 파일에 없습니다.
 */
(function () {
  "use strict";

  const CFG = window.AI_OFFICE_CONFIG || {};
  const SESSION_KEY = "ai-office.session";
  const DESK_KEY = "ai-office.desk";
  const MODE_KEY = "ai-office.mode";
  const TURNS_KEY = "ai-office.turns";
  const TAB_KEY = "ai-office.tab";
  const DESK_TARGET_KEY = "ai-office.deskTarget";
  const ASK_KEY = "ai-office.ask";

  const DESK_POLL_MS = 25000;
  const ROOM_POLL_MS = 28000;

  // 1회 질문 대상 → 릴레이 source
  const ASK_SOURCES = { muse: "web", pickle: "pickle", claude: "claude" };
  const ASK_HINTS = {
    muse: "1회 질문 · 메타 뮤즈가 약 25초 안에 답해요",
    pickle: "1회 질문 · 피클 AI가 5분 안에 확인하고 답해요",
    claude: "1회 질문 · 클로드 앱에서 AI 비서실 커넥터로 확인해요",
  };
  const DESK_TARGETS = ["pickle", "web", "claude"];
  const DESK_HINTS = {
    pickle: "피클은 5분 안에 확인해요 · 급하면 메타 뮤즈",
    web: "메타 뮤즈는 약 25초 안에 답해요",
    claude: "클로드 앱에서 AI 비서실 커넥터로 확인·답변해요",
  };
  const DESK_PLACEHOLDERS = {
    pickle: "피클에게 한 번만 시킬 일을 적어 주세요",
    web: "메타 뮤즈에게 한 번만 물어볼 내용을 적어 주세요",
    claude: "클로드에게 물어볼 내용을 적어 주세요",
  };

  const state = {
    tab: "room",
    meetingMode: "meeting",
    meetingTurns: 4,
    deskTarget: "pickle",
    askTarget: "muse",
    desk: [],
    feed: [],
    tidyHidden: 0,
    sending: false,
    roomTimer: null,
    deskTimer: null,
    roomCountdown: ROOM_POLL_MS / 1000,
    deskCountdown: DESK_POLL_MS / 1000,
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    loginView: $("loginView"),
    appView: $("appView"),
    gsiSlot: $("gsiButton"),
    loginMsg: $("loginMsg"),
    loginSetupHint: $("loginSetupHint"),
    configWarn: $("configWarn"),
    whoBox: $("whoBox"),
    userEmail: $("userEmail"),
    logout: $("logoutBtn"),
    deskInput: $("deskInput"),
    deskSend: $("deskSend"),
    deskList: $("deskList"),
    deskEmpty: $("deskEmpty"),
    deskSync: $("deskSync"),
    deskHint: $("deskHint"),
    deskTarget: $("deskTarget"),
    feed: $("feed"),
    feedEmpty: $("feedEmpty"),
    roomSync: $("roomSync"),
    statusBar: $("statusBar"),
    statusText: $("statusText"),
    roomInput: $("roomInput"),
    roomSend: $("roomSend"),
    modeToggle: $("modeToggle"),
    turnPills: $("turnPills"),
    askRow: $("askRow"),
    askTarget: $("askTarget"),
    modeHint: $("modeHint"),
    tidyBtn: $("tidyBtn"),
    undoBtn: $("undoBtn"),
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
  function nameOf(who) {
    if (who === "claude") return "클로드";
    return who === "pickle" ? "피클 AI" : "메타 뮤즈";
  }
  function roleOf(item) {
    if (item && item.source === "claude") return "claude";
    return item && item.source === "pickle" ? "pickle" : "muse";
  }
  function avatarOf(who) {
    if (who === "claude") return "🧠";
    return who === "pickle" ? "🥒" : "🎵";
  }
  function sequenceText(turns) {
    const names = [];
    for (let index = 0; index < turns; index += 1) {
      names.push(index % 2 === 0 ? "메타 뮤즈" : "피클 AI");
    }
    return names.join(" → ");
  }
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ---------------- API ---------------- */
  async function api(path, options) {
    const opts = options || {};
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
      throw new Error("릴레이에 연결하지 못했어요. 주소와 네트워크를 확인해 주세요.");
    }
    if (response.status === 401) {
      logout("세션이 만료됐어요. 다시 로그인해 주세요.");
      throw new Error("unauthorized");
    }
    if (response.status === 429) {
      const wait = response.headers.get("Retry-After") || "잠시";
      throw new Error(`요청이 잠깐 몰렸어요. ${wait}초 뒤에 다시 해 주세요.`);
    }
    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }
    if (!response.ok) {
      throw new Error(data.error || "요청을 처리하지 못했어요 (" + response.status + ")");
    }
    return data;
  }

  /* ---------------- login ---------------- */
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
      toast("입장했어요. 오늘도 반가워요!");
    } catch (error) {
      if (error.message !== "unauthorized") {
        el.loginMsg.textContent = error.message;
      }
    }
  }

  function logout(message) {
    sessionStorage.removeItem(SESSION_KEY);
    stopTimers();
    el.appView.hidden = true;
    el.whoBox.hidden = true;
    el.loginView.hidden = false;
    el.loginMsg.textContent = message || "";
    if (googleReady) {
      try { window.google.accounts.id.disableAutoSelect(); } catch (error) { /* noop */ }
    }
  }

  function showLogin() {
    el.appView.hidden = true;
    el.loginView.hidden = false;
    if (!configReady()) {
      el.configWarn.hidden = false;
      el.gsiSlot.hidden = true;
      el.loginMsg.textContent = "";
    }
  }

  function boot() {
    const session = getSession();
    if (!session) { showLogin(); return; }
    el.loginView.hidden = true;
    el.appView.hidden = false;
    el.whoBox.hidden = false;
    el.userEmail.textContent = session.email || "";
    state.tab = sessionStorage.getItem(TAB_KEY) || "room";
    switchTab(state.tab);

    state.meetingMode = sessionStorage.getItem(MODE_KEY) || "meeting";
    const storedTurns = Number(sessionStorage.getItem(TURNS_KEY));
    state.meetingTurns = [4, 6, 8].indexOf(storedTurns) >= 0 ? storedTurns : 4;
    setDeskTarget(sessionStorage.getItem(DESK_TARGET_KEY) || "pickle");
    setAskTarget(sessionStorage.getItem(ASK_KEY) || "muse");
    applyMode();
    applyTurns();

    loadDesk();          // 이전 세션에서 보낸 지시 복원
    syncRoom(true);
    syncDesk();
    startTimers();
  }

  /* ---------------- tabs ---------------- */
  function switchTab(tab) {
    state.tab = tab === "desk" ? "desk" : "room";
    sessionStorage.setItem(TAB_KEY, state.tab);
    document.querySelectorAll(".tab").forEach((button) => {
      const active = button.dataset.tab === state.tab;
      button.setAttribute("aria-selected", active ? "true" : "false");
    });
    $("tab-desk").hidden = state.tab !== "desk";
    $("tab-room").hidden = state.tab !== "room";
    if (state.tab === "room") {
      syncRoom(false);
    } else {
      syncDesk();
    }
  }

  /* ---------------- timers ---------------- */
  function startTimers() {
    stopTimers();
    state.roomTimer = setInterval(() => {
      if (document.hidden) return;
      if (state.tab === "room") {
        state.roomCountdown -= 1;
        if (state.roomCountdown <= 0) {
          state.roomCountdown = ROOM_POLL_MS / 1000;
          syncRoom(false);
        }
      }
      renderSync();
    }, 1000);
    state.deskTimer = setInterval(() => {
      if (document.hidden) return;
      if (state.tab === "desk") {
        state.deskCountdown -= 1;
        if (state.deskCountdown <= 0) {
          state.deskCountdown = DESK_POLL_MS / 1000;
          syncDesk();
        }
      }
      renderSync();
    }, 1000);
  }
  function stopTimers() {
    if (state.roomTimer) clearInterval(state.roomTimer);
    if (state.deskTimer) clearInterval(state.deskTimer);
    state.roomTimer = null;
    state.deskTimer = null;
  }
  function renderSync() {
    if (state.tab === "room") {
      el.roomSync.textContent = "28초마다 동기화 · 다음 " + Math.max(0, state.roomCountdown) + "초";
    } else {
      el.deskSync.textContent = "25초마다 확인 · 다음 " + Math.max(0, state.deskCountdown) + "초";
    }
  }

  /* ---------------- desk tab ---------------- */
  function loadDesk() {
    try {
      const raw = sessionStorage.getItem(DESK_KEY);
      const saved = raw ? JSON.parse(raw) : [];
      state.desk = Array.isArray(saved) ? saved : [];
    } catch (error) {
      state.desk = [];
    }
    renderDesk();
  }
  function saveDesk() {
    sessionStorage.setItem(DESK_KEY, JSON.stringify(state.desk.slice(-30)));
  }

  function setDeskTarget(target) {
    state.deskTarget = DESK_TARGETS.indexOf(target) >= 0 ? target : "pickle";
    el.deskTarget.querySelectorAll(".seg").forEach((button) => {
      const active = button.dataset.target === state.deskTarget;
      button.classList.toggle("on", active);
      button.setAttribute("aria-checked", active ? "true" : "false");
    });
    el.deskHint.textContent = DESK_HINTS[state.deskTarget];
    el.deskInput.placeholder = DESK_PLACEHOLDERS[state.deskTarget];
    sessionStorage.setItem(DESK_TARGET_KEY, state.deskTarget);
  }

  function setAskTarget(target) {
    state.askTarget = Object.prototype.hasOwnProperty.call(ASK_SOURCES, target) ? target : "muse";
    if (el.askTarget) {
      el.askTarget.querySelectorAll(".seg").forEach((button) => {
        const active = button.dataset.ask === state.askTarget;
        button.classList.toggle("on", active);
        button.setAttribute("aria-checked", active ? "true" : "false");
      });
    }
    sessionStorage.setItem(ASK_KEY, state.askTarget);
    applyMode();
  }

  async function sendDesk() {
    const text = el.deskInput.value.trim();
    if (!text || state.sending) return;
    state.sending = true;
    el.deskSend.disabled = true;
    try {
      const data = await api("/api/muse-chat/send", {
        method: "POST",
        body: { message: text, source: state.deskTarget, meeting_turns: 1 },
      });
      state.desk.push({
        id: data.item.id,
        message: text,
        target: state.deskTarget,
        status: "pending",
        reply: null,
        createdAt: data.item.created_at,
        acked: false,
      });
      saveDesk();
      el.deskInput.value = "";
      autosize(el.deskInput);
      renderDesk();
      state.deskCountdown = DESK_POLL_MS / 1000;
      const sentTo = state.deskTarget === "pickle"
        ? "피클에게 전달했어요 · 5분 안에 확인해요"
        : state.deskTarget === "claude"
          ? "클로드에게 전달했어요 · 클로드 앱에서 확인해요"
          : "메타 뮤즈에게 전달했어요";
      toast(sentTo);
      syncDesk();
    } catch (error) {
      if (error.message !== "unauthorized") toast(error.message);
    } finally {
      state.sending = false;
      el.deskSend.disabled = false;
    }
  }

  async function syncDesk() {
    const session = getSession();
    if (!session) return;
    try {
      const data = await api("/api/agent-chat/feed?limit=80");
      const byId = new Map((data.items || []).map((item) => [item.id, item]));
      const newAcks = [];
      let changed = false;
      state.desk.forEach((entry) => {
        const fresh = byId.get(entry.id);
        if (!fresh) return;
        if (fresh.status !== entry.status || fresh.reply !== entry.reply) changed = true;
        entry.status = fresh.status;
        entry.reply = fresh.reply;
        entry.repliedAt = fresh.replied_at;
        if (fresh.status === "done" && fresh.acked !== true) newAcks.push(fresh.id);
        else if (fresh.status === "done") entry.acked = true;
      });
      if (newAcks.length) {
        api("/api/muse-chat/ack", { method: "POST", body: { ids: newAcks } }).catch(() => {});
      }
      if (changed) {
        saveDesk();
        renderDesk();
      }
      if (Array.isArray(data.items)) state.feed = data.items;
    } catch (error) {
      if (error.message !== "unauthorized") el.deskSync.textContent = "연결을 다시 시도할게요";
    }
  }

  function renderDesk() {
    const list = state.desk.slice().reverse();
    el.deskEmpty.hidden = list.length > 0;
    el.deskList.innerHTML = list.map((entry) => {
      const target = entry.target === "claude" ? "claude" : (entry.target === "web" ? "muse" : "pickle");
      const waiting = entry.status !== "done";
      const stateText = waiting
        ? (target === "pickle"
          ? "피클이 확인 중이에요 · 최대 5분"
          : target === "claude"
            ? "클로드가 확인하는 중이에요 · 클로드 앱에서 커넥터로 확인"
            : "메타 뮤즈가 답하는 중이에요 · 약 25초")
        : ("답변 도착 · " + timeAgo(entry.repliedAt));
      return (
        '<article class="desk-item' + (waiting ? " pending" : "") + '">' +
          '<div class="q"><span class="chip ' + target + '">' + nameOf(target) + "</span>" +
            "<p>" + escapeHtml(entry.message) + "</p></div>" +
          (waiting ? "" : '<div class="a">' + escapeHtml(entry.reply || "") + "</div>") +
          '<div class="state">' + escapeHtml(stateText) + "</div>" +
        "</article>"
      );
    }).join("");
  }

  /* ---------------- room tab ---------------- */
  function applyMode() {
    const meeting = state.meetingMode === "meeting";
    document.querySelectorAll("#modeToggle .seg").forEach((button) => {
      const active = (button.dataset.mode === "meeting") === meeting;
      button.classList.toggle("on", active);
      button.setAttribute("aria-checked", active ? "true" : "false");
    });
    el.turnPills.hidden = !meeting;
    if (el.askRow) el.askRow.hidden = meeting;
    el.modeHint.textContent = meeting
      ? (state.meetingTurns + "턴 회의 · " + sequenceText(state.meetingTurns))
      : ASK_HINTS[state.askTarget];
    el.roomInput.placeholder = meeting
      ? "회의 주제나 첫 아이디어를 적어 주세요"
      : "한 번만 물어볼 내용을 적어 주세요";
  }
  function applyTurns() {
    el.turnPills.querySelectorAll(".pill").forEach((button) => {
      const active = Number(button.dataset.turns) === state.meetingTurns;
      button.classList.toggle("on", active);
      button.setAttribute("aria-checked", active ? "true" : "false");
    });
    applyMode();
  }

  async function sendRoom() {
    const text = el.roomInput.value.trim();
    if (!text || state.sending) return;
    const meeting = state.meetingMode === "meeting";
    // 회의는 늘 뮤즈(web)가 첫 턴, 1회 질문은 대상 선택을 따릅니다.
    const source = meeting ? "web" : ASK_SOURCES[state.askTarget];
    state.sending = true;
    el.roomSend.disabled = true;
    try {
      await api("/api/muse-chat/send", {
        method: "POST",
        body: {
          message: text,
          source: source,
          meeting_turns: meeting ? state.meetingTurns : 1,
        },
      });
      el.roomInput.value = "";
      autosize(el.roomInput);
      state.tidyHidden = 0;
      await syncRoom(true);
      toast(meeting
        ? "회의를 열었어요 · " + state.meetingTurns + "턴"
        : nameOf(source) + "에게 질문을 보냈어요");
    } catch (error) {
      if (error.message !== "unauthorized") toast(error.message);
    } finally {
      state.sending = false;
      el.roomSend.disabled = false;
    }
  }

  let lastFeedKey = "";
  async function syncRoom(force) {
    const session = getSession();
    if (!session) return;
    try {
      const data = await api("/api/agent-chat/feed?limit=80");
      const items = data.items || [];
      const key = items.map((item) => item.id + ":" + item.status + ":" + (item.acked ? 1 : 0)).join("|");
      if (force || key !== lastFeedKey) {
        lastFeedKey = key;
        renderRoom(items);
      } else {
        updateStatus(items);
      }
      state.roomCountdown = ROOM_POLL_MS / 1000;
    } catch (error) {
      if (error.message !== "unauthorized") {
        el.statusText.textContent = error.message;
      }
    }
  }

  function questionText(item) {
    if (item.max_turns > 1 && item.turn_index >= 2) return "";
    if (item.max_turns > 1 && item.turn_index === 1) {
      return item.topic || stripHeader(item.message);
    }
    return stripHeader(item.message);
  }
  function stripHeader(message) {
    let text = String(message || "");
    text = text.replace(/^\[자동 회의 \d+\/\d+\][^\n]*\n+/, "");
    text = text.replace(/^사용자 요청:\n?/, "");
    text = text.replace(/\n+첫 턴으로[\s\S]*$/, "");
    text = text.trim();
    return text || "(내용 없음)";
  }

  function buildEntries(items) {
    const entries = [];
    items.forEach((item) => {
      const meeting = Number(item.max_turns) > 1;
      const responder = roleOf(item);
      const turnBadge = meeting ? item.turn_index + "/" + item.max_turns : "";
      if (meeting && Number(item.turn_index) >= 2) {
        entries.push({
          kind: "badge",
          item: item,
          text: "🤝 회의 " + item.turn_index + "/" + item.max_turns + " · " +
            nameOf(responder) + (item.status === "done" ? "에게 전달됨" : "에게 전달 중"),
        });
      } else {
        entries.push({ kind: "me", item: item, text: questionText(item), badge: turnBadge });
      }
      if (item.status === "done" && item.reply) {
        entries.push({ kind: "reply", item: item, who: responder, text: item.reply, badge: turnBadge });
      } else if (item.status === "pending") {
        entries.push({ kind: "pending", item: item, who: responder, badge: turnBadge });
      }
    });
    return entries;
  }

  function renderRoom(items) {
    if (Array.isArray(items)) state.feed = items;
    const feed = state.feed;
    const feedEl = el.feed;
    const nearBottom = feedEl.scrollHeight - feedEl.scrollTop - feedEl.clientHeight < 90;
    const entries = buildEntries(feed);
    el.feedEmpty.hidden = entries.length > 0;

    let visible = entries;
    let tidyNote = "";
    if (state.tidyHidden > 0 && entries.length > 6) {
      const hidden = entries.length - 6;
      visible = entries.slice(-6);
      tidyNote = '<div class="tidy-note">이전 대화 ' + hidden + "개 정리됨 · 되돌리기로 복원</div>";
    }

    const html = [];
    if (tidyNote) html.push(tidyNote);
    if (state.tidyHidden > 0 && entries.length <= 6) {
      // 정리했지만 새 대화만 남은 경우
      html.push('<div class="tidy-note">화면에 대화를 간단히 정리했어요</div>');
    }
    visible.forEach((entry) => html.push(renderEntry(entry)));
    feedEl.innerHTML = html.join("");

    el.undoBtn.hidden = state.tidyHidden === 0;
    if (state.tab === "room" && (nearBottom || state.tidyHidden > 0)) {
      feedEl.scrollTop = feedEl.scrollHeight;
      window.scrollTo({ top: document.body.scrollHeight });
    }
    updateStatus(feed);
    ackRendered(feed);
  }

  function renderEntry(entry) {
    if (entry.kind === "badge") {
      return '<div class="badge-line">' + escapeHtml(entry.text) + "</div>";
    }
    if (entry.kind === "me") {
      return (
        '<div class="msg me"><div class="bubble-wrap">' +
          '<div class="nameplate">' +
            (entry.badge ? '<span class="turn-badge">회의 ' + entry.badge + "</span>" : "") +
            "<span>나</span></div>" +
          '<div class="bubble me">' + escapeHtml(entry.text) + "</div>" +
        "</div></div>"
      );
    }
    if (entry.kind === "pending") {
      return (
        '<div class="msg"><div class="avatar ' + entry.who + '">' + avatarOf(entry.who) + "</div>" +
          '<div class="bubble-wrap">' +
            '<div class="nameplate">' +
              '<span class="who-' + entry.who + '">' + nameOf(entry.who) + "</span>" +
              (entry.badge ? '<span class="turn-badge">회의 ' + entry.badge + "</span>" : "") +
            "</div>" +
            '<div class="bubble ' + entry.who + ' pending"><i></i><i></i><i></i></div>' +
          "</div></div>"
      );
    }
    return (
      '<div class="msg"><div class="avatar ' + entry.who + '">' + avatarOf(entry.who) + "</div>" +
        '<div class="bubble-wrap">' +
          '<div class="nameplate">' +
            '<span class="who-' + entry.who + '">' + nameOf(entry.who) + "</span>" +
            (entry.badge ? '<span class="turn-badge">회의 ' + entry.badge + "</span>" : "") +
          "</div>" +
          '<div class="bubble ' + entry.who + '">' + escapeHtml(entry.text) + "</div>" +
        "</div></div>"
    );
  }

  function updateStatus(items) {
    const pending = (items || []).filter((item) => item.status === "pending");
    el.statusBar.classList.toggle("waiting", pending.length > 0);
    if (pending.length) {
      const hasPickle = pending.some((item) => item.source === "pickle");
      const hasClaude = pending.some((item) => item.source === "claude");
      const hasMuse = pending.some((item) => item.source !== "pickle" && item.source !== "claude");
      let text = "다음 답변을 기다려요";
      if (hasPickle && !hasMuse && !hasClaude) text = "다음 답변을 기다려요 · 피클 AI는 5분 안에 확인해요";
      else if (hasClaude && !hasMuse && !hasPickle) text = "다음 답변을 기다려요 · 클로드는 앱에서 커넥터로 답해요";
      else if (hasMuse && !hasPickle && !hasClaude) text = "다음 답변을 기다려요 · 메타 뮤즈가 쓰는 중이에요";
      else text = "다음 답변을 기다려요 · 뮤즈·피클·클로드 중 먼저 답하는 쪽";
      el.statusText.textContent = text;
    } else {
      el.statusText.textContent = "최신 상태예요 · 새 답변이 오면 28초 안에 보여 드려요";
    }
  }

  async function ackRendered(items) {
    if (state.tab !== "room" || document.hidden) return;
    const ids = (items || [])
      .filter((item) => item.status === "done" && item.acked !== true)
      .map((item) => item.id);
    if (!ids.length) return;
    try {
      await api("/api/muse-chat/ack", { method: "POST", body: { ids: ids } });
      state.feed = state.feed.map((item) =>
        ids.indexOf(item.id) >= 0 ? Object.assign({}, item, { acked: true }) : item
      );
      const byId = new Set(ids);
      state.desk.forEach((entry) => { if (byId.has(entry.id)) entry.acked = true; });
      saveDesk();
    } catch (error) { /* ack 실패는 치명적이지 않아요 */ }
  }

  function tidy() {
    const entries = buildEntries(state.feed);
    if (entries.length <= 6) { toast("정리할 이전 대화가 없어요"); return; }
    state.tidyHidden = 1;
    renderRoom();
    toast("최근 대화만 남겼어요 · 되돌리기로 복원");
  }
  function undo() {
    state.tidyHidden = 0;
    renderRoom();
    toast("대화를 되돌렸어요");
  }

  /* ---------------- input wiring ---------------- */
  function autosize(field) {
    field.style.height = "auto";
    field.style.height = Math.min(field.scrollHeight, 132) + "px";
  }

  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => switchTab(button.dataset.tab));
  });
  el.deskTarget.addEventListener("click", (event) => {
    const button = event.target.closest(".seg");
    if (button) setDeskTarget(button.dataset.target);
  });
  el.deskSend.addEventListener("click", sendDesk);
  el.deskInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) sendDesk();
  });
  el.deskInput.addEventListener("input", () => autosize(el.deskInput));

  el.modeToggle.addEventListener("click", (event) => {
    const button = event.target.closest(".seg");
    if (!button) return;
    state.meetingMode = button.dataset.mode === "single" ? "single" : "meeting";
    sessionStorage.setItem(MODE_KEY, state.meetingMode);
    applyMode();
    renderRoom();
  });
  el.turnPills.addEventListener("click", (event) => {
    const button = event.target.closest(".pill");
    if (!button) return;
    const turns = Number(button.dataset.turns);
    if ([4, 6, 8].indexOf(turns) < 0) return;
    state.meetingTurns = turns;
    sessionStorage.setItem(TURNS_KEY, String(turns));
    applyTurns();
    renderRoom();
  });
  if (el.askTarget) {
    el.askTarget.addEventListener("click", (event) => {
      const button = event.target.closest(".seg");
      if (button) setAskTarget(button.dataset.ask);
    });
  }
  el.roomSend.addEventListener("click", sendRoom);
  el.roomInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendRoom();
    }
  });
  el.roomInput.addEventListener("input", () => autosize(el.roomInput));
  el.tidyBtn.addEventListener("click", tidy);
  el.undoBtn.addEventListener("click", undo);
  el.logout.addEventListener("click", () => logout("로그아웃했어요."));

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (state.tab === "room") syncRoom(false);
    else syncDesk();
  });

  /* ---------------- start ---------------- */
  function start() {
    setDeskTarget(sessionStorage.getItem(DESK_TARGET_KEY) || "pickle");
    setAskTarget(sessionStorage.getItem(ASK_KEY) || "muse");
    if (configReady()) {
      let tries = 0;
      const waitForGoogle = setInterval(() => {
        tries += 1;
        if (initGoogle() || tries > 40) clearInterval(waitForGoogle);
        if (tries > 40 && !googleReady) {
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
