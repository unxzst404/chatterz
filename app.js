// app.js — статусная страница: ждёт сервер и сама открывает чат.
import { POLL_MS } from "./js/config.js";
import { readStatus, render, agoText, plural, safeBase, checkTunnel } from "./js/status.js";
import { isRedirecting, scheduleRedirect, onRedirectLost } from "./js/onboarding.js";
import { cleanupDesktop } from "./js/push.js";

const SECONDS = Math.round(POLL_MS / 1000);
const EVERY = "каждые " + SECONDS + " " + plural(SECONDS, "секунду", "секунды", "секунд");

/* Сервер доступен только через туннель, поэтому у страницы два состояния:
   чат открывается — или сервер сейчас недоступен. Пока статус не получен,
   утверждать ничего нельзя: возможно, нет связи у самого посетителя. */
const UNKNOWN_BADGE = "Статус неизвестен";
const UNKNOWN_TEXT = "Не получилось связаться с GitHub, где хранится статус сервера. "
  + "Проверяем " + EVERY + ".";

function offline(st) {
  // когда сервер был в сети, известно только если он сам передавал «в сети»:
  // время записи статуса «выключен» или «запускается» этим не является
  const ago = st && st.state === "on" ? agoText(st.updated) : "";
  render("off", "Сервер сейчас недоступен",
    (ago ? "Последний раз сервер был в сети " + ago + ". " : "")
    + "Проверяем " + EVERY + ": как только сервер появится, страница сама откроет чат, "
    + "обновлять её не нужно.");
}

async function tick() {
  if (isRedirecting() || document.hidden) return;

  const st = await readStatus();
  if (!st) {
    render("off", UNKNOWN_BADGE, UNKNOWN_TEXT);
    return;
  }

  const base = st.state === "on" ? safeBase(st.url) : null;
  if (base && await checkTunnel(base + "/api/health")) {
    scheduleRedirect(base);
    return;
  }
  offline(st);
}

onRedirectLost(tick);
cleanupDesktop();
tick();
setInterval(tick, POLL_MS);

/* Свёрнутую вкладку не опрашиваем; при возврате проверяем сразу. */
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") tick();
});
