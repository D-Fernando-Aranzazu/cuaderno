// Arranque y navegación. Las rutas van después de # para que funcionen en
// GitHub Pages y para que el botón «atrás» de Android haga lo que se espera.
import * as almacen from './almacen.js';
import * as escribir from './vistas/escribir.js';
import { actualizar, registrarServicio } from './actualizacion.js';
import { archivosDe, tipoArchivo } from './adjuntos.js';
import { avisar, confirmar, motivo, soltarAviso } from './avisos.js';
import { iniciarCarpeta } from './carpeta.js';
import { h } from './h.js';
import { crearNota } from './notas.js';
import { vistaNotas } from './vistas/notas.js';
import { vistaNota } from './vistas/nota.js';
import { vistaTemas } from './vistas/temas.js';
import { vistaDomingo } from './vistas/domingo.js';
import { vistaOrdenar } from './vistas/ordenar.js';
import { recibirArchivo, vistaImportar } from './vistas/importar.js';
import { vistaExportar, vistaMas, vistaPapelera } from './vistas/mas.js';

const VISTAS = {
  notas: vistaNotas, nota: vistaNota, temas: vistaTemas, domingo: vistaDomingo, ordenar: vistaOrdenar,
  importar: vistaImportar, exportar: vistaExportar, papelera: vistaPapelera, mas: vistaMas,
};
// Qué sección se marca abajo cuando se está en una pantalla interior.
const SECCION = { nota: 'notas', temas: 'notas', ordenar: 'mas', importar: 'mas', exportar: 'mas', papelera: 'mas' };

const capa = document.getElementById('vista');
let activa = {}; // { pintar, cerrar, adjuntar, lugar, pausar, alCarpeta } de la vista abierta
let ruta = '';
let direccion = '';
let primera = true;
// La lista de Notas queda debajo, escondida, mientras se lee una de sus notas: al volver está igual.
let guardada = null; // { direccion, hoja, vista }
let hoja = null; // el contenido de la pantalla actual

function pintarAviso() {
  document.getElementById('aviso-domingo').hidden = !escribir.semanaPendiente();
}

function soltarGuardada() {
  guardada?.vista.cerrar?.();
  guardada?.hoja.remove();
  guardada = null;
}

function mostrar(nueva) {
  if (hoja && hoja !== guardada?.hoja) hoja.remove();
  hoja = nueva;
  hoja.hidden = false;
  if (!hoja.isConnected) capa.append(hoja);
}

