// sw.js — Service Worker для Web Push посетителя (GH-origin)
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

// Chrome installability criteria требуют fetch-обработчик в SW.
// Пустой passthrough — запросы идут в сеть как обычно, ничего не кешируем.
self.addEventListener("fetch", () => {});

self.addEventListener("push", e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; }
  catch (err) { data = { title: "Ночная линия", body: "Новое сообщение" }; }

  const title = data.title || "Ночная линия";
  const body  = data.body  || "Новое сообщение";
  // адрес из сообщения — как у «сервер снова в сети»: туннель мог смениться
  const url = data.url || null;

  e.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: data.body === "Сервер снова в сети" ? "online" : "chat",
    renotify: true,
    data: { url }
  }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    let target = e.notification.data && e.notification.data.url;

    if (!target) {
      try {
        const r = await fetch("chat-status.json", { cache: "no-store" });
        if (r.ok) {
          const st = await r.json();
          if (st && st.state === "on" && st.url) {
            target = st.url.replace(/\/$/, "") + "/chat";
          }
        }
      } catch (err) {}
    }
    if (!target) target = self.registration.scope;

    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of clients) {
      if (c.url.includes("/chat") || c.url.includes("/owner")) {
        try { await c.focus(); } catch (err) {}
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
