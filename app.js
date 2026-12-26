// app.js — статусная страница-привратник + онбординг (PWA → Push)
const OWNER  = "unxzst404";
const REPO   = "chatterz";
const FILE   = "chat-status.json";
const BRANCH = "main";

const API_URL = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE}?ref=${BRANCH}`;
const RAW_URL = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${FILE}`;

const POLL_MS        = 10_000;
const LIVE_TTL       = 5_000;
const REDIRECT_DELAY = 2_500;
const STALE_SEC      = 15 * 60;
const FRESH_EVERY    = 5 * 60;
const API_TTL        = 8_000;

let redirecting = false;
let lastFreshAt = 0;

function dp() { return window.__deferredPrompt || null; }

/* ── Web Push: SW + подписка ─────────────────────────────────────────────── */
function urlB64ToU8(s) {
  const pad = "=".repeat((4 - s.length % 4) % 4);
  const b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const u = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i);
  return u;
}

function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function ensureSW() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register("sw.js", { scope: "./" });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (e) {
    return null;
  }
}

async function subscribePush(tunnelBase) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    throw new Error("Браузер не поддерживает push");
  }
  if (Notification.permission === "denied") {
    throw new Error("Уведомления запрещены в настройках браузера");
  }
  if (Notification.permission !== "granted") {
    const p = await Notification.requestPermission();
    if (p !== "granted") throw new Error("Разрешение не выдано");
  }

  const reg = await ensureSW();
  if (!reg) throw new Error("Service Worker не зарегистрирован");

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const kr = await fetch(tunnelBase + "/api/vapid-key", { cache: "no-store" });
    if (!kr.ok) throw new Error("VAPID-ключ недоступен (" + kr.status + ")");
    const { key } = await kr.json();
    if (!key) throw new Error("VAPID-ключ пустой");
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlB64ToU8(key),
    });
  }
  return sub;
}

/* ── Онбординг ───────────────────────────────────────────────────────────── */
function isStandalone() {
  return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

function canUsePush() {
  return ("serviceWorker" in navigator)
      && ("PushManager" in window)
      && Notification.permission !== "denied";
}

function manualInstallHint() {
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isFirefox = /Firefox\//.test(ua);
  const isMacSafari = /Safari\//.test(ua)
    && !/Chrome|Chromium|Edg\//.test(ua)
    && !isFirefox
    && /Macintosh/.test(ua);
  if (isIOS) return "Нажмите «Поделиться» → «На экран Домой».";
  if (isMacSafari) return "Меню «Файл» → «Добавить в Dock».";
  if (isFirefox) return "Меню ⋮ → «Установить».";
  return "Меню браузера (⋮) → «Установить приложение» или «Добавить на главный экран».";
}

function showRedirectProgress() {
  render("on", "Чат доступен", "Переходим…");
  document.getElementById("progress").hidden = false;
}

async function finishOnboarding(base) {
  localStorage.nl_onboarded = "1";
  document.getElementById("onboard").hidden = true;
  showRedirectProgress();
  setTimeout(() => { redirectToChat(base); }, REDIRECT_DELAY);
}

function showPushStep(base) {
  if (!canUsePush()) { finishOnboarding(base); return; }

  document.getElementById("onboardTitle").textContent = "Уведомления";
  document.getElementById("onboardText").textContent =
    "Сообщим, когда оператор ответит. Можно отключить в любой момент.";

  const cta = document.getElementById("onboardCta");
  cta.disabled = false;
  cta.textContent = "Включить уведомления";
  cta.onclick = async () => {
    cta.disabled = true;
    const orig = cta.textContent;
    cta.textContent = "…";
    try {
      await subscribePush(base);
    } catch (e) {
      console.warn("[onboard] push failed:", e);
    }
    cta.textContent = orig;
    cta.disabled = false;
    finishOnboarding(base);
  };

  document.getElementById("onboardClose").onclick = () => finishOnboarding(base);
  document.getElementById("onboard").hidden = false;
}

function showPwaStep(base) {
  const titleEl = document.getElementById("onboardTitle");
  const textEl  = document.getElementById("onboardText");
  const cta     = document.getElementById("onboardCta");
  const closeBtn = document.getElementById("onboardClose");

  const goNext = () => {
    if (canUsePush()) showPushStep(base);
    else finishOnboarding(base);
  };

  titleEl.textContent = "Установите приложение";
  textEl.textContent = "Так чат будет открываться с рабочего стола — как обычное приложение.";
  cta.disabled = false;
  cta.textContent = "Установить";

  cta.onclick = async () => {
    const p = dp();
    if (p) {
      cta.disabled = true;
      try {
        p.prompt();
        await p.userChoice;
        window.__deferredPrompt = null;
      } catch (e) {}
      cta.disabled = false;
      goNext();
      return;
    }
    // Нативного prompt нет — показываем инструкцию для браузера.
    textEl.textContent = manualInstallHint();
    cta.textContent = "Понятно";
    cta.onclick = goNext;
  };

  closeBtn.onclick = goNext;
  document.getElementById("onboard").hidden = false;
}

function startOnboarding(base) {
  // Шаг 1 (PWA) — всегда, если ещё не установлено как приложение.
  if (!isStandalone()) {
    showPwaStep(base);
  } else if (canUsePush()) {
    showPushStep(base);
  } else {
    finishOnboarding(base);
  }
}

/* ── Статус туннеля ──────────────────────────────────────────────────────── */
async function fetchFresh() {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), API_TTL);
  try {
    const r = await fetch(API_URL, { cache: "no-store", signal: ctrl.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const d = await r.json();
    return JSON.parse(atob(d.content.replace(/\s/g, "")));
  } catch (e) {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function fetchCached() {
  try {
    const r = await fetch(RAW_URL + "?t=" + Date.now(), { cache: "no-store" });
    if (r.ok) return await r.json();
  } catch (e) {}
  return null;
}

async function checkTunnel(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), LIVE_TTL);
  try {
    await fetch(url, { mode: "cors", cache: "no-store", signal: ctrl.signal });
    return true;
  } catch (e) {
    return false;
  } finally {
    clearTimeout(t);
  }
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function agoText(ts) {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - ts));
  if (s < 60) return "только что";
  if (s < 3600) {
    const m = Math.floor(s / 60);
    return m + " " + plural(m, "минуту", "минуты", "минут") + " назад";
  }
  if (s < 86400) {
    const h = Math.floor(s / 3600);
    return h + " " + plural(h, "час", "часа", "часов") + " назад";
  }
  const d = Math.floor(s / 86400);
  return d + " " + plural(d, "день", "дня", "дней") + " назад";
}

