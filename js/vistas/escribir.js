// Captura. Reglas: el cursor siempre listo, un toque guarda, y el borrador
// sobrevive aunque Android cierre la app a mitad de una frase.
import * as almacen from '../almacen.js';
import { ajustes } from '../almacen.js';
import { dibujarCamino } from '../camino.js';
import { enCurso, extraer, sugerir, clave } from '../etiquetas.js';
import { claveDia, esDomingo, haceCuanto, inicioSemana, rangoSemana, sumarDias } from '../fechas.js';
import { crearNota } from '../notas.js';
import { notaVieja, reencuentro, resumenSemana, ultimaCon } from '../resumen.js';
import { avisar, h, intentar, moverAPapelera, textoVivo } from '../ui.js';
import { crearDictado, hayVoz, pedirPermiso, vozAceptada } from '../voz.js';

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
let guardando = false;

function guardarBorrador() {
  ajustes.poner('borrador', campo.value || null);
  ajustes.poner('borrador-continua', campo.value || continua ? continua : null);
}

function pintarCamino(nueva = false) {
  $('camino-semana').replaceChildren(dibujarCamino(resumenSemana(almacen.vivas(), Date.now()).porDia, { nueva }));
}

function pintarContinuacion() {
  const origen = continua && almacen.obtener(continua);
  $('continuacion').hidden = !origen;
  if (!origen) { continua = null; return; }
  $('continuacion').replaceChildren(
    h('p', {}, origen.texto),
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

function pintarSugerencias() {
  const conocidas = almacen.etiquetasConocidas();
  const parcial = enCurso(campo.value, campo.selectionStart);
  const puestas = new Set(extraer(campo.value).map(clave));
  const lista = parcial
    ? sugerir(parcial.parcial, conocidas, 10)
    : conocidas.filter((e) => !puestas.has(e.clave)).slice(0, 12);
  $('sugerencias').replaceChildren(...lista.map((e) => h('button', {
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
  const etiquetas = extraer(campo.value).reverse();
  const vivas = almacen.vivas();
  let hallada = null;
  for (const e of etiquetas) {
    const n = ultimaCon(vivas, e);
    if (n) { hallada = { e, n }; break; }
  }
  const caja = $('ultima');
  caja.hidden = !hallada || (parcial && parcial.parcial === '');
  if (!hallada) { caja.replaceChildren(); return; }
  caja.replaceChildren(h('button', {
    type: 'button', class: 'ultima', onclick: () => { location.hash = `#/nota/${encodeURIComponent(hallada.n.id)}`; },
  }, h('strong', {}, `Lo último en #${hallada.e}, ${haceCuanto(hallada.n.creada)}`), h('span', {}, hallada.n.texto)));
}

function alEscribir() {
  guardarBorrador();
  pintarSugerencias();
  pintarUltima();
}

const guardar = intentar(async () => {
  const texto = campo.value.trim();
  if (guardando) return;
  if (!texto) { campo.focus(); return; }
  guardando = true;
  try {
    const nota = crearNota(texto, { continua });
    const antes = campo.value;
    await almacen.guardar(nota);
    // Si se alcanzó a escribir algo más mientras se guardaba, eso se queda en el campo.
    campo.value = campo.value.startsWith(antes) ? campo.value.slice(antes.length).trimStart() : campo.value;
    continua = null;
    alEscribir();
    pintarContinuacion();
    pintarCamino(true);
    navigator.vibrate?.(12);
    avisar('Guardada', {
      texto: 'Deshacer',
      accion: intentar(async () => {
        await almacen.eliminar([nota.id]);
        campo.value = campo.value ? `${nota.texto}\n${campo.value}` : nota.texto;
        continua = nota.continua;
        alEscribir();
        pintarContinuacion();
        campo.focus();
      }),
    }, 4000);
    campo.focus();
    // Pide que Android no borre los datos al limpiar espacio. Chrome decide sin preguntar.
    navigator.storage?.persist?.().catch(() => {});
  } finally { guardando = false; }
});

/** Empieza una nota nueva que nace de otra. */
export function continuar(id) {
  continua = id;
  guardarBorrador();
  location.hash = '#/';
  pintarContinuacion();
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
  if (guardada && !guardada.borrada) return guardada;
  const n = reencuentro(almacen.vivas(), Date.now());
  ajustes.poner('reencuentro', n && `${hoy}|${n.id}`);
  return n;
}

export function tarjetaVieja(n, alPedirOtra) {
  return h('article', { class: 'reencuentro' },
    h('h2', {}, `Pensabas esto ${haceCuanto(n.creada)}`),
    h('div', { class: 'cuerpo' }, textoVivo(n.texto)),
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

export function pintar() {
  pintarCamino();
  pintarContinuacion();
  pintarSugerencias();
  pintarUltima();
  pintarReencuentro();
}

export function iniciar() {
  // Si se alcanzó a escribir antes de que cargara el código, se conserva junto al borrador.
  const borrador = ajustes.leer('borrador', '');
  if (borrador && borrador !== campo.value) {
    campo.value = campo.value ? `${borrador}\n${campo.value}` : borrador;
    campo.setSelectionRange(campo.value.length, campo.value.length);
  }
  if (campo.value) guardarBorrador();
  continua = ajustes.leer('borrador-continua');
  campo.placeholder = PREGUNTAS[Math.floor(Date.now() / 86400000) % PREGUNTAS.length];

  campo.addEventListener('input', alEscribir);
  document.addEventListener('selectionchange', () => { if (document.activeElement === campo) pintarSugerencias(); });
  campo.addEventListener('focus', () => document.body.classList.add('escribiendo'));
  campo.addEventListener('blur', () => document.body.classList.remove('escribiendo'));
  if (document.activeElement === campo) document.body.classList.add('escribiendo');
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); guardar(); }
  });
  $('guardar').addEventListener('pointerdown', (e) => e.preventDefault()); // el teclado sigue abierto
  $('guardar').addEventListener('click', guardar);

  if (hayVoz) {
    const boton = $('microfono');
    boton.hidden = false;
    const dictado = crearDictado({
      alTexto: (t) => {
        const antes = campo.value.trimEnd();
        campo.value = antes ? `${antes} ${t}` : t.charAt(0).toUpperCase() + t.slice(1);
        alEscribir();
      },
      alCambiar: (activo) => {
        boton.setAttribute('aria-pressed', String(activo));
        boton.setAttribute('aria-label', activo ? 'Detener el dictado' : 'Dictar con el navegador');
      },
      alError: (t) => avisar(t, null, 7000),
    });
    boton.addEventListener('click', intentar(async () => {
      if (vozAceptada() || await pedirPermiso()) dictado.alternar();
      else campo.focus();
    }));
    addEventListener('hashchange', () => dictado.detener());
    document.addEventListener('visibilitychange', () => { if (document.hidden) dictado.detener(); });
  }
}
export const enfocar = () => campo.focus({ preventScroll: true });
