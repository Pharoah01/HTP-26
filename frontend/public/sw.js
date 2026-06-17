// Minimal service worker — required for PWA install prompt
// No offline caching — app always fetches from server
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
