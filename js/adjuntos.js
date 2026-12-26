// Fotos y notas de voz. Todo se queda en el dispositivo.
import * as almacen from './almacen.js';
import { nombreAdjunto } from './exportar.js';
import { icono } from './iconos.js';
import { avisar, intentar } from './avisos.js';
import { h } from './h.js';
import { descargar } from './ui.js';

const LADO_MAXIMO = 2400; // se lee bien una captura de pantalla o una hoja
const LADO_MINI = 480;

export const tipoArchivo = (f) => {
  const t = `${f.type} ${f.name ?? ''}`;
  if (/^image\/|\.(jpe?g|png|webp|gif)$/i.test(t)) return 'imagen';
  if (/^audio\/|\.(opus|ogg|m4a|mp3|aac|wav)$/i.test(t)) return 'audio';
  return null;
};

const nuevoId = () => `${Date.now().toString(36)}-${crypto.randomUUID()}`;

async function reducir(mapa, lado, calidad) {
  const escala = Math.min(1, lado / Math.max(mapa.width, mapa.height));
  const lienzo = h('canvas');
  lienzo.width = Math.max(1, Math.round(mapa.width * escala));
  lienzo.height = Math.max(1, Math.round(mapa.height * escala));
  const pincel = lienzo.getContext('2d');
  pincel.imageSmoothingQuality = 'high';
  pincel.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
  const blob = await new Promise((r) => lienzo.toBlob(r, 'image/webp', calidad));
  if (!blob) throw new Error('No hay memoria para procesar esa foto. Prueba con una más pequeña.');
  return { blob, ancho: lienzo.width, alto: lienzo.height };
}

/**
 * Prepara una foto: la reduce y crea una miniatura. Al volver a dibujarla se pierden
 * los datos ocultos del original, como el lugar donde se tomó. Las que vienen de un chat
 * de WhatsApp (`comprimida`) ya están reducidas: se conservan sin perder más calidad.
 */
async function prepararImagen(archivo, comprimida) {
  let mapa;
  try { mapa = await createImageBitmap(archivo); } catch { throw new Error('No puedo leer esa imagen. Prueba con JPG, PNG o WebP.'); }
  try {
    const animada = /gif/i.test(`${archivo.type} ${archivo.name ?? ''}`);
    const jpeg = comprimida && /\.jpe?g$/i.test(archivo.name ?? '') && Math.max(mapa.width, mapa.height) <= LADO_MAXIMO;
    const grande = animada || jpeg
      ? { blob: new Blob([await archivo.arrayBuffer()], { type: animada ? 'image/gif' : 'image/jpeg' }), ancho: mapa.width, alto: mapa.height }
      : await reducir(mapa, LADO_MAXIMO, 0.86);
    const mini = await reducir(mapa, LADO_MINI, 0.75);
    const id = nuevoId();
    return {
      ficha: { id, tipo: 'imagen', mime: grande.blob.type, ancho: grande.ancho, alto: grande.alto },
      registro: { id, blob: grande.blob, mini: mini.blob },
    };
  } finally { mapa.close(); }
}

/** Rehace el registro de un archivo que viene de una copia, con su miniatura. */
export async function registroDe(ficha, contenido) {
  const blob = new Blob([contenido], { type: ficha.mime });
  if (ficha.tipo !== 'imagen') return { id: ficha.id, blob };
  try {
    const mapa = await createImageBitmap(blob);
    const mini = await reducir(mapa, LADO_MINI, 0.75);
    mapa.close();
    return { id: ficha.id, blob, mini: mini.blob };
  } catch { return { id: ficha.id, blob }; }
}

