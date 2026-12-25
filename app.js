// app.js — статус туннеля с GH Pages (PWA)
const OWNER  = "unxzst404";
const REPO   = "chatterz";
const FILE   = "chat-status.json";
const BRANCH = "main";

const API_URL = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE}?ref=${BRANCH}`;
const RAW_URL = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${FILE}`;

const POLL_MS    = 60_000;       // опрос статуса
const STALE_SEC  = 5 * 60;       // файл старше 5 мин → «возможно устарел»
const LIVE_TTL   = 5_000;        // таймаут live-проверки /api/health
const API_TTL    = 8_000;        // таймаут запроса к GitHub API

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

function agoText(ts) {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - ts));
  if (s < 60) return "только что";
  if (s < 3600) return Math.floor(s / 60) + " мин назад";
  if (s < 86400) return Math.floor(s / 3600) + " ч назад";
  return Math.floor(s / 86400) + " д назад";
}

function safeBase(u) {
  return typeof u === "string" && /^https:\/\//i.test(u)
    ? u.replace(/\/$/, "")
    : null;
}

function render(st) {
  const wrap   = document.getElementById("statusWrap");
  const badge  = document.getElementById("statusBadge");
  const detail = document.getElementById("statusDetail");
  const btn    = document.getElementById("openBtn");

  if (!st) {
    wrap.dataset.state = "off";
    badge.textContent = "нет данных";
    detail.textContent = "не удалось получить статус";
    btn.disabled = true;
    return;
  }

  const base = safeBase(st.url);
  const age  = (Date.now() / 1000) - st.updated;
  const ago  = agoText(st.updated);

  // Live-проверка — самый точный сигнал. Если туннель не отвечает,
  // даже если в файле «on» — показываем «недоступен».
  if (st._live === false) {
    wrap.dataset.state = "off";
    badge.textContent = "недоступен";
    detail.textContent = "туннель не отвечает";
    btn.disabled = true;
    return;
  }

  if (st.state === "on" && base) {
    if (st._live === true) {
      wrap.dataset.state = "on";
      badge.textContent = "доступен";
      detail.textContent = "туннель отвечает";
      btn.disabled = false;
      btn.onclick = () => location.href = base + "/chat";
      return;
    }
    if (age < STALE_SEC) {
      wrap.dataset.state = "on";
      badge.textContent = "доступен";
      detail.textContent = "обновлено " + ago;
      btn.disabled = false;
      btn.onclick = () => location.href = base + "/chat";
      return;
    }
    wrap.dataset.state = "warn";
    badge.textContent = "возможно устарел";
    detail.textContent = "последнее обновление " + ago;
    btn.disabled = false;
    btn.onclick = () => location.href = base + "/chat";
    return;
  }

  if (st.state === "wait") {
    wrap.dataset.state = "warn";
    badge.textContent = "поднимается";
    detail.textContent = "туннель запускается, попробуйте позже";
    btn.disabled = true;
    return;
  }

  wrap.dataset.state = "off";
  badge.textContent = "недоступен";
  detail.textContent = "последнее состояние " + ago;
  btn.disabled = true;
}

async function tick() {
  const st = await fetchCached();
  if (st && st.state === "on" && st.url) {
    const base = safeBase(st.url);
    if (base) st._live = await checkTunnel(base + "/api/health");
  }
  render(st);
}

async function refreshNow() {
  const btn = document.getElementById("refreshBtn");
  const orig = btn.textContent;
  btn.disabled = true;
  btn.textContent = "…";
  try {
    const st = (await fetchFresh()) || (await fetchCached());
    if (st && st.state === "on" && st.url) {
      const base = safeBase(st.url);
      if (base) st._live = await checkTunnel(base + "/api/health");
    }
    render(st);
  } finally {
    setTimeout(() => {
      btn.disabled = false;
      btn.textContent = orig;
    }, 500);
  }
}

document.getElementById("refreshBtn").onclick = refreshNow;

tick();
setInterval(() => {
  if (document.visibilityState === "visible") tick();
}, POLL_MS);

/* Одноразовая чистка: снимаем ранее зарегистрированные Service Worker
   (остались от попытки Web Push). Ничего не кеширует и не мешает.
   Если у пользователя их не было — просто пустой проход. */
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations()
    .then(regs => regs.forEach(r => r.unregister().catch(() => {})))
    .catch(() => {});
}
