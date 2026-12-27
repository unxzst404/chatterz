// js/status.js — чтение статуса сервера и его отображение на странице.
import {
  API_URL, RAW_URL, API_TIMEOUT_MS, HEALTH_TIMEOUT_MS, FRESH_EVERY_SEC
} from "./config.js?v=2026-12-27.2";

const el = id => document.getElementById(id);

/* Статус обновляется так редко, что свежая копия через GitHub API нужна
   не чаще раза в FRESH_EVERY_SEC; остальное время читаем raw-файл. */
let lastFreshAt = 0;

function decodeBase64(b64) {
  const bin = atob(b64.replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}

async function fetchFresh() {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), API_TIMEOUT_MS);
  try {
    const r = await fetch(API_URL, { cache: "no-store", signal: ctrl.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const d = await r.json();
    return JSON.parse(decodeBase64(d.content));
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

export async function readStatus() {
  const now = Date.now();
  if (now - lastFreshAt > FRESH_EVERY_SEC * 1000) {
    const st = await fetchFresh();
    if (st) {
      lastFreshAt = now;
      return st;
    }
  }
  return fetchCached();
}

/* Сервер доступен, если отвечает на /api/health (запрос из чужого origin — cors). */
export async function checkTunnel(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), HEALTH_TIMEOUT_MS);
  try {
    await fetch(url, { mode: "cors", cache: "no-store", signal: ctrl.signal });
    return true;
  } catch (e) {
    return false;
  } finally {
    clearTimeout(t);
  }
}

export function render(state, badge, detail) {
  el("statusWrap").dataset.state = state;
  const b = el("statusBadge"), d = el("statusDetail");
  if (b.textContent !== badge) b.textContent = badge;
  if (d.textContent !== (detail || "")) d.textContent = detail || "";
}

/* Форма слова зависит от числа: 1 минуту, 2 минуты, 5 минут. */
export function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/* «5 минут назад»; дольше часа — точное время («в 18:59»), как просит
   пользователь: «2 часа назад» не отличает 2:01 от 2:59. Для неизвестного
   времени — пустая строка. */
export function seenText(ts) {
  if (!Number.isFinite(ts) || ts <= 0) return "";
  const s = Math.max(0, Math.floor(Date.now() / 1000 - ts));
  if (s < 60) return "только что";
  if (s < 3600) {
    const m = Math.floor(s / 60);
    return m + " " + plural(m, "минуту", "минуты", "минут") + " назад";
  }
  return "в " + new Date(ts * 1000).toLocaleTimeString("ru-RU",
    { hour: "2-digit", minute: "2-digit" });
}

/* Адрес туннеля годится только https:// — без завершающего слэша. */
export function safeBase(u) {
  return typeof u === "string" && /^https:\/\//i.test(u)
    ? u.replace(/\/$/, "")
    : null;
}
