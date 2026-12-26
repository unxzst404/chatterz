// js/onboarding.js — переход в чат, когда сервер доступен; на мобильных при
// первом визите — предложение включить уведомления.
import { REDIRECT_DELAY_MS } from "./config.js";
import { IS_MOBILE } from "./device.js";
import { b64urlEncode } from "./b64url.js";
import { currentSubscription, ensureSW, subscribePush } from "./push.js";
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

/* Подписка на push передаётся чату в ссылке (#psub=...), чтобы он сам
   зарегистрировал её на сервере — с чужого origin это сделать нельзя. */
async function pushHash(base) {
  if (!IS_MOBILE) return "";
  try {
    const reg = await ensureSW();
    const sub = reg && await currentSubscription(reg, base);
    if (sub) return "#psub=" + b64urlEncode(JSON.stringify(sub.toJSON()));
  } catch (e) {}
  return "";
}

/* Туннель был доступен, когда страница его проверяла, но за время ожидания
   или онбординга он мог пропасть. Перед самым переходом проверяем ещё раз:
   открывать ссылку на недоступный сервер нельзя — вместо чата будет ошибка. */
async function go(base) {
  showRedirectProgress();
  await new Promise(r => setTimeout(r, REDIRECT_DELAY_MS));
  if (await checkTunnel(base + "/api/health")) {
    location.replace(base + "/chat" + await pushHash(base));
    return;
  }
  redirecting = false;
  el("progress").hidden = true;
  if (onLost) onLost();
}

function finishOnboarding(base) {
  localStorage.nl_onboarded = "1";
  el("onboard").hidden = true;
  go(base);
}

function canUsePush() {
  return ("serviceWorker" in navigator)
      && ("PushManager" in window)
      && Notification.permission !== "denied";
}

function showPushStep(base) {
  render("on", "Чат доступен", "Переходим в чат…");
  el("onboardTitle").textContent = "Уведомления";
  el("onboardText").textContent =
    "Сообщим, когда оператор ответит. Можно отключить в любой момент.";

  const cta = el("onboardCta");
  cta.disabled = false;
  cta.textContent = "Включить уведомления";
  cta.onclick = async () => {
    cta.disabled = true;
    cta.textContent = "…";
    try {
      await subscribePush(base);
    } catch (e) {
      console.warn("[onboard] push failed:", e);
    }
    cta.textContent = "Включить уведомления";
    cta.disabled = false;
    finishOnboarding(base);
  };

  el("onboardClose").onclick = () => finishOnboarding(base);
  el("onboard").hidden = false;
}

/* Сервер доступен: на мобильном при первом визите предлагаем уведомления,
   иначе сразу открываем чат. */
export function scheduleRedirect(base) {
  if (redirecting) return;
  redirecting = true;

  if (IS_MOBILE && localStorage.nl_onboarded !== "1" && canUsePush()) {
    return showPushStep(base);
  }
  go(base);
}
