// Captura. Reglas: el cursor siempre listo, un toque guarda, y el borrador
// sobrevive aunque Android cierre la app a mitad de una frase.
import * as almacen from '../almacen.js';
import { ajustes } from '../almacen.js';
import { darPorListo, programar } from '../acciones.js';
import { guardarArchivos, leerPortapapeles, minutos, verAdjuntos } from '../adjuntos.js';
import { avisar, confirmar, esperando, intentar, motivo as motivoDe } from '../avisos.js';
import { dibujarCamino } from '../camino.js';
import { estado as estadoCarpeta, reactivar } from '../carpeta.js';
import { hacerCopia } from '../copia.js';
import { enCurso, extraer, sugerir, clave } from '../etiquetas.js';
import { claveDia, cuandoVuelve, desdeClave, esDomingo, haceCuanto, inicioSemana, rangoSemana, sumarDias } from '../fechas.js';
import { grabar, puedeGrabar } from '../grabadora.js';
import { h } from '../h.js';
import { icono } from '../iconos.js';
import { REFLEXION, conEtiquetas, crearNota, enBreve, esReflexion, textoEnGrupo } from '../notas.js';
import { notaVieja, reencuentro, resumenSemana, sinCopia, ultimaCon, vuelvenHoy } from '../resumen.js';
import { desmarcar, ponerTarea, seguirLista } from '../tareas.js';
import { cuerpoNota, elegirDia } from '../ui.js';
import { ponerDictado } from '../dictado.js';
import { dictadoDelNavegador, hayVoz, vozAceptada } from '../voz.js';

const $ = (id) => document.getElementById(id);
const campo = $('campo');

// Una pregunta distinta cada día. Sirven para arrancar, no hay que responderlas.
const PREGUNTAS = [
  '¿Qué venías pensando?',
  '¿Qué te dio vueltas hoy?',
  '¿Qué entendiste hoy que ayer no?',
  '¿Qué te gustaría preguntarle a alguien?',
  '¿En qué cambiaste de opinión?',
  '¿Qué no quieres olvidar de hoy?',
  '¿Qué te movió hoy: ganas o miedo?',
  '¿Qué idea sigue abierta?',
  '¿Qué viste por el camino?',
  '¿Qué harías distinto mañana?',
  '¿Qué leíste o escuchaste que se te quedó?',
];

let continua = null; // id de la nota que se está continuando
let vuelve = null; // día en que debe volver lo que se está escribiendo
let reflexion = false; // se marcó como reflexión con el botón, sin escribir la etiqueta
let idBorrador = null; // la nota ya tiene su id antes de guardarse: reintentar nunca la duplica
let guardando = false;
let adjuntos = []; // fotos y audios del borrador; ya están en el disco
let adjuntando = Promise.resolve(); // las fotos se preparan en fila y «Guardar» las espera
let enFila = 0; // tandas de fotos sin terminar
let fallaron = 0; // archivos ilegibles mientras «Guardar» esperaba
let grabacion = null;
let dictado = null;
let repetida = null; // { antes, despues } de la última vez que se tocó Repetir

function guardarBorrador() {
  ajustes.poner('borrador', campo.value || null);
  ajustes.poner('borrador-continua', continua);
  ajustes.poner('borrador-vuelve', vuelve);
  ajustes.poner('borrador-reflexion', reflexion ? '1' : null);
  ajustes.poner('borrador-id', idBorrador);
  ajustes.poner('borrador-adjuntos', adjuntos.length ? JSON.stringify(adjuntos) : null);
}

function pintarAdjuntos() {
  $('adjuntos-borrador').replaceChildren(verAdjuntos(adjuntos, {
    alQuitar: (a) => { adjuntos = adjuntos.filter((x) => x.id !== a.id); guardarBorrador(); pintarAdjuntos(); },
  }) ?? '');
}

