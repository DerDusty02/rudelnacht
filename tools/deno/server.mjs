// Kleiner Testserver, nur auf diesem PC erreichbar.
// Start: deno run --allow-net --allow-read tools/deno/server.mjs [port]
const PORT = Number(Deno.args[0] ?? 8123);
const WURZEL = new URL('../../', import.meta.url);
const ARTEN = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', mp3: 'audio/mpeg',
};

async function antworte(request) {
  const pfad = decodeURIComponent(new URL(request.url).pathname);
  if (pfad.includes('..') || pfad.includes('\\')) return new Response('nein', { status: 400 });
  const datei = pfad.endsWith('/') ? `${pfad}index.html` : pfad;
  try {
    const inhalt = await Deno.readFile(new URL(`.${datei}`, WURZEL));
    return new Response(inhalt, { headers: { 'content-type': ARTEN[datei.split('.').pop()] ?? 'application/octet-stream', 'cache-control': 'no-store' } });
  } catch { return new Response('nicht gefunden', { status: 404 }); }
}

const lauscher = Deno.listen({ hostname: '127.0.0.1', port: PORT });
console.log(`Rudelnacht läuft auf http://localhost:${PORT}/`);
for await (const verbindung of lauscher) {
  (async () => {
    try { for await (const e of Deno.serveHttp(verbindung)) e.respondWith(antworte(e.request)).catch(() => {}); } catch { /* Verbindung zu */ }
  })();
}
