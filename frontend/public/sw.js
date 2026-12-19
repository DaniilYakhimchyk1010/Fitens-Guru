// Push-уведомления. Страницы и запросы этот файл не кеширует.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data?.json() || {};
  } catch {
    /* показываем общий текст */
  }
  event.waitUntil(
    self.registration.showNotification("Fitness Guru", {
      body: data.body || "Новое уведомление",
      tag: data.tag || undefined,
      icon: "/icon-192.png",
      lang: "ru",
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const opened = windows[0];
      return opened ? opened.focus() : self.clients.openWindow("/");
    })
  );
});
