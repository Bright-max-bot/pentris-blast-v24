'use strict';
// Pentris Blast service worker: lets the game open offline. Bump CACHE when this file's strategy changes.
// - the page itself: network first (so a new deploy shows up on the next visit), cached copy when offline
// - icons and manifest: cache first
// - /api/*, /version.json (update check) and Vercel Analytics are never cached or intercepted, so online versus and stats behave as before
const CACHE = 'pentris-blast-pwa-4';
const PRECACHE = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/_vercel/') || u.pathname === '/version.json' || u.pathname === '/ads-config.js' || u.pathname === '/event-config.js' || u.pathname.startsWith('/.well-known/')) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('/', copy)); } return res; }).catch(() => caches.match('/')));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; })));
});