/** Añade fotos o audios al borrador, de a uno y en orden. */
export function adjuntar(archivos) {
  if (!archivos.length) return adjuntando;
  enFila += 1;
  adjuntando = adjuntando.then(async () => {
    if (archivos.length > 2) avisar(`Preparando ${archivos.length} archivos`, null, 0, { tipo: 'espera' });
    let malos = 0;
    let motivo = '';
    for (const a of archivos) {
      // Una foto dañada no debe impedir que entren las demás.
      try {
        const fichas = await guardarArchivos([a]);
        adjuntos = [...adjuntos, ...fichas];
        guardarBorrador();
        pintarAdjuntos();
      } catch (e) { console.warn(e); malos += 1; motivo = e.name === 'QuotaExceededError' ? 'No queda espacio en el dispositivo.' : e.message; }
    }
    enFila -= 1;
    fallaron += malos;
    if (malos) avisar(archivos.length > 1 ? `${malos} de ${archivos.length} archivos no se añadieron. ${motivo}` : motivo, null, 9000);
    else if (archivos.length > 2) avisar('Listos. Escribe algo o guarda');
  });
  return adjuntando;
}

function insertar(texto) {
  campo.setRangeText(texto, campo.selectionStart, campo.selectionEnd, 'end');
  campo.focus();
  alEscribir();
}

const pegar = intentar(async () => {
  const { archivos, texto } = await leerPortapapeles();
  if (archivos.length) await adjuntar(archivos);
  else if (texto) insertar(texto);
  else avisar('No hay nada copiado');
});

async function terminarGrabacion({ descartar = false } = {}) {
  if (!grabacion) return;
  const actual = grabacion;
  grabacion = null;
  $('voz').setAttribute('aria-pressed', 'false');
  $('voz').setAttribute('aria-label', 'Grabar nota de voz');
  $('grabando').hidden = true;
  if (descartar) { await actual.cancelar(); return; }
  const archivo = await actual.detener();
  if (archivo) await adjuntar([archivo]);
}

let empezando = false;
export const alternarGrabacion = intentar(async () => {
  if (grabacion) { await terminarGrabacion(); return; }
  if (empezando) return;
  empezando = true;
  try {
    await dictado?.detener(); // un solo micrófono a la vez
    const tiempo = h('span', {}, '0:00');
    grabacion = await grabar((s) => { tiempo.textContent = minutos(s); });
    $('voz').setAttribute('aria-pressed', 'true');
    $('voz').setAttribute('aria-label', 'Terminar la grabación');
    $('grabando').replaceChildren(h('span', { class: 'luz' }), h('span', {}, 'Grabando '), tiempo,
      h('button', { type: 'button', class: 'boton texto', onclick: intentar(() => terminarGrabacion({ descartar: true })) }, 'Descartar'));
    $('grabando').hidden = false;
  } finally { empezando = false; }
});

function pintarCamino(nueva = false) {
  $('camino-semana').replaceChildren(dibujarCamino(resumenSemana(almacen.vivas(), Date.now()).porDia, { nueva }));
}

function pintarContinuacion() {
  const origen = continua && almacen.obtener(continua);
  $('continuacion').hidden = !origen;
  if (!origen) { continua = null; return; }
  $('continuacion').replaceChildren(
    h('p', {}, enBreve(origen)),
    h('button', {
      type: 'button', class: 'boton texto',
      onclick: () => { continua = null; guardarBorrador(); pintarContinuacion(); campo.focus(); },
    }, 'Soltar'));
}

/** Sustituye la etiqueta a medio escribir, o añade una nueva donde está el cursor. */
function ponerEtiqueta(etiqueta) {
  const cursor = campo.selectionStart;
  const parcial = enCurso(campo.value, cursor);
  const inicio = parcial ? parcial.inicio : cursor;
  const antes = campo.value.slice(0, inicio);
  const despues = campo.value.slice(cursor);
  const texto = `${antes && !/\s$/.test(antes) ? ' ' : ''}#${etiqueta}${/^\s/.test(despues) ? '' : ' '}`;
  campo.setRangeText(texto, inicio, cursor, 'end');
  campo.focus();
  alEscribir();
}

function ponerTexto({ texto, cursor }) {
  campo.value = texto;
  campo.setSelectionRange(cursor, cursor);
}

