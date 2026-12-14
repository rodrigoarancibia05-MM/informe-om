/* Modo sin conexion del formulario (solo cuando se abre desde el enlace https).
   Red primero, con consulta barata (304 si no cambio) y espera maxima de 5 s;
   sin senal o red lenta: se usa la copia guardada en el telefono. */
const CACHE = 'informe-om-v1';
const BASE = new URL('./', self.location).href;
const INICIO = BASE + 'index.html';
const ARCHIVOS = [INICIO, BASE + 'manifest.webmanifest', BASE + 'icono-192.png', BASE + 'icono-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function conLimite(p, ms) {
  return new Promise((ok, mal) => { const t = setTimeout(() => mal(new Error('lento')), ms); p.then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); mal(e); }); });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(BASE)) return;
  const esPagina = req.mode === 'navigate' || req.url === BASE || req.url === INICIO;
  const clave = esPagina ? INICIO : req.url;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const red = fetch(esPagina ? INICIO : req, { cache: 'no-cache' }).then(r => {
      if (r && r.ok) { cache.put(clave, r.clone()); return r; }
      throw r;   // error del servidor: usar la copia guardada
    });
    try {
      return await conLimite(red, 5000);
    } catch (err) {
      const guardada = await cache.match(clave);
      if (guardada) { red.catch(() => {}); return guardada; }   // la descarga sigue y queda para la proxima vez
      return err instanceof Response ? err : Response.error();
    }
  })());
});
