const CACHE = 'cookie-focus-v1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'extra.js', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// Réseau d'abord (pour recevoir tes mises à jour), cache si hors ligne
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request)));
});

// Rappel 5 s après avoir quitté une fournée
let timer, done;
self.addEventListener('message', e => {
  clearTimeout(timer); done?.();
  if (e.data !== 'left' || Notification.permission !== 'granted') return;
  e.waitUntil(new Promise(res => { done = res; timer = setTimeout(() => self.registration.showNotification('Reviens ! 🍪', { body: 'Ta fournée va s’arrêter.', icon: 'icon-192.png' }).then(res), 5000); }));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.matchAll({ type: 'window' }).then(l => l[0] ? l[0].focus() : clients.openWindow('./'))); });

// Notification envoyée par le serveur : on va chercher le texte dans la base
self.addEventListener('push', e => e.waitUntil((async () => {
  let msgs = [];
  try {
    const url = await (await (await caches.open('cf-me')).match('me')).text();
    msgs = await (await fetch(url, { cache: 'no-store' })).json() || [];
  } catch {}
  for (const body of msgs.length ? msgs : ['Du nouveau dans Cookie Focus']) await self.registration.showNotification('Cookie Focus 🍪', { body, tag: body, icon: 'icon-192.png' });
})()));
