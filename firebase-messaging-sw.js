// Mirror of public/firebase-messaging-sw.js for Vite's root-file dev serving.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const candidate = event.notification.data?.path || "/";
  let destination = "/";
  try {
    const url = new URL(candidate, self.location.origin);
    if (url.origin === self.location.origin) destination = `${url.pathname}${url.search}${url.hash}`;
  } catch { /* fall back to the app home page */ }

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      if ("navigate" in client && client.url !== new URL(destination, self.location.origin).href) {
        await client.navigate(destination);
      }
      await client.focus();
      return;
    }
    await self.clients.openWindow(destination);
  })());
});

importScripts("https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js");
firebase.initializeApp(Object.fromEntries(new URL(self.location).searchParams));
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  if (payload.notification) return;
  const data = payload.data || {};
  return self.registration.showNotification(data.title || "VIVIS", {
    body: data.body || "Vous avez une nouvelle notification.",
    icon: "/favicon.png",
    badge: "/favicon.png",
    tag: data.notificationTag || data.eventId || undefined,
    requireInteraction: true,
    renotify: true,
    vibrate: [250, 100, 250],
    silent: false,
    data: { ...data, path: data.path || "/" },
  });
});
