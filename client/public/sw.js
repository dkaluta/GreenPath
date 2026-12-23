/* global self, URL */
/*
 * The service worker, for one thing only: a walk's alerts on a locked
 * phone (client/features/walks/alert.ts, server/walkAlerts.ts). The server
 * pushes "עץ לאימות" at the time the walker should reach the tree; this
 * shows it, and a tap on it opens the walk again. It caches nothing.
 */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);

self.addEventListener("push", (event) => {
  let alert;
  try {
    alert = event.data ? event.data.json() : null;
  } catch {
    alert = null;
  }
  if (!alert || !alert.title) return;
  event.waitUntil(
    self.registration.showNotification(alert.title, {
      body: alert.body || "",
      tag: alert.tag,
      // A new tree's alert buzzes again, even with the last one still up.
      renotify: true,
      icon: "/icons/icon-192.png",
      badge: "/icons/favicon.png",
      lang: alert.lang || "he",
      dir: alert.lang === "en" ? "ltr" : "rtl",
      vibrate: [120, 80, 120],
      data: { url: alert.url || "/navigate" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(
    (event.notification.data && event.notification.data.url) || "/navigate",
    self.location.origin,
  );
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windows) => {
        // The walk's own page, if it is still open: back to it.
        const open = windows.find(
          (client) => new URL(client.url).pathname === url.pathname,
        );
        if (open) return open.focus();
        return self.clients.openWindow(url.href);
      }),
  );
});
