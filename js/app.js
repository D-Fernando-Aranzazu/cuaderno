// Arranque y navegación. Las rutas van después de # para que funcionen en
// GitHub Pages y para que el botón «atrás» de Android haga lo que se espera.
import * as almacen from './almacen.js';
import * as escribir from './vistas/escribir.js';
import { archivosDe, tipoArchivo, verAdjuntos } from './adjuntos.js';
import { iniciarCarpeta } from './carpeta.js';
import { avisar, usarAdjuntos } from './ui.js';
import { vistaNotas } from './vistas/notas.js';
import { vistaNota } from './vistas/nota.js';
import { vistaDomingo } from './vistas/domingo.js';
import { vistaOrdenar } from './vistas/ordenar.js';
import { recibirArchivo, vistaImportar } from './vistas/importar.js';
import { vistaExportar, vistaMas, vistaPapelera } from './vistas/mas.js';

const VISTAS = {
  notas: vistaNotas, nota: vistaNota, domingo: vistaDomingo, ordenar: vistaOrdenar,
  importar: vistaImportar, exportar: vistaExportar, papelera: vistaPapelera, mas: vistaMas,
};
// Qué sección se marca abajo cuando se está en una pantalla interior.
const SECCION = { nota: 'notas', ordenar: 'mas', importar: 'mas', exportar: 'mas', papelera: 'mas' };

const capa = document.getElementById('vista');
let activa = {}; // { pintar, cerrar, adjuntar } de la vista abierta
let ruta = '';
let primera = true;

function pintarAviso() {
  document.getElementById('aviso-domingo').hidden = !escribir.semanaPendiente();
}

function navegar() {
  activa.cerrar?.();
  const [camino, consulta] = location.hash.replace(/^#\/?/, '').split('?');
  const [nombre, id] = camino.split('/');
  ruta = Object.hasOwn(VISTAS, nombre) ? nombre : '';
  document.getElementById('escribir').hidden = ruta !== '';
  capa.hidden = ruta === '';
  activa = {};
  if (ruta) {
    capa.replaceChildren();
    activa = VISTAS[ruta](capa, new URLSearchParams(consulta ?? ''), id && decodeURIComponent(id));
    if (!primera) capa.focus({ preventScroll: true });
  } else {
    escribir.pintar();
    escribir.enfocar();
  }
  const seccion = SECCION[ruta] ?? ruta;
  document.querySelectorAll('#navegacion a').forEach((a) => {
    if (a.dataset.ruta === seccion) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  pintarAviso();
  scrollTo(0, 0);
  primera = false;
}

function repintar() {
  if (ruta) activa.pintar?.(); else escribir.pintar();
  pintarAviso();
}

/** Recoge lo que dejó el service worker cuando otra app compartió algo con Cuaderno. */
async function recogerCompartido() {
  // El buzón se vacía al terminar de leerlo o, si era un chat, en el siguiente arranque.
  if (!new URLSearchParams(location.search).has('compartido')) { await caches.delete('cuaderno-compartido'); return; }
  history.replaceState(null, '', location.pathname);
  const caja = await caches.open('cuaderno-compartido');
  const texto = await caja.match('texto');
  const archivos = [];
  for (let i = 0; ; i++) {
    const r = await caja.match(`archivo-${i}`);
    if (!r) break;
    archivos.push(new File([await r.blob()], decodeURIComponent(r.headers.get('X-Nombre')), { type: r.headers.get('Content-Type') ?? '' }));
  }
  if (texto) escribir.recibirTexto(await texto.text());
  // Un .txt o .zip es un chat exportado; las fotos y audios sueltos van al borrador.
  if (archivos.some((a) => /\.(txt|zip)$/i.test(a.name) || /^text\/|zip/.test(a.type))) {
    recibirArchivo(archivos);
    history.replaceState(null, '', '#/importar');
    return;
  }
  escribir.adjuntar(archivos.filter(tipoArchivo)).then(() => caches.delete('cuaderno-compartido'));
}

async function registrarServicio() {
  if (!('serviceWorker' in navigator)) return;
  const registro = await navigator.serviceWorker.register('sw.js');
  let recargar = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recargar) location.reload(); });
  const ofrecer = (nuevo) => avisar('Hay una versión nueva', {
    texto: 'Actualizar', accion: () => { recargar = true; nuevo.postMessage('activar'); },
  }, 0);
  if (registro.waiting && navigator.serviceWorker.controller) ofrecer(registro.waiting);
  registro.addEventListener('updatefound', () => {
    const nuevo = registro.installing;
    nuevo?.addEventListener('statechange', () => {
      if (nuevo.state === 'installed' && navigator.serviceWorker.controller) ofrecer(nuevo);
    });
  });
}