function navegar() {
  const [camino, consulta] = location.hash.replace(/^#\/?/, '').split('?');
  const [nombre, id] = camino.split('/');
  const nueva = Object.hasOwn(VISTAS, nombre) ? nombre : '';
  const lugar = history.state?.lugar;

  if (ruta === 'notas' && nueva === 'nota' && activa.pausar) {
    activa.pausar();
    guardada = { direccion, hoja, vista: activa };
    hoja.hidden = true;
  } else activa.cerrar?.();

  ruta = nueva;
  direccion = location.hash;
  // En la hoja de estilos: en Escribir los avisos salen arriba, lejos de Guardar.
  document.body.dataset.ruta = ruta || 'escribir';
  if (ruta) document.body.style.removeProperty('--aviso');
  document.getElementById('escribir').hidden = ruta !== '';
  capa.hidden = ruta === '';
  activa = {};
  if (!almacen.listo() && ruta) {
    mostrar(h('div', { class: 'vista' }, h('p', { class: 'abriendo', role: 'status' }, h('span', { class: 'girando' }), 'Abriendo tus notas')));
  } else if (ruta === 'notas' && guardada && lugar && guardada.direccion === direccion) {
    const { hoja: laLista, vista } = guardada;
    mostrar(laLista);
    activa = vista;
    guardada = null;
    activa.pintar();
  } else if (ruta) {
    if (ruta !== 'nota') soltarGuardada();
    mostrar(h('div', { class: 'vista' }));
    activa = VISTAS[ruta](hoja, new URLSearchParams(consulta ?? ''), id && decodeURIComponent(id), { hayLista: Boolean(guardada) });
    if (!primera) capa.focus({ preventScroll: true });
  } else {
    soltarGuardada();
    hoja?.remove();
    escribir.pintar();
    escribir.enfocar();
  }
  const seccion = SECCION[ruta] ?? ruta;
  document.querySelectorAll('#navegacion a').forEach((a) => {
    if (a.dataset.ruta === seccion) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (almacen.listo()) pintarAviso();
  if (activa.lugar && lugar) activa.lugar(lugar); else scrollTo(0, history.state?.y ?? 0);
  primera = false;
}

function repintar(cambio) {
  if (cambio?.nuevoDia) guardada?.vista.pintar(cambio);
  if (ruta) activa.pintar?.(cambio); else escribir.pintar();
  pintarAviso();
}

// El atrás de Android cierra también lo que haya encima, si el navegador no lo hizo ya.
addEventListener('popstate', () => {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  document.querySelectorAll('.menu-corto').forEach((m) => m.hidePopover());
});

// El lugar de cada pantalla se anota en su paso del historial, para volver a él.
history.scrollRestoration = 'manual';
document.addEventListener('click', (e) => {
  if (ruta !== 'notas' && e.target.closest?.('a[href^="#/"]')) history.replaceState({ ...history.state, y: Math.round(scrollY) }, '');
}, true);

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

// Android deja la app viva durante días y puede congelarla: al volver se relee el disco, por si
// cambió en otra ventana, y se refrescan el día y la nota que reaparece.
let visto = new Date().toDateString();
let oculta = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { oculta = Date.now(); return; }
  if (almacen.listo() && Date.now() - oculta > 10000) almacen.cargar().catch((e) => console.warn('Al volver:', e));
  if (visto !== new Date().toDateString()) { visto = new Date().toDateString(); repintar({ ids: null, nuevoDia: true }); }
  if (!ruta) escribir.enfocar();
});

/** Lo que se estaba editando en una nota cuando la app se cerró, si no alcanzó a guardarse. */
async function recuperarEdiciones() {
  const pendientes = Object.entries(almacen.ediciones.leer());
  let cuantas = 0;
  for (const [id, { texto, base }] of pendientes) {
    const n = almacen.obtener(id);
    const limpio = String(texto ?? '').trim();
    if (n && limpio && limpio !== n.texto.trim()) {
      // Si la nota cambió después por otro lado, no se pisa: lo recuperado queda como otra nota.
      if (n.modificada <= base) await almacen.cambiar(id, { texto: limpio });
      else await almacen.guardar(crearNota(limpio, { continua: id, estado: n.estado }));
      cuantas += 1;
    }
    almacen.ediciones.poner(id, null);
  }
  if (cuantas) confirmar(cuantas === 1 ? 'Se guardó una edición que había quedado a medias' : `Se guardaron ${cuantas} ediciones que habían quedado a medias`);
}

/** Abre las notas. Mientras tanto ya se puede escribir y guardar; si tarda, lo dice. */
async function abrirNotas() {
  const lento = setTimeout(() => avisar('Abrir tus notas está tardando. Ya puedes escribir.', null, 0, { tipo: 'espera' }), 3000);
  try {
    await almacen.cargar();
  } catch (e) {
    console.error(e);
    avisar(`No se pudieron abrir tus notas. ${motivo(e)} Siguen en el celular.`, { texto: 'Reintentar', accion: () => abrirNotas() }, 0, { tipo: 'error' });
    return;
  } finally { clearTimeout(lento); }
  if (document.querySelector('#mensaje .espera')) avisar('Listo: tus notas están abiertas', null, 2500, { tipo: 'listo' });
  escribir.revisarBorrador();
  await recogerCompartido().catch((e) => { console.error(e); avisar('No se pudo leer lo compartido. Intenta de nuevo.'); });
  navegar();
  document.body.dataset.listo = '1';
  recuperarEdiciones().catch((e) => console.warn('Ediciones a medias:', e));
  iniciarCarpeta(() => { if (ruta) activa.alCarpeta?.(); else escribir.pintarAvisoCopia(); }).catch((e) => console.warn('Copia en carpeta:', e));
  // Acceso directo «Nota de voz»: abre grabando.
  if (new URLSearchParams(location.search).has('grabar')) {
    history.replaceState(null, '', location.pathname);
    escribir.alternarGrabacion();
  }
  setTimeout(() => almacen.limpiarSueltos().catch(console.error), 5000);
}

escribir.iniciar(); // el borrador vuelve incluso si la base de datos fallara
almacen.alCambiar((cambio) => { if (document.body.dataset.listo) repintar(cambio); });
addEventListener('hashchange', () => { soltarAviso(); navegar(); });
navegar();
abrirNotas();
registrarServicio(() => {
  avisar('Hay una versión nueva', { texto: 'Actualizar', accion: actualizar }, 12000);
  if (ruta) activa.alActualizar?.();
}).catch((e) => console.warn('Sin modo sin conexión:', e));