const MIME_AUDIO = { opus: 'audio/ogg', ogg: 'audio/ogg', m4a: 'audio/mp4', mp4: 'audio/mp4', mp3: 'audio/mpeg', mpeg: 'audio/mpeg', aac: 'audio/aac', wav: 'audio/wav', webm: 'audio/webm' };
function prepararAudio(archivo) {
  const extension = /\.(\w+)$/.exec(archivo.name ?? '')?.[1]?.toLowerCase();
  const declarado = /^audio\/(?:x-)?([\w]+)/.exec(archivo.type)?.[1];
  const mime = MIME_AUDIO[extension] ?? MIME_AUDIO[declarado];
  if (!mime) throw new Error('No reconozco ese formato de audio.');
  const id = nuevoId();
  return {
    ficha: { id, tipo: 'audio', mime, ...(archivo.duracion ? { duracion: archivo.duracion } : {}) },
    registro: { id, blob: new Blob([archivo], { type: mime }) },
  };
}

/** Prepara un archivo sin guardarlo todavía: { ficha, registro }, o null si no es foto ni audio. */
export async function preparar(archivo, { comprimida = false } = {}) {
  const tipo = tipoArchivo(archivo);
  if (tipo === 'imagen') return prepararImagen(archivo, comprimida);
  return tipo === 'audio' ? prepararAudio(archivo) : null;
}

/** Guarda varios archivos, uno por uno para no agotar la memoria. Devuelve sus fichas. */
export async function guardarArchivos(archivos) {
  const fichas = [];
  for (const a of archivos) {
    const listo = await preparar(a);
    if (!listo) { avisar('Por ahora solo se pueden adjuntar fotos y audios.'); continue; }
    await almacen.guardarArchivos([listo.registro]);
    fichas.push(listo.ficha);
  }
  if (fichas.length) navigator.storage?.persist?.().catch(() => {});
  return fichas;
}

/** Fotos y audios que vienen en un «pegar» o «soltar». */
export const archivosDe = (datos) => [...(datos?.files ?? [])].filter(tipoArchivo);

/** Lee el portapapeles con un botón: { archivos, texto }. */
export async function leerPortapapeles() {
  if (!navigator.clipboard?.read) throw new Error('Este navegador no deja leer el portapapeles. Mantén presionado el campo y elige Pegar.');
  let elementos;
  try { elementos = await navigator.clipboard.read(); } catch {
    throw new Error('No pude leer el portapapeles. Si Chrome pide permiso, acéptalo.');
  }
  const archivos = [];
  let texto = '';
  for (const e of elementos) {
    const imagen = e.types.find((t) => t.startsWith('image/'));
    if (imagen) archivos.push(await e.getType(imagen));
    else if (e.types.includes('text/plain')) texto += await (await e.getType('text/plain')).text();
  }
  return { archivos, texto };
}

// Las miniaturas se recuerdan para que las listas no parpadeen al redibujarse.
const minis = new Map();
async function direccionMini(id) {
  if (!minis.has(id)) {
    const a = await almacen.leerArchivo(id);
    if (!a) return null;
    minis.set(id, URL.createObjectURL(a.mini ?? a.blob));
  }
  return minis.get(id);
}

export function miniatura(ficha) {
  const img = h('img', { alt: 'Foto', width: ficha.ancho, height: ficha.alto, decoding: 'async' });
  if (minis.has(ficha.id)) img.src = minis.get(ficha.id);
  else {
    direccionMini(ficha.id).then((url) => {
      if (url) img.src = url;
      else img.replaceWith(h('span', { class: 'falta' }, 'Esta foto no venía en la copia'));
    }).catch(console.error);
  }
  return img;
}

