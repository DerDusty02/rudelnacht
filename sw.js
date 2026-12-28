// Offline-Betrieb. Bei JEDER Änderung an der App die Version erhöhen,
// sonst behält das Handy die alte Fassung.
const VERSION = 'rudelnacht-1';

const DATEIEN = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/stil.css',
  'js/ablauf.js',
  'js/ansicht.js',
  'js/app.js',
  'js/bilder.js',
  'js/logik.js',
  'js/speicher.js',
  'js/texte.js',
  'js/ton.js',
  'js/vorbereitung.js',
  'bilder/symbol.svg',
  'bilder/symbol-192.png',
  'bilder/symbol-512.png',
  'audio/liste.json',
];

self.addEventListener('install', (ereignis) => {
  ereignis.waitUntil((async () => {
    const lager = await caches.open(VERSION);
    const frisch = (pfad) => new Request(pfad, { cache: 'reload' });
    await lager.addAll(DATEIEN.map(frisch));
    // Aufnahmen (Etappe 2) kommen dazu, sobald sie in der Liste stehen.
    const liste = await (await lager.match('audio/liste.json')).json();
    await lager.addAll(liste.map((name) => frisch(`audio/${name}.mp3`)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (ereignis) => {
  ereignis.waitUntil((async () => {
    // Nur eigene alte Fassungen löschen: Auf github.io teilen sich alle Projekte den Speicher.
    const namen = await caches.keys();
    await Promise.all(namen.filter((n) => n.startsWith('rudelnacht-') && n !== VERSION).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (ereignis) => {
  const { request } = ereignis;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  ereignis.respondWith((async () => {
    const lager = await caches.open(VERSION);
    const treffer = await lager.match(request, { ignoreSearch: request.mode === 'navigate' });
    return treffer ?? fetch(request);
  })());
});
