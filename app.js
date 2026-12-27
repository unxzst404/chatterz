// app.js — статусная страница: следит за сервером и сама открывает чат.
import { ACTIVE_POLL_MS, IDLE_POLL_MS } from "./js/config.js";
import { readStatus, render, plural, safeBase, checkTunnel, seenText } from "./js/status.js";
import { isRedirecting, scheduleRedirect, onRedirectLost } from "./js/redirect.js";
import { cleanupDesktop } from "./js/push.js";

const ACTIVE = Math.round(ACTIVE_POLL_MS / 1000);
const IDLE = Math.round(IDLE_POLL_MS / 60000);

function everyText(ms) {
  const s = Math.round(ms / 1000);
  return "каждые " + s + " " + plural(s, "секунду", "секунды", "секунд");
}

const EVERY_ACTIVE = everyText(ACTIVE_POLL_MS);
const EVERY_IDLE = "раз в " + IDLE + " " + plural(IDLE, "минуту", "минуты", "минут");

/* Сервер доступен только через туннель, поэтому у страницы два состояния:
   чат открывается — или сервер сейчас недоступен. Пока статус не получен,
   утверждать ничего нельзя: возможно, нет связи у самого посетителя. */
const UNKNOWN_BADGE = "Статус неизвестен";
const UNKNOWN_TEXT = "Не получилось связаться с GitHub, где хранится статус сервера. "
  + "Проверяем " + EVERY_ACTIVE + ".";

function offline(st, every) {
  // когда сервер был в сети, известно только если он сам передавал «в сети»:
  // время записи статуса «выключен» или «запускается» этим не является
  const seen = st && st.last_on ? seenText(st.last_on) : "";
  render("off", "Сервер сейчас недоступен",
    (seen ? "Последний раз сервер был в сети " + seen + ". " : "")
    + "Проверяем " + every + ": как только сервер включится, вам придёт уведомление.");
}

let timer = null;

/* Проверка редко в фоне и часто на открытой вкладке: пока посетитель смотрит
   на страницу, ей нужен свежий статус; свёрнутой — достаточно редкой,
   чтобы вовремя заметить включение сервера. */
function schedulePoll() {
  if (timer) clearInterval(timer);
  const ms = document.hidden ? IDLE_POLL_MS : ACTIVE_POLL_MS;
  timer = setInterval(tick, ms);
}

async function tick() {
  if (isRedirecting()) return;
  const every = document.hidden ? EVERY_IDLE : EVERY_ACTIVE;

  const st = await readStatus();
  if (!st) {
    if (!document.hidden) render("off", UNKNOWN_BADGE, UNKNOWN_TEXT);
    return;
  }

  const base = st.state === "on" ? safeBase(st.url) : null;
  if (base && await checkTunnel(base + "/api/health")) {
    scheduleRedirect(base);
    return;
  }
  if (!document.hidden) offline(st, every);
}

onRedirectLost(tick);
cleanupDesktop();
tick();
schedulePoll();

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    tick();          // возвращение на вкладку — проверка сразу
  }
  schedulePoll();    // и смена ритма: часто на открытой, редко в фоне
});