/** Fotos a pantalla completa. Si la nota tiene varias, se pasa de una a otra deslizando. */
export const verFoto = intentar(async (ficha, fichas = [ficha]) => {
  if (!await almacen.leerArchivo(ficha.id)) { avisar('Esta foto no está en el dispositivo. Restaura una copia completa.'); return; }
  let actual = fichas.indexOf(ficha);
  const urls = [];
  const cuenta = h('span', { role: 'status' });
  const hojas = fichas.map(() => h('div', { onclick: () => d.close() }));
  const carrete = h('div', { class: 'carrete', tabindex: '0' }, hojas);
  // Cada foto grande se carga al acercarse, para no llenar la memoria.
  const cargarFoto = async (i) => {
    if (!hojas[i] || urls[i]) return;
    urls[i] = 'pedida';
    const a = await almacen.leerArchivo(fichas[i].id);
    if (!d.isConnected) return;
    if (!a) { hojas[i].append(h('span', { class: 'falta' }, 'Esta foto no venía en la copia')); return; }
    urls[i] = URL.createObjectURL(a.blob);
    hojas[i].append(h('img', { src: urls[i], alt: 'Foto a tamaño completo' }));
  };
  const mostrar = (i) => {
    actual = i;
    cuenta.hidden = fichas.length < 2;
    cuenta.textContent = fichas.length > 1 ? `${i + 1} de ${fichas.length}` : '';
    [i, i + 1, i - 1].forEach((x) => cargarFoto(x).catch(console.error));
  };
  carrete.addEventListener('scroll', () => {
    const i = Math.round(carrete.scrollLeft / carrete.clientWidth);
    if (i !== actual && fichas[i]) mostrar(i);
  });
  const d = h('dialog', { class: 'visor', 'aria-label': 'Foto' }, carrete,
    h('div', { class: 'acciones' },
      h('button', { type: 'button', class: 'boton', onclick: () => d.close() }, 'Cerrar'), cuenta,
      h('button', { type: 'button', class: 'boton', onclick: () => compartir({ texto: '', adjuntos: [fichas[actual]] }) }, 'Enviar'),
      h('button', { type: 'button', class: 'boton', onclick: intentar(async () => {
        const a = await almacen.leerArchivo(fichas[actual].id);
        if (a) descargar(nombreAdjunto(fichas[actual]), a.blob, a.blob.type);
      }) }, 'Descargar')));
  d.addEventListener('close', () => { d.remove(); urls.forEach((u) => u.startsWith('blob:') && URL.revokeObjectURL(u)); });
  document.body.append(d);
  d.showModal();
  carrete.scrollLeft = actual * carrete.clientWidth;
  mostrar(actual);
});

export const minutos = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const audios = new Map(); // id -> dirección, para no crear una nueva al redibujar
const RITMOS = [1, 1.5, 2];
let sonando = null; // solo suena un audio a la vez

function reproductor(ficha) {
  const audio = h('audio', { preload: 'none' });
  let desde = 0; // adonde se movió la barra antes de conocer la duración
  const largo = () => (Number.isFinite(audio.duration) ? audio.duration : ficha.duracion ?? 0);
  const boton = h('button', { type: 'button', class: 'sonar', onclick: intentar(async () => {
    if (!audio.paused) { audio.pause(); return; }
    try { await audio.play(); } catch (e) { if (e.name !== 'AbortError') throw new Error('No pude reproducir este audio.'); }
  }) });
  const barra = h('input', { type: 'range', min: 0, step: 'any', 'aria-label': 'Avance del audio', oninput: () => { desde = Number(barra.value); audio.currentTime = desde; } });
  const tiempo = h('span', { class: 'tiempo' });
  const ritmo = h('button', { type: 'button', class: 'ritmo', onclick: () => {
    const r = RITMOS[(RITMOS.indexOf(audio.playbackRate) + 1) % RITMOS.length];
    almacen.ajustes.poner('ritmo', String(r));
    ponerRitmo(r);
  } });
  function ponerRitmo(r) {
    audio.defaultPlaybackRate = r;
    audio.playbackRate = r;
    ritmo.textContent = `${String(r).replace('.', ',')}×`;
    ritmo.setAttribute('aria-label', `Velocidad ${ritmo.textContent}`);
  }
  function pintar() {
    boton.replaceChildren(icono(audio.paused ? 'sonar' : 'pausa'));
    boton.setAttribute('aria-label', audio.paused ? 'Escuchar' : 'Pausar');
    // Mientras Chrome calcula la duración salta al final: ese salto no se muestra.
    if (audio.readyState && !Number.isFinite(audio.duration)) return;
    barra.max = largo() || 1;
    barra.value = audio.currentTime;
    barra.style.setProperty('--avance', `${(100 * audio.currentTime) / (largo() || 1)}%`);
    tiempo.textContent = audio.currentTime || !largo() ? minutos(audio.currentTime) : minutos(largo());
  }
  audio.addEventListener('play', () => {
    if (sonando !== audio) sonando?.pause();
    sonando = audio;
    // Al reproducir se toma la velocidad que se haya elegido en otro audio.
    ponerRitmo(Number(almacen.ajustes.leer('ritmo', 1)));
  });
  audio.addEventListener('ended', () => { audio.currentTime = 0; });
  ['play', 'pause', 'ended', 'timeupdate', 'durationchange', 'seeked'].forEach((e) => audio.addEventListener(e, pintar));
  const guardado = Number(almacen.ajustes.leer('ritmo', 1));
  ponerRitmo(RITMOS.includes(guardado) ? guardado : 1);
  pintar();
  const caja = h('div', { class: 'voz' }, audio, boton, barra, tiempo, ritmo);
  if (audios.has(ficha.id)) audio.src = audios.get(ficha.id);
  else almacen.leerArchivo(ficha.id).then((a) => {
    if (!a) { caja.replaceChildren(h('span', { class: 'falta' }, 'Este audio no venía en la copia')); return; }
    if (!audios.has(ficha.id)) audios.set(ficha.id, URL.createObjectURL(a.blob));
    audio.src = audios.get(ficha.id);
  }).catch(console.error);
  // Lo grabado en Chrome no trae su duración. Saltar al final la calcula y permite adelantar.
  audio.addEventListener('loadedmetadata', () => {
    if (audio.duration !== Infinity) return;
    audio.addEventListener('durationchange', () => { audio.currentTime = desde; }, { once: true });
    audio.currentTime = 1e7;
  });
  return caja;
}

