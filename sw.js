// Service worker: guarda la app completa para que abra sin internet y recibe lo que
// otras apps comparten. La versión la calcula «npm run version-sw»: no editar a mano.
const VERSION = '7fd1ac7ab9';
const CACHE = `cuaderno-app-${VERSION}`;
const ARCHIVOS = [
  './',
  'estilos.css',
  'iconos/icono-192.png',
  'iconos/icono-512.png',
  'iconos/icono-adaptable-512.png',
  'iconos/icono.svg',
  'js/acciones.js',
  'js/actualizacion.js',
  'js/adjuntos.js',
  'js/almacen.js',
  'js/app.js',
  'js/avisos.js',
  'js/bd.js',
  'js/busqueda.js',
  'js/camino.js',
  'js/carpeta.js',
  'js/conectar.js',
  'js/copia.js',
  'js/dictado.js',
  'js/etiquetas.js',
  'js/exportar.js',
  'js/fechas.js',
  'js/fila.js',
  'js/grabadora.js',
  'js/h.js',
  'js/iconos.js',
  'js/lazos.js',
  'js/notas.js',
  'js/resaltar.js',
  'js/resumen.js',
  'js/seleccion.js',
  'js/tareas.js',
  'js/tema.js',
  'js/temas.js',
  'js/ui.js',
  'js/version.js',
  'js/vistas/domingo.js',
  'js/vistas/escribir.js',
  'js/vistas/importar.js',
  'js/vistas/mas.js',
  'js/vistas/nota.js',
  'js/vistas/notas.js',
  'js/vistas/ordenar.js',
  'js/vistas/temas.js',
  'js/voz.js',
  'js/whatsapp.js',
  'js/zip.js',
  'manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' evita guardar una copia vieja que tuviera el navegador.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Solo se borran versiones viejas de Cuaderno: en github.io hay otras apps.
    for (const k of await caches.keys()) if (k.startsWith('cuaderno-app-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'activar') self.skipWaiting(); });

/** Lo compartido se queda en el dispositivo: nunca llega al servidor. */
async function recibir(peticion) {
  const datos = await peticion.formData();
  await caches.delete('cuaderno-compartido');
  const caja = await caches.open('cuaderno-compartido');
  const texto = ['title', 'text', 'url'].map((k) => datos.get(k)).filter((t) => typeof t === 'string' && t.trim());
  const archivos = datos.getAll('archivos').filter((a) => a instanceof File && a.size);
  for (const [i, a] of archivos.entries()) {
    await caja.put(`archivo-${i}`, new Response(a, { headers: { 'Content-Type': a.type, 'X-Nombre': encodeURIComponent(a.name) } }));
  }
  // El título que WhatsApp añade a un chat exportado no es parte de una nota.
  if (texto.length && !archivos.some((a) => /\.(txt|zip)$/i.test(a.name))) await caja.put('texto', new Response([...new Set(texto)].join('\n')));
  return Response.redirect('./?compartido=1', 303);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (e.request.method === 'POST' && url.pathname.endsWith('/compartir')) { e.respondWith(recibir(e.request)); return; }
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const clave = e.request.mode === 'navigate' ? './' : e.request;
    return (await cache.match(clave, { ignoreSearch: true })) ?? fetch(e.request);
  })());
});