function pintarSugerencias() {
  const conocidas = almacen.etiquetasConocidas();
  const parcial = enCurso(campo.value, campo.selectionStart);
  const puestas = new Set([...extraer(campo.value), REFLEXION].map(clave)); // la reflexión tiene su propio botón
  const esLoEscrito = reflexion || extraer(campo.value).some((e) => clave(e) === REFLEXION);
  const queEs = h('button', {
    type: 'button', class: `etiqueta es-reflexion ${esLoEscrito ? 'encendido' : ''}`, 'aria-pressed': String(esLoEscrito), title: 'Las reflexiones llevan estado y se pueden retomar',
    onpointerdown: (ev) => ev.preventDefault(),
    onclick: () => {
      reflexion = !esLoEscrito;
      // Si la etiqueta estaba escrita, el botón también la quita del texto.
      if (esLoEscrito) { const t = textoEnGrupo(campo.value, 'nota'); if (t !== campo.value) ponerTexto({ texto: t, cursor: t.length }); }
      campo.focus();
      alEscribir();
    },
  }, icono('farol'), 'Reflexión');
  const lista = parcial
    ? sugerir(parcial.parcial, conocidas, 10)
    : conocidas.filter((e) => !puestas.has(e.clave)).slice(0, 12);
  const tarea = h('button', {
    type: 'button', class: 'etiqueta', 'aria-label': 'Hacer lista de pendientes',
    onpointerdown: (ev) => ev.preventDefault(),
    onclick: () => { ponerTexto(ponerTarea(campo.value, campo.selectionStart)); campo.focus(); alEscribir(); },
  }, h('span', { class: 'casilla' }), 'Lista');
  const cuando = h('button', {
    type: 'button', class: 'etiqueta', 'aria-pressed': String(Boolean(vuelve)), 'aria-label': vuelve ? `Vuelve ${cuandoVuelve(vuelve)}. Cambiar el día` : 'Elegir qué día vuelve esta nota',
    onclick: async () => {
      const dia = await elegirDia(vuelve);
      if (dia !== null) { vuelve = dia || null; guardarBorrador(); pintarSugerencias(); }
      campo.focus();
    },
  }, icono('vuelve'), vuelve ? `Vuelve ${cuandoVuelve(vuelve)}` : 'Vuelve');
  $('sugerencias').replaceChildren(...(parcial ? [] : [queEs, tarea, cuando]), ...lista.map((e) => h('button', {
    type: 'button', class: 'etiqueta',
    onpointerdown: (ev) => ev.preventDefault(), // no cierra el teclado
    onclick: () => ponerEtiqueta(e.etiqueta),
  }, `#${e.etiqueta}`)));
  $('sugerencias').scrollLeft = 0;
}

