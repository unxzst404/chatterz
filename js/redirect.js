// js/redirect.js — переход в чат, когда туннель доступен.
import { REDIRECT_DELAY_MS } from "./config.js";
import { pushHash } from "./push.js";
import { render, checkTunnel } from "./status.js";

const el = id => document.getElementById(id);

/* Переход в чат уже запланирован — статус больше не проверяем. */
let redirecting = false;

/* Функция app.js: туннель пропал до перехода — продолжаем ждать на месте. */
let onLost = null;
export function onRedirectLost(fn) { onLost = fn; }

export const isRedirecting = () => redirecting;

export function showRedirectProgress() {
  render("on", "Чат доступен", "Переходим в чат…");
  el("progress").hidden = false;
}

/* Туннель был доступен, когда страница его проверяла, но за время ожидания
   он мог пропасть. Перед самым переходом проверяем ещё раз: открывать ссылку
   на недоступный сервер нельзя — вместо чата будет ошибка.
   Подписку на уведомления проверяем здесь же: разрешение уже выдано, и пока
   сервер доступен, подписка должна быть записана у него. */
async function go(base) {
  showRedirectProgress();
  const hash = await pushHash(base);
  await new Promise(r => setTimeout(r, REDIRECT_DELAY_MS));
  if (await checkTunnel(base + "/api/health")) {
    location.replace(base + "/chat" + hash);
    return;
  }
  redirecting = false;
  el("progress").hidden = true;
  if (onLost) onLost();
}

/* Сервер доступен — открываем чат (онбординга больше нет: разрешение на
   уведомления проверяется молча на каждом визите). */
export function scheduleRedirect(base) {
  if (redirecting) return;
  redirecting = true;
  go(base);
}
