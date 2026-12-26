// Copia de salida en una carpeta elegida, por ejemplo una que Syncthing lleva al computador.
// Solo escribe: nunca lee de ahí hacia el cuaderno ni borra nada de la carpeta.
// Avisa solo de su propio estado; no hace redibujar las notas.
// En Android el permiso puede perderse al reiniciar la app; entonces basta un toque.
import * as almacen from './almacen.js';
import { ajustes } from './almacen.js';
import { aJSON, nombreAdjunto } from './exportar.js';
import { claveDia, hora } from './fechas.js';

export const ARCHIVO = 'cuaderno-copia.json';
export const FOTOS = 'cuaderno-archivos';
export const puedeCarpeta = 'showDirectoryPicker' in globalThis;

let carpeta = null; // { directorio, dispositivo }
let permiso = false;
let error = '';
let reloj;
let version = 0; // sube con cada cambio, para notar los que llegan mientras se copia
let alEstado = () => {};
let copiadas = null; // nombres de fotos y audios que ya están en la carpeta

// Base aparte: la de las notas no se toca para esto.
function tienda(modo, accion) {
  return new Promise((si, no) => {
    const p = indexedDB.open('cuaderno-carpeta', 1);
    p.onupgradeneeded = () => p.result.createObjectStore('datos');
    p.onerror = () => no(p.error);
    p.onsuccess = () => {
      const t = p.result.transaction('datos', modo);
      const pedido = accion(t.objectStore('datos'));
      t.oncomplete = () => { p.result.close(); si(pedido.result); };
      t.onabort = () => { p.result.close(); no(t.error); };
    };
  });
}

export const estado = () => ({
  activa: Boolean(carpeta), nombre: carpeta?.directorio.name ?? '', permiso, error,
  pendiente: Boolean(carpeta) && ajustes.leer('carpeta-pendiente') !== null,
  ultima: Number(ajustes.leer('carpeta-ultima', 0)),
});

async function escribirArchivo(directorio, nombre, contenido) {
  const blob = new Blob([contenido]);
  const archivo = await directorio.getFileHandle(nombre, { create: true });
  const salida = await archivo.createWritable();
  try { await salida.write(blob); await salida.close(); } catch (e) { await salida.abort().catch(() => {}); throw e; }
  // Se comprueba lo escrito: una copia cortada no cuenta como copia.
  if ((await archivo.getFile()).size !== blob.size) throw new Error('La copia quedó incompleta. Se intentará otra vez.');
}

async function leerActual(directorio) {
  try { return await (await (await directorio.getFileHandle(ARCHIVO)).getFile()).text(); } catch (e) {
    if (e.name === 'NotFoundError') return '';
    throw e;
  }
}
const autor = (texto) => { try { return JSON.parse(texto).dispositivo ?? 'desconocido'; } catch { return null; } };

async function copiarFotos(directorio, notas) {
  const fichas = new Map(notas.flatMap((n) => n.adjuntos).map((a) => [nombreAdjunto(a), a]));
  if (!fichas.size) return;
  const destino = await directorio.getDirectoryHandle(FOTOS, { create: true });
  if (!copiadas) {
    copiadas = new Set();
    for await (const nombre of destino.keys()) copiadas.add(nombre);
    copiadas.delete(ajustes.leer('carpeta-a-medias')); // la app se cerró mientras la escribía
  }
  for (const [nombre, ficha] of fichas) {
    if (copiadas.has(nombre)) continue;
    const a = await almacen.leerArchivo(ficha.id);
    if (!a) continue;
    ajustes.poner('carpeta-a-medias', nombre);
    await escribirArchivo(destino, nombre, a.blob);
    copiadas.add(nombre);
    ajustes.poner('carpeta-a-medias', null);
  }
}

async function copiar() {
  if (!carpeta) return;
  const { directorio, dispositivo } = carpeta;
  const inicio = version;
  const quien = autor(await leerActual(directorio));
  if (quien && quien !== dispositivo) throw new Error('En esa carpeta ya hay una copia de otro dispositivo. Elige una carpeta distinta.');
  const notas = almacen.todas();
  await escribirArchivo(directorio, ARCHIVO, aJSON(notas.map((n) => ({ fecha: `${claveDia(n.creada)} ${hora(n.creada)}`, ...n })), new Date(), {
    dispositivo, nota: `Copia de la app Cuaderno. Las fotos y audios están en la carpeta ${FOTOS}, con el nombre cuaderno-ID.`,
  }));
  await copiarFotos(directorio, notas);
  if (version === inicio) ajustes.poner('carpeta-pendiente', null);
  const ahora = String(Date.now());
  ajustes.poner('carpeta-ultima', ahora);
  ajustes.poner('copia', ahora);
}