/** Al escribir #gym aparece lo último de #gym: los pesos de la vez pasada, la última idea. */
function pintarUltima() {
  const parcial = enCurso(campo.value, campo.selectionStart);
  // Mientras se escribe la etiqueta se espera a que coincida con una que exista.
  // #reflexion dice qué es, no de qué se habla: lo último sería cualquier otra idea.
  const etiquetas = extraer(campo.value).filter((e) => clave(e) !== REFLEXION).reverse();
  const vivas = almacen.vivas();
  let hallada = null;
  for (const e of etiquetas) {
    const n = ultimaCon(vivas, e);
    if (n) { hallada = { e, n }; break; }
  }
  const caja = $('ultima');
  // Recién copiada, en su lugar queda cómo deshacerla: así no hace falta un aviso encima de Guardar.
  if (repetida && campo.value === repetida.despues) {
    caja.hidden = false;
    caja.replaceChildren(h('p', { class: 'ultima', role: 'status' }, 'Copiado: cambia lo que varíe'),
      h('button', { type: 'button', class: 'boton repetir', onpointerdown: (ev) => ev.preventDefault(), onclick: () => {
        const { antes } = repetida;
        repetida = null;
        ponerTexto({ texto: antes, cursor: antes.length });
        campo.focus();
        alEscribir();
      } }, 'Deshacer'));
    return;
  }
  repetida = null;
  caja.hidden = !hallada || (parcial && parcial.parcial === '');
  if (!hallada) { caja.replaceChildren(); return; }
  const { e, n } = hallada;
  const base = desmarcar(n.texto);
  const previo = campo.value;
  // Con solo la etiqueta escrita, la nota anterior ocupa su lugar; si hay más texto, va debajo.
  const soloEtiquetas = !previo.replace(/#[\p{L}\p{M}\p{N}_/-]+/gu, '').trim();
  caja.replaceChildren(h('button', {
    type: 'button', class: 'ultima', onclick: () => { location.hash = `#/nota/${encodeURIComponent(n.id)}`; },
  }, h('strong', {}, `Lo último en #${e}, ${haceCuanto(n.creada)}`), h('span', {}, enBreve(n))),
  n.texto && !previo.includes(base) ? h('button', {
    type: 'button', class: 'boton repetir', 'aria-label': `Repetir lo último en #${e}`,
    onpointerdown: (ev) => ev.preventDefault(),
    onclick: () => {
      const texto = soloEtiquetas ? conEtiquetas(base, extraer(previo)) : `${previo.trimEnd()}\n${base}`;
      ponerTexto({ texto, cursor: texto.length });
      repetida = { antes: previo, despues: texto };
      campo.focus();
      alEscribir();
    },
  }, icono('repetir'), 'Repetir') : '');
}

function alEscribir() {
  guardarBorrador();
  pintarSugerencias();
  pintarUltima();
}

/** El propio botón cuenta qué pasa: Guardar, Guardando, Guardada. */
let relojBoton;
function pintarBoton(estado) {
  clearTimeout(relojBoton);
  const b = $('guardar');
  b.dataset.estado = estado;
  b.replaceChildren(...{ '': ['Guardar'], guardando: [h('span', { class: 'girando' }), 'Guardando'], guardada: [icono('listo'), 'Guardada'] }[estado]);
  if (estado === 'guardada') relojBoton = setTimeout(() => pintarBoton(''), 1800);
}

/** Devuelve al campo lo que se acaba de guardar. */
async function devolver(nota) {
  await almacen.eliminar([nota.id], { conservarArchivos: true });
  adjuntos = [...nota.adjuntos, ...adjuntos];
  pintarAdjuntos();
  campo.value = campo.value ? `${nota.texto}\n${campo.value}` : nota.texto;
  continua = nota.continua;
  vuelve = nota.vuelve;
  alEscribir();
  pintarContinuacion();
  campo.focus();
}

const guardar = intentar(async () => {
  if (guardando) return; // el botón ya está diciendo «Guardando»
  guardando = true;
  try {
    // Guardar mientras se graba termina el audio y lo incluye. Si se dicta, espera la última frase.
    if (dictado?.encendido()) { pintarBoton('guardando'); await dictado.detener(); }
    await terminarGrabacion();
    if (enFila) {
      fallaron = 0;
      pintarBoton('guardando');
      await adjuntando;
      if (fallaron) return; // el aviso queda a la vista; tocar Guardar otra vez guarda sin ese archivo
    }
    // Una tarea vacía al final es solo el resto de haber pulsado Intro.
    let texto = campo.value.replace(/(^|\n)[-*] \[ \]\s*$/, '').trim();
    if (!texto && !adjuntos.length) { campo.focus(); return; }
    if (reflexion) texto = textoEnGrupo(texto, 'reflexion');
    idBorrador ??= crypto.randomUUID();
    const nota = crearNota(texto, { id: idBorrador, continua, adjuntos, vuelve });
    if (vuelve && esReflexion(nota)) nota.estado = 'retomar';
    const antes = campo.value;
    guardarBorrador();
    pintarBoton('guardando');
    try { await esperando(() => almacen.guardar(nota)); } catch (e) {
      console.error(e);
      avisar(`No se guardó. ${motivoDe(e)} Lo que escribiste sigue en el campo.`, { texto: 'Reintentar', accion: guardar }, 0, { tipo: 'error' });
      return;
    }
    // Desde aquí la nota ya está en el disco. Lo que se alcanzó a escribir mientras tanto se queda en el campo.
    idBorrador = null;
    campo.value = campo.value.startsWith(antes) ? campo.value.slice(antes.length).trimStart() : campo.value;
    continua = null;
    vuelve = null;
    reflexion = false;
    adjuntos = adjuntos.filter((a) => !nota.adjuntos.includes(a)); // pudo llegar otra foto entretanto
    alEscribir();
    pintarAdjuntos();
    pintarContinuacion();
    pintarCamino(true);
    navigator.vibrate?.(12);
    pintarBoton('guardada');
    confirmar(`${esReflexion(nota) ? 'Reflexión guardada' : 'Nota guardada'}${nota.vuelve ? `. Vuelve ${cuandoVuelve(nota.vuelve)}` : ''}`, () => devolver(nota));
    campo.focus();
    // Pide que Android no borre los datos al limpiar espacio. Chrome decide sin preguntar.
    navigator.storage?.persist?.().catch(() => {});
  } finally {
    guardando = false;
    if ($('guardar').dataset.estado === 'guardando') pintarBoton('');
  }
});

/** Empieza una nota nueva que nace de otra. */
export function continuar(id) {
  continua = id;
  // Lo que sigue de una reflexión suele ser otra; con un toque en el farol deja de serlo.
  const origen = almacen.obtener(id);
  if (origen && esReflexion(origen)) reflexion = true;
  guardarBorrador();
  location.hash = '#/';
  pintarContinuacion();
  pintarSugerencias();
  campo.focus();
}

/** Añade texto llegado de fuera (compartir desde otra app) sin pisar el borrador. */
export function recibirTexto(texto) {
  campo.value = campo.value.trim() ? `${campo.value.trimEnd()}\n${texto}` : texto;
  alEscribir();
}

// La nota que reaparece se elige una vez al día.
function notaDeHoy() {
  const hoy = claveDia(Date.now());
  const [dia, id] = (ajustes.leer('reencuentro') ?? '').split('|');
  const guardada = dia === hoy && almacen.obtener(id);
  if (guardada && !guardada.borrada && esReflexion(guardada)) return guardada;
  const n = reencuentro(almacen.vivas(), Date.now());
  ajustes.poner('reencuentro', n && `${hoy}|${n.id}`);
  return n;
}

export function tarjetaVieja(n, alPedirOtra) {
  return h('article', { class: 'reencuentro' },
    h('h2', {}, `Pensabas esto ${haceCuanto(n.creada)}`),
    n.texto && h('div', { class: 'cuerpo' }, cuerpoNota(n)),
    verAdjuntos(n.adjuntos),
    h('div', { class: 'acciones' },
      h('button', { type: 'button', class: 'boton', onclick: () => continuar(n.id) }, 'Continuar la idea'),
      h('button', { type: 'button', class: 'boton texto', onclick: alPedirOtra }, 'Otra'),
      h('a', { class: 'boton texto', href: `#/nota/${encodeURIComponent(n.id)}` }, 'Abrir')));
}

/** Semana lista para leer: la de hoy si es domingo; si no, la pasada, mientras no se haya visto. */
export function semanaPendiente() {
  const ahora = Date.now();
  const inicio = esDomingo(ahora) ? inicioSemana(ahora) : sumarDias(inicioSemana(ahora), -7);
  if ((ajustes.leer('domingo-visto') ?? '') >= claveDia(inicio)) return null;
  const { total } = resumenSemana(almacen.vivas(), inicio);
  return total ? { inicio, total } : null;
}

function pintarReencuentro() {
  const caja = $('reencuentro');
  const semana = semanaPendiente();
  if (semana) {
    caja.replaceChildren(h('article', { class: 'reencuentro' },
      h('h2', {}, 'Tu semana está lista para leer'),
      h('p', {}, `Del ${rangoSemana(semana.inicio)}: ${semana.total} ${semana.total === 1 ? 'nota' : 'notas'}.`),
      h('div', { class: 'acciones' }, h('a', { class: 'boton', href: `#/domingo?semana=${claveDia(semana.inicio)}` }, 'Leer la semana'))));
    return;
  }
  const n = notaDeHoy();
  if (n) {
    caja.replaceChildren(tarjetaVieja(n, () => {
      const otra = notaVieja(almacen.vivas(), Date.now(), { evitar: n.id });
      if (!otra || otra.id === n.id) { avisar('Por ahora es la única de hace más de un mes'); return; }
      ajustes.poner('reencuentro', `${claveDia(Date.now())}|${otra.id}`);
      pintarReencuentro();
    }));
  } else if (!almacen.todas().some((x) => x.origen === 'whatsapp')) {
    caja.replaceChildren(h('article', { class: 'reencuentro' },
      h('h2', {}, 'Trae lo que ya pensaste'),
      h('p', {}, 'Importa tu chat de WhatsApp. Cada día reaparecerá aquí una idea tuya de hace tiempo.'),
      h('div', { class: 'acciones' }, h('a', { class: 'boton', href: '#/importar' }, 'Importar de WhatsApp'))));
  } else caja.replaceChildren();
}

/** Lo que se dejó para hoy: lo primero que se ve al abrir, sin quitarle el cursor al campo. */
function pintarVuelven() {
  const ahora = Date.now();
  const lista = vuelvenHoy(almacen.vivas(), ahora);
  const caja = $('vuelven');
  caja.hidden = !lista.length;
  caja.replaceChildren(...(lista.length ? [
    h('h2', {}, h('a', { href: '#/notas?tipo=vuelve' }, lista.length > 1 ? `Vuelven hoy (${lista.length})` : 'Vuelve hoy')),
    h('ul', {}, lista.slice(0, 3).map((n) => h('li', {},
      h('a', { href: `#/nota/${encodeURIComponent(n.id)}` }, h('span', {}, enBreve(n)),
        n.vuelve < claveDia(ahora) && h('small', {}, `Te espera desde ${haceCuanto(desdeClave(n.vuelve))}`)),
      h('button', { type: 'button', class: 'boton-icono', title: 'Otro día', 'aria-label': 'Dejar para otro día', onclick: () => programar(n.id) }, icono('vuelve')),
      h('button', {
        type: 'button', class: 'boton-icono listo', title: 'Listo', 'aria-label': esReflexion(n) ? 'Listo: marcar como resuelta' : 'Listo: que no vuelva más',
        onclick: () => darPorListo(n.id),
      }, icono('listo')))))] : []));
}

export function pintarAvisoCopia() {
  const caja = $('aviso-copia');
  const c = estadoCarpeta();
  if (c.activa) {
    // Con carpeta la copia va sola; solo se avisa si falta el permiso o algo falló.
    caja.hidden = !(c.pendiente && (!c.permiso || c.error));
    if (!caja.hidden) {
      caja.replaceChildren(h('span', {}, c.error || 'La copia de tu carpeta está atrasada'), c.permiso
        ? h('a', { class: 'boton', href: '#/exportar' }, 'Ver')
        : h('button', { type: 'button', class: 'boton', onclick: intentar(async () => { if (await reactivar()) avisar('Copia al día. Seguirá sola mientras Android mantenga el permiso.'); }) }, 'Poner al día'));
    }
    return;
  }
  const n = sinCopia(almacen.vivas(), Number(ajustes.leer('copia', 0)), Date.now());
  caja.hidden = !n;
  if (n) {
    caja.replaceChildren(h('span', {}, n === 1 ? '1 nota sin copia' : `${n} notas sin copia`), h('button', {
      type: 'button', class: 'boton', onclick: async () => { if (await hacerCopia()) pintarAvisoCopia(); },
    }, 'Guardar una copia'));
  }
}

/**
 * Si la app se cerró justo después de guardar, el borrador sigue ahí aunque la nota ya esté en
 * el disco. Se reconoce por su id y se limpia, para que no quede escrita dos veces.
 */
export function revisarBorrador() {
  const ya = idBorrador && almacen.obtener(idBorrador);
  if (!ya) return;
  idBorrador = null;
  if (textoEnGrupo(campo.value.trim(), 'nota') === textoEnGrupo(ya.texto, 'nota')) {
    campo.value = '';
    continua = null;
    vuelve = null;
    reflexion = false;
    adjuntos = adjuntos.filter((a) => !ya.adjuntos.some((x) => x.id === a.id));
    pintarAdjuntos();
  }
  guardarBorrador();
}

export function pintar() {
  $('microfono').hidden = !(hayVoz && vozAceptada());
  if (!almacen.listo()) { pintarSugerencias(); return; } // sin las notas aún no se sabe qué falta
  pintarCamino();
  pintarVuelven();
  pintarContinuacion();
  pintarSugerencias();
  pintarUltima();
  pintarReencuentro();
  pintarAvisoCopia();
}

export function iniciar() {
  // Si se alcanzó a escribir antes de que cargara el código, se conserva junto al borrador.
  const borrador = ajustes.leer('borrador', '');
  if (borrador && borrador !== campo.value) {
    campo.value = campo.value ? `${borrador}\n${campo.value}` : borrador;
    campo.setSelectionRange(campo.value.length, campo.value.length);
  }
  // Primero se recupera todo el borrador y solo después se vuelve a guardar: al revés, se borraría.
  continua = ajustes.leer('borrador-continua');
  vuelve = ajustes.leer('borrador-vuelve');
  reflexion = ajustes.leer('borrador-reflexion') === '1';
  idBorrador = ajustes.leer('borrador-id');
  adjuntos = almacen.adjuntosBorrador();
  if (campo.value) guardarBorrador();
  pintarSugerencias();
  pintarAdjuntos();
  campo.placeholder = PREGUNTAS[Math.floor(Date.now() / 86400000) % PREGUNTAS.length];

  campo.addEventListener('input', (e) => {
    if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph' || e.data === '\n') {
      const seguida = seguirLista(campo.value, campo.selectionStart);
      if (seguida) ponerTexto(seguida);
    }
    alEscribir();
  });
  $('foto').addEventListener('click', () => $('elegir-foto').click());
  $('elegir-foto').addEventListener('change', () => { adjuntar([...$('elegir-foto').files]); $('elegir-foto').value = ''; });
  $('pegar').addEventListener('pointerdown', (e) => e.preventDefault());
  $('pegar').addEventListener('click', pegar);
  $('voz').hidden = !puedeGrabar;
  $('voz').addEventListener('click', alternarGrabacion);
  // Si se sale de la app, lo grabado hasta ahí queda a salvo en el borrador.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && grabacion) terminarGrabacion().then(() => avisar('La grabación se detuvo al salir de la app. Quedó en tu nota.'));
  });
  // Tampoco se graba a escondidas desde otra pantalla.
  addEventListener('hashchange', () => {
    if (grabacion && location.hash.replace(/^#\/?/, '')) terminarGrabacion().then(() => avisar('Grabación terminada. Quedó en Escribir.'));
  });
  document.addEventListener('selectionchange', () => { if (document.activeElement === campo) pintarSugerencias(); });
  campo.addEventListener('focus', () => document.body.classList.add('escribiendo'));
  campo.addEventListener('blur', () => document.body.classList.remove('escribiendo'));
  if (document.activeElement === campo) document.body.classList.add('escribiendo');
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); guardar(); }
  });
  $('guardar').addEventListener('pointerdown', (e) => e.preventDefault()); // el teclado sigue abierto
  $('guardar').addEventListener('click', guardar);

  if (hayVoz) prepararDictado();
}

