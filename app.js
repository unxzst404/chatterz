// app.js — статусная страница: следит за сервером и сама открывает чат.
import { INTRO_MS, CYCLE_MS, IDLE_MS } from "./js/config.js?v=2026-12-27.2";
import { readStatus, render, safeBase, checkTunnel, seenText } from "./js/status.js?v=2026-12-27.2";
import { isRedirecting, scheduleRedirect, onRedirectLost } from "./js/redirect.js?v=2026-12-27.2";
import { pushSupported, notificationsOn, openNotice } from "./js/notice.js?v=2026-12-27.2";
import { cleanupDesktop } from "./js/push.js?v=2026-12-27.2";

const el = id => document.getElementById(id);

/* Красный индикатор: проверка ещё не началась или остановлена. */
const BADGE_WAIT = "Ожидание…";
const BADGE_PAUSED = "Проверка на паузе";
const TEXT_PAUSED = "Нажмите ✓, чтобы включить уведомления, или ✕, чтобы продолжить без них.";

/* Жёлтый индикатор: идёт проверка, полоска проходит цикл. */
const BADGE_CHECK = "Проверяем…";
const BADGE_UNKNOWN = "Статус неизвестен";
const TEXT_UNKNOWN = "Нет связи с GitHub | Обновление статуса…";
const BADGE_OFF = "Сервер сейчас недоступен | Обновление статуса…";

/* Время, когда сервер последний раз был в сети, пишет сам сервер (last_on).
   Если поля нет, остаётся время записи файла со статусом «в сети». */
function seenAt(st) {
  const ts = Number(st.last_on) || (st.state === "on" ? Number(st.updated) : 0);
  return Number.isFinite(ts) && ts > 0 ? ts : 0;
}

function offText(st) {
  const seen = seenText(seenAt(st));
  return {
    badge: seen ? "Был в сети " + seen + " | Обновление статуса…" : BADGE_OFF,
    detail: notificationsOn()
      ? "Как только сервер включится, вам придёт уведомление."
      : "Уведомления не включены: страница проверит статус сама, пока открыта.",
  };
}

/* Один цикл: запрос статуса, при «в сети» — проверка туннеля; полоска идёт
   всё время цикла, а следующий запрос отправляется не раньше, чем через
   CYCLE_MS после начала текущего. */
let ready = false;      // страница появилась, окно уведомлений закрыто
let lastCheckAt = 0;   // начало последнего цикла
let timer = null;      // таймер следующего цикла
let running = false;   // цикл идёт: ждём ответ GitHub или сервера
let paused = false;    // открыто предупреждение об уведомлениях
let shown = false;     // на странице уже есть текст о недоступном сервере

/* Проверять статус можно только после появления страницы (событие focus
   бывает и раньше) и пока не открыто окно уведомлений. */
const idle = () => !ready || paused || isRedirecting();

function startBar() {
  const p = el("progress"), bar = p.firstElementChild;
  p.hidden = false;
  p.classList.remove("done");
  p.style.setProperty("--cycle", CYCLE_MS + "ms");
  bar.style.animation = "none";
  void bar.offsetWidth;            // сброс, чтобы полоска пошла заново
  bar.style.animation = "";
}

function stopBar(done) {
  const p = el("progress");
  p.classList.toggle("done", done);
  if (!done) p.hidden = true;
}

function next() {
  clearTimeout(timer);
  timer = null;
  if (idle()) return;
  // открытой вкладке полоска должна пройти весь цикл, свёрнутой — редкий ритм
  const wait = document.hidden ? IDLE_MS : Math.max(0, CYCLE_MS - (Date.now() - lastCheckAt));
  timer = setTimeout(cycle, wait);
}

async function cycle() {
  if (running || idle()) return;
  clearTimeout(timer);
  timer = null;
  running = true;
  lastCheckAt = Date.now();
  startBar();
  if (!shown) render("check", BADGE_CHECK, "");
  try {
    const st = await readStatus();
    const base = st && st.state === "on" ? safeBase(st.url) : null;
    if (base && await checkTunnel(base + "/api/health")) {
      stopBar(true);
      shown = false;
      scheduleRedirect(base);      // зелёный индикатор и переход — в redirect.js
      return;
    }
    shown = true;
    const t = st ? offText(st) : { badge: BADGE_UNKNOWN, detail: TEXT_UNKNOWN };
    render("check", t.badge, t.detail);
  } finally {
    running = false;
  }
  next();
}

/* Вход на страницу или возврат на вкладку: статус запрашивается сразу,
   но не чаще одного раза в CYCLE_MS. */
function enter() {
  if (idle()) return;
  if (Date.now() - lastCheckAt >= CYCLE_MS) cycle();
  else if (!running) next();
}

function pause() {
  paused = true;
  clearTimeout(timer);
  timer = null;
  stopBar(false);
  render("wait", BADGE_PAUSED, TEXT_PAUSED);
}

async function start() {
  if (pushSupported() && !notificationsOn()) {
    pause();
    await openNotice();
    paused = false;
  }
  ready = true;
  enter();
}

onRedirectLost(() => {
  // туннель пропал за время подготовки перехода — ждём на месте;
  // следующий цикл отсчитывается от начала того, что нашёл сервер
  shown = true;
  render("check", BADGE_OFF, "");
  next();
});

cleanupDesktop();
setTimeout(start, INTRO_MS);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (!running) next(); }
  else enter();
});
window.addEventListener("focus", enter);
