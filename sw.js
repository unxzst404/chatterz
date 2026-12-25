// sw.js — Service Worker для PWA на GH Pages
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; }
  catch (err) { data = { title: "Ночная линия", body: e.data ? e.data.text() : "" }; }

  const title = data.title || "Ночная линия";
  const opts = {
    body: data.body || "",
    icon: "/chatterz/icon-192.png",
    badge: "/chatterz/icon-192.png",
    tag: data.tag || "chat",
    renotify: true,
    data: { url: data.url || null }
  };
  e.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    let target = null;
    // 1. Свежий URL туннеля (фетчим при клике)
    try {
      const r = await fetch("/chatterz/chat-status.json", { cache: "no-store" });
      if (r.ok) {
        const st = await r.json();
        if (st && st.state === "on" && st.url) {
          target = st.url.replace(/\/$/, "") + "/owner";
        }
      }
    } catch (err) {}
    // 2. Fallback — URL из payload
    if (!target && e.notification.data && e.notification.data.url) {
      target = e.notification.data.url;
    }
    if (!target) return;

    // 3. Открытая вкладка чата? Фокус + навигация
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of clients) {
      if (c.url.includes("/owner") || c.url.includes("/chat")) {
        try { await c.focus(); } catch (err) {}
        try { await c.navigate(target); } catch (err) {}
        return;
      }
    }
    // 4. Иначе — новая вкладка
    await self.clients.openWindow(target);
  })());
});