/** Pegar o soltar una foto funciona en cualquier pantalla: va a la nota abierta o al borrador. */
function recibirArchivos(evento, datos) {
  const archivos = archivosDe(datos);
  if (!archivos.length || ruta === 'importar' || ruta === 'exportar') return;
  evento.preventDefault();
  if (activa.adjuntar) { activa.adjuntar(archivos); return; }
  if (ruta) location.hash = '#/';
  escribir.adjuntar(archivos);
}
document.addEventListener('paste', (e) => recibirArchivos(e, e.clipboardData));
document.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files') && !e.target.closest?.('input[type=file]')) e.preventDefault(); });
document.addEventListener('drop', (e) => { recibirArchivos(e, e.dataTransfer); if (e.dataTransfer?.files.length && !e.target.closest?.('input[type=file]')) e.preventDefault(); });

document.addEventListener('keydown', (e) => {
  const escribiendo = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (escribiendo || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.key === 'n') { e.preventDefault(); location.hash = '#/'; escribir.enfocar(); }
  if (e.key === '/') {
    e.preventDefault();
    if (ruta !== 'notas') { location.hash = '#/notas'; addEventListener('hashchange', () => document.getElementById('buscar')?.focus(), { once: true }); }
    document.getElementById('buscar')?.focus();
  }
});
document.getElementById('navegacion').addEventListener('click', (e) => {
  // Tocar la sección en la que ya se está vuelve arriba (y, en Escribir, al campo).
  const a = e.target.closest('a');
  if (a && a.getAttribute('href') === (location.hash || '#/')) { scrollTo({ top: 0 }); if (!ruta) escribir.enfocar(); }
});
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => window.aplicarTema(almacen.ajustes.leer('tema', 'oscuro')));

// Android deja la app viva durante días: al volver, se refresca el día y la nota que reaparece.
let visto = new Date().toDateString();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (visto !== new Date().toDateString()) { visto = new Date().toDateString(); repintar(); }
  if (!ruta) escribir.enfocar();
});

usarAdjuntos(verAdjuntos);
escribir.iniciar(); // el borrador vuelve incluso si la base de datos fallara
try {
  await almacen.cargar();
  await recogerCompartido().catch((e) => { console.error(e); avisar('No se pudo leer lo compartido. Intenta de nuevo.'); });
  almacen.alCambiar(repintar);
  addEventListener('hashchange', navegar);
  navegar();
  iniciarCarpeta(repintar).catch((e) => console.warn('Copia en carpeta:', e));
  // Acceso directo «Nota de voz»: abre grabando.
  if (new URLSearchParams(location.search).has('grabar')) {
    history.replaceState(null, '', location.pathname);
    escribir.alternarGrabacion();
  }
  setTimeout(() => almacen.limpiarSueltos().catch(console.error), 5000);
} catch (e) {
  console.error(e);
  avisar('No se pudieron abrir tus notas. Cierra otras ventanas de Cuaderno y vuelve a entrar.', { texto: 'Reintentar', accion: () => location.reload() }, 0);
}
registrarServicio().catch((e) => console.warn('Sin modo sin conexión:', e));
