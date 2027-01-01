const PREFIX = 'indic-intent-shell-';
const SHELL = PREFIX + "b263786caa3e";
const FILES = ["assets/index-CKjOvY2D.css","assets/index-GCibjIsY.js","assets/worker-DijSlA5Y.js","icon.svg","index.html","results.json"];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const key = request.mode === 'navigate' ? new URL('index.html', self.registration.scope).href : request;
  event.respondWith(caches.match(key, { ignoreVary: true }).then((hit) => hit || fetch(request)));
});
