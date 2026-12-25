// app.js — статус туннеля с GH Pages
// Поменяй OWNER/REPO/FILE/BRANCH на свои
const OWNER = "unxzst404";
const REPO  = "unxzst404.github.io";
const FILE  = "chat-status.json";
const BRANCH = "main";

const API_URL = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE}?ref=${BRANCH}`;
const RAW_URL = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${FILE}`;

const POLL_MS = 60_000;        // опрос
const STALE_SEC = 15 * 60;     // если updated старше — «возможно устарел»

async function fetchFresh() {
  // Свежие данные через API (лимит 60 req/h на IP). Только по кнопке.
  try {
    const r = await fetch(API_URL, { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const d = await r.json();
    return JSON.parse(atob(d.content.replace(/\s/g, "")));
  } catch (e) {
    return null;
  }
}

async function fetchCached() {
  // Быстрый путь через CDN. Может отдавать до ~5 мин старое.
  try {
    const r = await fetch(RAW_URL + "?t=" + Date.now(), { cache: "no-store" });
    if (r.ok) return await r.json();
  } catch (e) {}
  return null;
}

function agoText(ts) {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - ts));
  if (s < 60) return "только что";
  if (s < 3600) return Math.floor(s / 60) + " мин назад";
  if (s < 86400) return Math.floor(s / 3600) + " ч назад";
  return Math.floor(s / 86400) + " д назад";
}

function safeUrl(u) {
  return typeof u === "string" && /^https:\/\//i.test(u) ? u.replace(/\/$/, "") + "/chat" : null;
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

  const fresh = (Date.now() / 1000) - st.updated < STALE_SEC;
  const ago = agoText(st.updated);
  const url = safeUrl(st.url);

  if (st.state === "on" && url && fresh) {
    wrap.dataset.state = "on";
    badge.textContent = "доступен";
    detail.textContent = "обновлено " + ago;
    btn.disabled = false;
    btn.onclick = () => location.href = url;
  } else if (st.state === "on" && url) {
    wrap.dataset.state = "warn";
    badge.textContent = "возможно устарел";
    detail.textContent = "последнее обновление " + ago;
    btn.disabled = false;
    btn.onclick = () => location.href = url;
  } else if (st.state === "wait") {
    wrap.dataset.state = "warn";
    badge.textContent = "поднимается";
    detail.textContent = "туннель запускается, попробуйте позже";
    btn.disabled = true;
  } else {
    wrap.dataset.state = "off";
    badge.textContent = "недоступен";
    detail.textContent = "последнее состояние " + ago;
    btn.disabled = true;
  }
}

async function tick() {
  render(await fetchCached());
}

async function refreshNow() {
  const btn = document.getElementById("refreshBtn");
  btn.disabled = true;
  const fresh = await fetchFresh();
  render(fresh || await fetchCached());
  setTimeout(() => btn.disabled = false, 800);
}

document.getElementById("refreshBtn").onclick = refreshNow;

tick();
setInterval(() => {
  if (document.visibilityState === "visible") tick();
}, POLL_MS);
