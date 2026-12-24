/* ABYSS VOID — Service Worker (PWA + Web Push + Custom Sound) */
const CACHE_NAME = 'abyss-void-v3.8';
const CORE_ASSETS = [
  './icons/sharingan-itachi.png',
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icons/abyss-void-main.png'
];

let currentNotifSound = 'chime';
let currentAppName = 'ABYSS VOID';
let currentAppIcon = './icons/sharingan-itachi.png';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never intercept video range requests or external Firebase/CDN calls
  if (req.headers.has('range') || url.pathname.endsWith('.mp4')) return;
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML, cache-first for static icons
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  if (url.pathname.includes('/icons/') || url.pathname.endsWith('.png') || url.pathname.endsWith('.json')) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }))
    );
  }
});

// Messages from the main app
self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'SET_NOTIF_SOUND' && msg.sound) {
    currentNotifSound = msg.sound;
  } else if (msg.type === 'SET_APP_META') {
    if (msg.appName) currentAppName = msg.appName;
    if (msg.appIcon) currentAppIcon = msg.appIcon;
  } else if (msg.type === 'SHOW_LOCAL_NOTIF') {
    const title = msg.title || currentAppName || 'ABYSS VOID';
    const body = msg.body || 'رسالة جديدة';
    const icon = './icons/sharingan-itachi.png';
    const roomCode = msg.roomCode || '';
    const sound = msg.sound || currentNotifSound || 'chime';
    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        icon,
        badge: './icons/sharingan-itachi.png',
        tag: roomCode ? `abyss-${roomCode}` : 'abyss-msg',
        renotify: true,
        vibrate: [180, 90, 180],
        data: { roomCode, sound, url: './index.html' }
      })
    );
  }
});

// Real Web Push Event (works even when app is closed/backgrounded)
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { body: event.data ? event.data.text() : 'رسالة جديدة' };
  }
  const title = payload.title || currentAppName || 'ABYSS VOID';
  const body = payload.body || 'لديك رسالة جديدة في ABYSS VOID';
  const icon = './icons/sharingan-itachi.png';
  const roomCode = payload.roomCode || '';
  const sound = payload.sound || currentNotifSound || 'chime';

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body,
        icon,
        badge: './icons/sharingan-itachi.png',
        tag: roomCode ? `abyss-${roomCode}` : `abyss-push-${Date.now()}`,
        renotify: true,
        requireInteraction: false,
        vibrate: [200, 100, 200],
        data: { roomCode, sound, url: payload.url || './index.html' }
      }),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: 'PLAY_NOTIF_SOUND', sound });
        });
      })
    ])
  );
});

// Notification click wakes / focuses app and opens room
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if (data.roomCode) {
            client.postMessage({ type: 'OPEN_ROOM', roomCode: data.roomCode });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(data.url || './index.html');
      }
    })
  );
});
