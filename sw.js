const CACHE = 'casa-v66';
const SHELL = ['./', './index.html', './app.js?v=66', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './vendor/supabase.min.js'];
const CDN = [];
const FONTES = 'casa-fontes'; // fica entre versões

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))).then(() => c.addAll(CDN).catch(() => {}))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== FONTES).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('supabase.co')) return;
  if (url.origin === location.origin) {
    // guardado primeiro, para abrir na hora; versões novas chegam pela troca do CACHE neste arquivo.
    // A cópia é renovada em segundo plano, menos nos arquivos com ?v=, que nunca mudam.
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const nav = req.mode === 'navigate';
      const hit = await c.match(nav ? './index.html' : req);
      const rede = () => fetch(nav ? req.url : req, { cache: 'no-cache' }).then((r) => { if (r.ok) c.put(nav ? './index.html' : req, r.clone()); return r; });
      if (!hit) return rede();
      if (!url.searchParams.has('v')) e.waitUntil(rede().catch(() => {}));
      return hit;
    }));
    return;
  }
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname.endsWith('googleapis.com') || url.hostname.endsWith('gstatic.com')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const cp = r.clone(); caches.open(FONTES).then((c) => c.put(req, cp)); return r; })));
  }
});
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'Casa Barros', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Casa Barros', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || undefined, renotify: !!d.tag,
    data: { url: d.url || './#hoje' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || './#hoje', self.registration.scope).href;
  const go = new URL(target).hash.slice(1);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { c.postMessage({ go }); return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