/** El dictado: lo que se va oyendo se ve abajo del campo, y cada frase entra donde está el cursor. */
function prepararDictado() {
  const boton = $('microfono');
  const estado = h('strong', { role: 'status' });
  const oyendo = h('p');
  $('dictando').replaceChildren(h('span', { class: 'luz' }), h('div', {}, estado, oyendo),
    h('button', { type: 'button', class: 'boton', onpointerdown: (e) => e.preventDefault(), onclick: () => dictado.detener() }, 'Detener'));
  dictado = dictadoDelNavegador({
    alTexto: (t) => { ponerTexto(ponerDictado(campo.value, campo.selectionEnd, t)); alEscribir(); },
    alParcial: (t) => { oyendo.textContent = t; oyendo.scrollTop = oyendo.scrollHeight; },
    alEstado: (e) => {
      const activo = e !== 'apagado';
      boton.setAttribute('aria-pressed', String(activo));
      boton.setAttribute('aria-label', activo ? 'Detener el dictado' : 'Dictar con el navegador');
      $('dictando').hidden = !activo;
      $('dictando').classList.toggle('abriendo', e === 'abriendo');
      const dicho = { abriendo: 'Un segundo', escuchando: 'Escuchando' }[e] ?? '';
      if (estado.textContent !== dicho) estado.textContent = dicho;
    },
    alAviso: (t) => avisar(t, null, 9000),
  });
  boton.addEventListener('pointerdown', (e) => e.preventDefault()); // el cursor y el teclado se quedan como estaban
  boton.addEventListener('click', intentar(async () => {
    if (dictado.encendido()) { await dictado.detener(); return; }
    await terminarGrabacion(); // un solo micrófono a la vez
    dictado.empezar();
  }));
  // Fuera de Escribir o de la app no se escucha a nadie. Lo que iba a medias queda en el campo.
  addEventListener('hashchange', () => dictado.cortar());
  let cortado = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cortado = dictado.cortar();
    else if (cortado) { cortado = false; avisar('El dictado se detuvo al salir de la app. Lo que dijiste está en tu nota.'); }
  });
}
export const enfocar = () => campo.focus({ preventScroll: true });
