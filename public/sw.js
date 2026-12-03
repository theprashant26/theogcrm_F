/* OG CRM service worker: shows push alerts and opens the right page when one is clicked.
   Plain JavaScript, served as-is from /sw.js so its scope is the whole app. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

async function appWindows() {
  const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  return all.filter((c) => new URL(c.url).origin === self.location.origin);
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "OG CRM", body: event.data ? event.data.text() : "" };
  }
  const actions = data.snooze
    ? [
        { action: "open", title: "Open" },
        { action: "snooze", title: "Snooze 15 min" },
      ]
    : [];
  const shown = self.registration.showNotification(data.title || "OG CRM", {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: data.tag,
    renotify: Boolean(data.renotify && data.tag),
    timestamp: data.ts,
    actions,
    data: { url: data.url || "/", snooze: data.snooze || null },
  });
  // An open app refreshes its bell at once.
  const told = appWindows().then((windows) => windows.forEach((w) => w.postMessage({ type: "ogcrm:notification", id: data.id })));
  event.waitUntil(Promise.all([shown, told]));
});

self.addEventListener("notificationclick", (event) => {
  const notification = event.notification;
  const { url, snooze } = notification.data || {};
  notification.close();

  if (event.action === "snooze" && snooze) {
    // The alert carries a signed token that can only snooze this one notification.
    event.waitUntil(
      fetch(snooze.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: snooze.token }) }).catch(
        () => undefined,
      ),
    );
    return;
  }

  event.waitUntil(
    (async () => {
      const target = new URL(url || "/", self.location.origin);
      const [first] = await appWindows();
      if (first) {
        await first.focus();
        first.postMessage({ type: "ogcrm:open", url: target.pathname + target.search });
        return;
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});

// The browser renewed the subscription: keep receiving, and the app saves the new one next time it opens.
self.addEventListener("pushsubscriptionchange", (event) => {
  const options = event.oldSubscription && event.oldSubscription.options;
  if (options) event.waitUntil(self.registration.pushManager.subscribe(options).catch(() => undefined));
});
