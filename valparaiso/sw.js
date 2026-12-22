/* Modo sin conexion del formulario (solo cuando se abre desde el enlace https).
   Red primero, con consulta barata (304 si no cambio) y espera maxima de 5 s;
   sin senal o red lenta: se usa la copia guardada en el telefono.
   Cada zona tiene su carpeta (informe-om/<zona>/) con su propio service worker y su propia copia:
   este solo atiende los archivos de SU carpeta, no los de las subcarpetas de otras zonas. */
const BASE = new URL('./', self.location).href;
const CACHE = 'informe-om|' + BASE + '|v1';
const INICIO = BASE + 'index.html';
const ARCHIVOS = [INICIO, BASE + 'manifest.webmanifest', BASE + 'icono-192.png', BASE + 'icono-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // borra solo copias antiguas de esta misma carpeta (y la de la version anterior a las zonas)
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && (k === 'informe-om-v1' || k.startsWith('informe-om|' + BASE + '|'))).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function conLimite(p, ms) {
  return new Promise((ok, mal) => { const t = setTimeout(() => mal(new Error('lento')), ms); p.then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); mal(e); }); });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(BASE)) return;
  const resto = req.url.slice(BASE.length).split(/[?#]/)[0];
  if (resto.includes('/')) return;   // subcarpeta (otra zona): la atiende su propio service worker o la red
  const esPagina = req.mode === 'navigate' || resto === '' || resto === 'index.html';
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
