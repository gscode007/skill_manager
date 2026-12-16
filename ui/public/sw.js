// Minimal service worker so the widget can be installed as an app.
// It caches nothing: every request goes to the local server, so results are never stale.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
