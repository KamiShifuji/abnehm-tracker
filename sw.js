/* Service Worker der Familien-App: Push + Offline/Schnellstart.
   - HTML (und alles ohne passende Version): netzwerk-zuerst ohne HTTP-Cache, sonst bleibt auf dem iPhone eine alte Version hängen.
   - JS/CSS/Manifest mit ?v=<diese Version>: aus dem Cache (beim Installieren vorgeladen). Jede neue Version hat eine neue
     ?v=-Nummer in den HTML-Seiten UND hier in CACHE; dadurch holt die neue Seite neue Dateien, der neue SW lädt sie vor
     und löscht beim Aktivieren den alten Cache. Darum CACHE und alle ?v= immer gemeinsam hochzählen.
   - Bilder/Schriften/Icons: aus dem Cache, sonst Netz. */
const CACHE = 'familie-v244';
const VER = CACHE.replace(/^\D+/, '');

const JS = ['app', 'befehle', 'benachrichtigungen', 'bon', 'einkaufsliste', 'einstellungen', 'familie', 'finanzen', 'heute', 'kalender', 'kami', 'merkzettel-zeit', 'merkzettel', 'panda', 'pin', 'push', 'recipes', 'rezepte', 'start', 'suche', 'tagebuch', 'tamagotchi', 'verlauf', 'weekplan', 'woche'];
const SHELL = ['css/style.css', 'manifest.webmanifest'].concat(JS.map(n => 'js/' + n + '.js')).map(u => u + '?v=' + VER);
const ASSETS = ['img/bg-hoch.webp', 'img/kiko-idle.webp', 'fonts/orbitron-700.woff2', 'fonts/rajdhani-600.woff2', 'fonts/rajdhani-700.woff2', 'icons/icon-192.png', 'icons/icon-32.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.concat(ASSETS).map(a => c.add(new Request(a, { cache: 'reload' })).catch(() => {})))).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
})()));

async function ausCache(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const fresh = await fetch(req);
  if (fresh && fresh.ok) { const copy = fresh.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
  return fresh;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (/\/(img|fonts|icons)\/[^/]+\.(webp|woff2?|png)$/.test(path)) { e.respondWith(ausCache(req)); return; }
  if (/\.(js|css|webmanifest)$/.test(path) && url.searchParams.get('v') === VER) { e.respondWith(ausCache(req)); return; }
  const netFirst = req.mode === 'navigate' || path.endsWith('/') || /\.(html|js|css|webmanifest)$/.test(path);
  if (!netFirst) return;
  e.respondWith((async () => {
    try {
      const fresh = await fetch(req, { cache: 'no-store' });
      if (fresh && fresh.ok) {
        const copy = fresh.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return fresh;
    } catch (err) {
      const cached = await caches.match(req);
      if (cached) return cached;
      throw err;
    }
  })());
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  const title = d.title || 'Familie';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    data: { url: d.url || './kalender.html' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './kalender.html', self.registration.scope).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
        try { await c.navigate(url); } catch (_) { /* iOS: navigate nicht immer erlaubt */ }
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  })());
});
