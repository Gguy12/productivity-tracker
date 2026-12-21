// Service worker: lets the installed app open offline with the last loaded screens.
// The API is never cached, so personal data always comes fresh from the server and never sits in the cache.
const CACHE = "shell-v2";
const SHELL = ["/", "/manifest.webmanifest", "/icon.svg", "/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) await (await caches.open(CACHE)).put("/", response.clone());
    return response;
  } catch {
    // Offline: the last saved page; its screens show their own "couldn't load" states.
    return (await caches.match("/")) ?? Response.error();
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (event.request.mode === "navigate") event.respondWith(networkFirst(event.request));
  // Built files have a content hash in their name, so a cached copy is never stale.
  else if (url.pathname.startsWith("/assets/") || SHELL.includes(url.pathname)) event.respondWith(cacheFirst(event.request));
});

// Reminders: a push carries no text, so it only wakes this worker, which asks the app what to show. Browsers require a
// notification for every push, so a generic one shows when the app can't be reached or the sign-in has ended.
async function showReminders() {
  try {
    const response = await fetch("/api/v1/reminders/sent", { credentials: "same-origin" });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const sent = await response.json();
    // Newest first; one push can carry several reminders sent in the same run.
    const batch = sent.filter((r) => r.sentAtUtc === sent[0]?.sentAtUtc);
    if (batch.length > 0) {
      return Promise.all(batch.map((r) => self.registration.showNotification(r.title, { body: r.body, tag: r.kind, data: { url: r.url }, icon: "/icon-192.png" })));
    }
  } catch (error) {
    console.warn("Couldn't load the reminder text", error);
  }
  return self.registration.showNotification("Productivity Tracker", { body: "Open the app to see your reminder.", data: { url: "/" }, icon: "/icon-192.png" });
}

self.addEventListener("push", (event) => {
  event.waitUntil(showReminders());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      return open ? open.navigate(url).then((w) => (w ?? open).focus()) : self.clients.openWindow(url);
    }),
  );
});
