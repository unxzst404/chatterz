// app.js — статус туннеля с GH Pages
// unxzst404/chatterz
const OWNER  = "unxzst404";
const REPO   = "chatterz";
const FILE   = "chat-status.json";
const BRANCH = "main";

const STATUS_BASE = `https://${OWNER}.github.io/${REPO}`;
const VAPID_URL = "https://";  // подставляется из currentTunnelUrl
let currentTunnelUrl = null;

const API_URL = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE}?ref=${BRANCH}`;
const RAW_URL = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${FILE}`;

const POLL_MS    = 60_000;
const STALE_SEC  = 5 * 60;      // файл старше 5 мин → «возможно устарел»
const LIVE_TTL   = 5_000;       // таймаут live-проверки /api/health
const API_TTL    = 8_000;       // таймаут запроса к GitHub API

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
  if (base) currentTunnelUrl = base;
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
    // Live-проверки ещё нет — ориентируемся по свежести файла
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

/* ── Web Push ── */
const U = {
  supported: "serviceWorker" in navigator && "PushManager" in window,
  reg: null,
  sub: null,
};

function urlB64ToU8(s) {
  const pad = "=".repeat((4 - s.length % 4) % 4);
  const b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const u = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i);
  return u;
}

async function ensureSW() {
  if (!U.supported) return null;
  if (U.reg) return U.reg;
  U.reg = await navigator.serviceWorker.register("/chatterz/sw.js", { scope: "/chatterz/" });
  await navigator.serviceWorker.ready;
  return U.reg;
}

async function fetchVapid() {
  if (!currentTunnelUrl) throw new Error("сервер недоступен");
  const r = await fetch(currentTunnelUrl + "/api/vapid-key", { cache: "no-store" });
  if (!r.ok) throw new Error("VAPID " + r.status);
  const d = await r.json();
  return d.key;
}

async function subscribePush() {
  if (Notification.permission === "denied") {
    throw new Error("уведомления запрещены в настройках браузера");
  }
  if (Notification.permission !== "granted") {
    const p = await Notification.requestPermission();
    if (p !== "granted") throw new Error("разрешение не выдано");
  }
  const reg = await ensureSW();
  if (!reg) throw new Error("Service Worker не поддерживается");

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const key = await fetchVapid();
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlB64ToU8(key),
    });
  }
  U.sub = sub;

  if (!currentTunnelUrl) throw new Error("сервер недоступен");
  const r = await fetch(currentTunnelUrl + "/api/push-subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  if (!r.ok) throw new Error("subscribe " + r.status);
  return sub;
}

async function unsubscribePush() {
  const reg = await ensureSW();
  if (!reg) return;
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    try {
      await fetch(currentTunnelUrl + "/api/push-unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      });
    } catch (e) {}
    await sub.unsubscribe();
  }
  U.sub = null;
}

function paintNotifyBtn() {
  const row = document.getElementById("notifyRow");
  const btn = document.getElementById("notifyBtn");
  const hint = document.getElementById("notifyHint");
  if (!row || !btn) return;

  if (!U.supported) {
    row.hidden = true;
    return;
  }
  row.hidden = false;

  const perm = Notification.permission;
  if (perm === "denied") {
    btn.textContent = "Уведомления запрещены";
    btn.classList.remove("on");
    btn.disabled = true;
    hint.textContent = "Разрешите уведомления в настройках сайта (значок замка в адресной строке)";
    return;
  }
  if (U.sub) {
    btn.textContent = "Уведомления включены";
    btn.classList.add("on");
    btn.disabled = false;
    hint.textContent = "Можно закрыть страницу — push придут на это устройство";
  } else {
    btn.textContent = "Включить уведомления";
    btn.classList.remove("on");
    btn.disabled = false;
    hint.textContent = "Push о новых сообщениях в чате — приходят даже при закрытой вкладке";
  }
}

async function refreshNotifyState() {
  if (!U.supported) return;
  try {
    const reg = await ensureSW();
    if (reg) U.sub = await reg.pushManager.getSubscription();
  } catch (e) {}
  paintNotifyBtn();
}

document.addEventListener("DOMContentLoaded", () => {
  const btn = document.getElementById("notifyBtn");
  if (!btn) return;

  btn.onclick = async () => {
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = "…";
    try {
      if (U.sub) {
        await unsubscribePush();
        paintNotifyBtn();
      } else {
        await subscribePush();
        paintNotifyBtn();
      }
    } catch (e) {
      btn.textContent = old;
      alert("Не удалось: " + e.message);
    } finally {
      btn.disabled = false;
      paintNotifyBtn();
    }
  };

  refreshNotifyState();
});

tick();
setInterval(() => {
  if (document.visibilityState === "visible") tick();
}, POLL_MS);