function safeBase(u) {
  return typeof u === "string" && /^https:\/\//i.test(u)
    ? u.replace(/\/$/, "")
    : null;
}

function render(state, badge, detail) {
  document.getElementById("statusWrap").dataset.state = state;
  document.getElementById("statusBadge").textContent = badge;
  document.getElementById("statusDetail").textContent = detail || "";
}

async function redirectToChat(base) {
  let hash = "";
  try {
    const reg = await ensureSW();
    if (reg) {
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        hash = "#psub=" + b64urlEncode(JSON.stringify(sub.toJSON()));
      }
    }
  } catch (e) {}
  location.replace(base + "/chat" + hash);
}

function scheduleRedirect(base) {
  if (redirecting) return;
  redirecting = true;

  if (localStorage.nl_onboarded !== "1") {
    startOnboarding(base);
    return;
  }
  showRedirectProgress();
  setTimeout(() => { redirectToChat(base); }, REDIRECT_DELAY);
}

async function tick() {
  if (redirecting) return;

  let st = null;
  const now = Date.now();
  if (now - lastFreshAt > FRESH_EVERY * 1000) {
    st = await fetchFresh();
    if (st) lastFreshAt = now;
  }
  if (!st) st = await fetchCached();

  if (!st) {
    render("off", "Сервер недоступен",
           "Не удалось получить статус. Попробуем ещё раз…");
    return;
  }

  if (st.state === "wait") {
    render("wait", "Сервер запускается",
           "Обычно занимает до 30 секунд. Страница обновится сама.");
    return;
  }

  if (st.state !== "on") {
    render("off", "Сервер недоступен",
           "Был в сети " + agoText(st.updated) + ". Страница обновится сама.");
    return;
  }

  const base = safeBase(st.url);
  if (!base) {
    render("off", "Сервер недоступен", "Некорректный адрес туннеля.");
    return;
  }

  const live = await checkTunnel(base + "/api/health");
  if (live) {
    scheduleRedirect(base);
    return;
  }

  const age = (Date.now() / 1000) - st.updated;
  if (age > STALE_SEC) {
    render("off", "Сервер недоступен",
           "Был в сети " + agoText(st.updated) + ". Страница обновится сама.");
  } else {
    render("wait", "Сервер не отвечает",
           "Возможно, туннель только что сменился. Обновим через несколько секунд.");
  }
}

ensureSW();
tick();
setInterval(tick, POLL_MS);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !redirecting) tick();
});
