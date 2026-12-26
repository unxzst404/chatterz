// js/b64url.js — base64url для Web Push (ключ приложения и подписка в ссылке).
export function urlB64ToU8(s) {
  const pad = "=".repeat((4 - s.length % 4) % 4);
  const b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const u = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i);
  return u;
}

/* Одинаковые ли ключи в записи base64url: сравниваются байты, потому что
   дополнение «=» у браузера и у сервера может отличаться. */
export function sameB64Url(a, b) {
  try {
    const x = urlB64ToU8(a), y = urlB64ToU8(b);
    return x.length === y.length && x.every((v, i) => v === y[i]);
  } catch (e) {
    return false;
  }
}

export function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
