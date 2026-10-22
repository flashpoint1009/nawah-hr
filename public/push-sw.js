// Messaging worker only: it shows system notifications and never caches or
// serves app files, so nothing private is stored on the phone.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = { title: "نواة", body: "", tag: "nawah", url: "/m" };
  try {
    const raw = event.data && event.data.text();
    if (raw) data = JSON.parse(raw);
  } catch {
    /* keep the default wording */
  }
  const title = typeof data.title === "string" && data.title ? data.title : "نواة";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      tag: typeof data.tag === "string" ? data.tag : "nawah",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      dir: "rtl",
      lang: "ar",
      timestamp: Date.now(),
      data: { url: typeof data.url === "string" ? data.url : "/m" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/m";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          if (!client.url.includes(url)) client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