/** Copia si hay permiso. Nunca lanza: el resultado queda en estado(). */
export async function copiarAhora() {
  clearTimeout(reloj);
  if (!carpeta || !permiso) return false;
  try {
    // De a una, aunque haya dos ventanas abiertas.
    await (navigator.locks ? navigator.locks.request('cuaderno-carpeta', copiar) : copiar());
    error = '';
  } catch (e) {
    console.warn('Copia en carpeta:', e);
    copiadas = null;
    if (e.name === 'NotAllowedError') permiso = false;
    error = { NotAllowedError: '', NotFoundError: 'No encuentro la carpeta. Elígela otra vez.', QuotaExceededError: 'No queda espacio en el dispositivo.' }[e.name] ?? (e.message || 'No se pudo escribir en la carpeta.');
  }
  alEstado();
  return !error && permiso;
}

/** Pide el permiso de nuevo (necesita un toque) y copia. */
export async function reactivar() {
  permiso = await carpeta.directorio.requestPermission({ mode: 'readwrite' }) === 'granted';
  if (!permiso) throw new Error('Sin permiso no se puede copiar. Toca otra vez y elige Permitir, o cambia la carpeta en Más, Exportar y copias.');
  return copiarAhora();
}

/** Abre el selector. Devuelve null si se canceló. */
export async function elegir() {
  let directorio;
  try { directorio = await showDirectoryPicker({ id: 'cuaderno', mode: 'readwrite' }); } catch (e) {
    if (e.name === 'AbortError') return null;
    throw e;
  }
  const esBoveda = await directorio.getDirectoryHandle('.obsidian').then(() => true, () => false);
  if (esBoveda) throw new Error('Esa carpeta es una bóveda de Obsidian. Elige o crea otra para las copias.');
  const dispositivo = carpeta?.dispositivo ?? crypto.randomUUID();
  // Una copia de otro dispositivo o de una instalación anterior se conserva con otro nombre.
  const previa = await leerActual(directorio);
  if (previa && autor(previa) !== dispositivo) {
    await escribirArchivo(directorio, `cuaderno-copia-anterior-${Date.now()}.json`, previa);
    await escribirArchivo(directorio, ARCHIVO, '');
  }
  const nueva = { directorio, dispositivo };
  await tienda('readwrite', (t) => t.put(nueva, 'carpeta'));
  carpeta = nueva;
  permiso = true;
  copiadas = null;
  ajustes.poner('carpeta-pendiente', '1');
  return copiarAhora();
}

/** Deja de copiar. Lo que ya está en la carpeta se queda ahí. */
export async function soltar() {
  clearTimeout(reloj);
  await tienda('readwrite', (t) => t.delete('carpeta'));
  carpeta = null;
  permiso = false;
  error = '';
  for (const a of ['carpeta-pendiente', 'carpeta-ultima', 'carpeta-a-medias']) ajustes.poner(a, null);
  alEstado();
}

export async function iniciarCarpeta(avisarCambio) {
  alEstado = avisarCambio;
  if (!puedeCarpeta) return;
  almacen.alCambiar(() => {
    version += 1;
    ajustes.poner('carpeta-pendiente', '1'); // también si la carpeta aún no terminó de cargar
    if (!carpeta) return;
    clearTimeout(reloj);
    if (!permiso) { alEstado(); return; } // muestra el botón para ponerla al día
    // Se espera a una pausa: copiar mil notas en medio de varios toques los haría lentos.
    reloj = setTimeout(copiarAhora, 6000);
  });
  // Al salir de la app se copia de una vez, sin esperar.
  document.addEventListener('visibilitychange', () => { if (document.hidden && estado().pendiente) copiarAhora(); });
  carpeta = await tienda('readonly', (t) => t.get('carpeta')) ?? null;
  if (!carpeta) return;
  permiso = await carpeta.directorio.queryPermission({ mode: 'readwrite' }) === 'granted';
  if (estado().pendiente && permiso) await copiarAhora(); else alEstado();
}
