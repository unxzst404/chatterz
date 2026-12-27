// js/notice.js — предупреждение об отключённых уведомлениях и запрос разрешения.
import { IS_MOBILE } from "./device.js?v=2026-12-27.2";

const el = id => document.getElementById(id);

const TEXT_OFF = "Уведомления выключены: вы не узнаете, когда сервер включится.";
const TEXT_DENIED = "Браузер не разрешил уведомления. Включите их в настройках сайта "
  + "(значок слева от адреса) или продолжите без них.";

/* Уведомления работают только на телефоне (см. js/push.js): там страница
   регистрирует Service Worker и подписывается на Web Push. */
export function pushSupported() {
  return IS_MOBILE && "serviceWorker" in navigator && "PushManager" in window
    && typeof Notification !== "undefined";
}

/* Уведомление о включении сервера посетитель получит, только если разрешение
   уже выдано. */
export const notificationsOn = () =>
  pushSupported() && Notification.permission === "granted";

/* Показывает предупреждение сверху страницы и ждёт, пока посетитель его
   закроет. ✓ запрашивает разрешение напрямую: если оно получено — окно
   закрывается; если браузер отказал — окно остаётся с пояснением. ✕ просто
   закрывает окно: страница продолжает работать без уведомлений. */
export function openNotice() {
  return new Promise(resolve => {
    const box = el("notice"), text = el("noticeText");
    const ok = el("noticeOk"), no = el("noticeClose");
    let closed = false;

    const finish = () => {
      if (closed) return;
      closed = true;
      ok.removeEventListener("click", onOk);
      no.removeEventListener("click", onNo);
      box.classList.remove("shown");
      setTimeout(() => { box.hidden = true; }, 300);
      resolve();
    };

    async function onOk() {
      ok.disabled = true;
      // новый браузер возвращает Promise, старый — принимает callback
      let permission = Notification.permission;
      try {
        permission = await new Promise(res => {
          const p = Notification.requestPermission(res);
          if (p && typeof p.then === "function") p.then(res, () => res());
        });
      } catch (e) {}
      ok.disabled = false;
      if (permission === "granted") finish();
      else text.textContent = permission === "denied" ? TEXT_DENIED : TEXT_OFF;
    }

    function onNo() { finish(); }

    text.textContent = TEXT_OFF;
    ok.disabled = false;
    ok.addEventListener("click", onOk);
    no.addEventListener("click", onNo);
    box.hidden = false;
    requestAnimationFrame(() => box.classList.add("shown"));
  });
}