/** Fotos y audios de una nota. Con `alQuitar`, cada uno lleva su botón de quitar. */
export function verAdjuntos(adjuntos, { alQuitar = null } = {}) {
  if (!adjuntos.length) return null;
  const quitar = (a) => alQuitar && h('button', {
    type: 'button', class: 'quitar', 'aria-label': a.tipo === 'audio' ? 'Quitar audio' : 'Quitar foto', onclick: () => alQuitar(a),
  }, '×');
  const fotos = adjuntos.filter((a) => a.tipo === 'imagen');
  return h('div', { class: 'adjuntos' },
    fotos.length ? h('div', { class: `fotos ${fotos.length === 1 && !alQuitar ? 'una' : ''}` }, fotos.map((a) => h('div', { class: 'foto' },
      h('button', { type: 'button', class: 'abrir-foto', 'aria-label': 'Ver foto', onclick: () => verFoto(a, fotos) }, miniatura(a)), quitar(a)))) : null,
    adjuntos.filter((a) => a.tipo === 'audio').map((a) => h('div', { class: 'con-quitar' }, reproductor(a), quitar(a))));
}

/** Archivos reales de una nota, para copias, bóveda o compartir. */
export async function archivosDeNotas(notas) {
  const salida = [];
  const vistos = new Set();
  for (const ficha of notas.flatMap((n) => n.adjuntos)) {
    if (vistos.has(ficha.id)) continue;
    vistos.add(ficha.id);
    const a = await almacen.leerArchivo(ficha.id);
    if (a) salida.push({ ficha, nombre: nombreAdjunto(ficha), blob: a.blob });
  }
  return salida;
}

/** Envía la nota a otra app; si no se puede, copia el texto. */
export const compartir = intentar(async (nota) => {
  const files = (await archivosDeNotas([nota])).map((a) => new File([a.blob], a.nombre, { type: a.blob.type }));
  const datos = { ...(nota.texto ? { text: nota.texto } : {}), ...(files.length ? { files } : {}) };
  try {
    if (navigator.canShare?.(datos)) { await navigator.share(datos); return; }
    if (nota.texto && navigator.canShare?.({ text: nota.texto })) { await navigator.share({ text: nota.texto }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  if (!nota.texto) { avisar('Este navegador no puede compartir archivos. Abre la foto y descárgala.'); return; }
  await navigator.clipboard.writeText(nota.texto);
  avisar('Texto copiado');
});
