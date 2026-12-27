// js/push.js — Service Worker и подписка на Web Push (только для мобильных).
import { HEALTH_TIMEOUT_MS } from "./config.js?v=2026-12-27.2";
import { b64urlEncode, sameB64Url, urlB64ToU8 } from "./b64url.js?v=2026-12-27.2";
import { IS_MOBILE } from "./device.js?v=2026-12-27.2";

export async function ensureSW() {
  if (!IS_MOBILE || !("serviceWorker" in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register("sw.js", { scope: "./" });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (e) {
    return null;
  }
}

/* Публичный ключ сервера: им подписываются push-запросы, и он же хранится
   в подписке браузера. Ждём ответа не дольше HEALTH_TIMEOUT_MS: без таймаута
   затянутый ответ задержал бы переход в чат. */
async function serverKey(tunnelBase) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), HEALTH_TIMEOUT_MS);
  try {
    const r = await fetch(tunnelBase + "/api/vapid-key", { cache: "no-store", signal: ctrl.signal });
    if (!r.ok) throw new Error("VAPID-ключ недоступен (" + r.status + ")");
    const { key } = await r.json();
    if (!key) throw new Error("VAPID-ключ пустой");
    return key;
  } finally {
    clearTimeout(t);
  }
}

function subscribeFresh(reg, tunnelBase) {
  return serverKey(tunnelBase).then(key => reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlB64ToU8(key),
  }));
}

/* Подписка браузера, если её можно использовать с нынешним ключом сервера.
   Подписка привязана к публичному ключу, для которого она создана: если пару
   ключей на сервере сменили, push-сервис отвергает прежнюю подписку, поэтому
   она заменяется новой. Отсутствующую подписку не создаёт: если посетитель
   отказался от уведомлений или отменил подписку, его выбор сохраняется. */
export async function currentSubscription(reg, tunnelBase) {
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return null;
  const bound = sub.options && sub.options.applicationServerKey;
  let key = null;
  try {
    key = await serverKey(tunnelBase);
  } catch (e) {}
  if (!key || !bound || sameB64Url(bound, key)) return sub;
  await sub.unsubscribe();
  return subscribeFresh(reg, tunnelBase);
}

/* Подписка на уведомления без вопросов к посетителю. Разрешение должно уже
   быть выдано (браузер запоминает его) — проверяем это на каждом визите:
   если разрешение отозвали, подписку подчищаем. */
export async function syncSubscription(tunnelBase) {
  if (!IS_MOBILE || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return null;
  }
  if (Notification.permission !== "granted") {
    const reg = await ensureSW();
    if (reg) {
      const sub = await reg.pushManager.getSubscription().catch(() => null);
      if (sub) await sub.unsubscribe().catch(() => {});
    }
    return null;
  }
  try {
    const reg = await ensureSW();
    if (!reg) return null;
    return (await currentSubscription(reg, tunnelBase))
        || await subscribeFresh(reg, tunnelBase);
  } catch (e) {
    return null;
  }
}

/* Подписка на push передаётся чату в ссылке (#psub=...), чтобы он сам
   зарегистрировал её на сервере — с чужого origin это сделать нельзя. */
export async function pushHash(tunnelBase) {
  const sub = await syncSubscription(tunnelBase);
  if (!sub) return "";
  return "#psub=" + b64urlEncode(JSON.stringify(sub.toJSON()));
}

/* На десктопе системных уведомлений нет. Если браузер подписывался раньше,
   со старой версией страницы, подписку и Service Worker убираем. */
export async function cleanupDesktop() {
  if (IS_MOBILE || !("serviceWorker" in navigator)) return;
  try {
    for (const reg of await navigator.serviceWorker.getRegistrations()) {
      if (reg.pushManager) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) await sub.unsubscribe();
      }
      await reg.unregister();
    }
  } catch (e) {}
}
