// Piezas de interfaz compartidas. El texto de las notas entra siempre como texto,
// nunca como HTML.
import * as almacen from './almacen.js';
import { confirmar, guardando } from './avisos.js';
import { clave, contar, extraer } from './etiquetas.js';
import { claveDia, desdeClave, fechaBreve, opcionesVuelta, sumarDias } from './fechas.js';
import { h } from './h.js';
import { icono } from './iconos.js';
import { ESTADOS, ORDEN_ESTADOS } from './notas.js';
import { alternarTarea, leerTarea } from './tareas.js';

/** Muestra un diálogo y espera a que se cierre. `armar(cerrar)` entrega su contenido; cerrar(valor) lo termina. */
export function dialogo(titulo, armar) {
  return new Promise((resolver) => {
    let valor = null;
    const d = h('dialog', { 'aria-label': titulo, tabindex: '-1' });
    d.append(h('h2', {}, titulo), ...armar((v) => { valor = v; d.close(); }).flat(Infinity).filter(Boolean));
    d.addEventListener('close', () => { d.remove(); resolver(valor); });
    // Tocar fuera cierra, como en el resto de Android.
    d.addEventListener('click', (e) => {
      const r = d.getBoundingClientRect();
      if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
    });
    document.body.append(d);
    d.showModal();
    d.focus(); // nada sale resaltado como si ya estuviera elegido
  });
}

/** Diálogo con botones. Devuelve el valor del botón elegido, o null al cerrarlo. */
export const preguntar = (titulo, parrafos, botones) => dialogo(titulo, (cerrar) => [
  [parrafos].flat().map((p) => h('p', {}, p)),
  h('div', { class: 'acciones' }, botones.map((b) =>
    h('button', { type: 'button', class: `boton ${b.clase ?? ''}`, onclick: () => cerrar(b.valor) }, b.texto))),
]);

/** Pregunta qué día debe volver una nota. Devuelve el día, '' para quitarlo o null si se cancela. */
export const elegirDia = (actual = null) => dialogo('¿Cuándo quieres que vuelva?', (cerrar) => {
  const ahora = Date.now();
  const fecha = h('input', {
    type: 'date', class: 'campo', min: claveDia(sumarDias(ahora, 1)), max: '2999-12-31',
    onchange: () => { if (fecha.value && fecha.validity.valid) cerrar(fecha.value); },
  });
  return [
    h('p', { class: 'nota-suave' }, 'Ese día la verás arriba en Escribir, al abrir la app. No suena ni avisa.'),
    h('div', { class: 'dias-vuelta' }, opcionesVuelta(ahora).map(({ texto, dia }) => h('button', {
      type: 'button', 'aria-pressed': String(dia === actual), onclick: () => cerrar(dia),
    }, texto, h('small', {}, fechaBreve(desdeClave(dia)))))),
    h('label', { class: 'campo-con-titulo' }, h('span', {}, 'Otro día'), fecha),
    h('div', { class: 'acciones' },
      h('button', { type: 'button', class: 'boton', onclick: () => cerrar(null) }, 'Cancelar'),
      actual && h('button', { type: 'button', class: 'boton texto', onclick: () => cerrar('') }, 'Que no vuelva')),
  ];
});

/** Qué etiquetas poner y quitar en las notas elegidas: { poner, quitar }, o null si se cancela. */
export const elegirEtiquetas = (notas) => dialogo(`Etiquetas de ${notas.length} ${notas.length === 1 ? 'nota' : 'notas'}`, (cerrar) => {
  const poner = new Map();
  const quitar = new Map();
  const ficha = (mapa, e, ...resto) => h('button', {
    type: 'button', class: 'etiqueta', 'aria-pressed': 'false',
    onclick: (ev) => {
      if (mapa.has(e.clave)) mapa.delete(e.clave); else mapa.set(e.clave, e.etiqueta);
      ev.currentTarget.setAttribute('aria-pressed', String(mapa.has(e.clave)));
      revisar();
    },
  }, `#${e.etiqueta}`, resto);
  const puestas = contar(notas);
  const enTodas = new Set(puestas.filter((e) => e.total === notas.length).map((e) => e.clave));
  const nueva = h('input', {
    class: 'campo', placeholder: 'Escribe otra', 'aria-label': 'Escribe otra etiqueta', autocapitalize: 'none', autocomplete: 'off', enterkeyhint: 'done',
    oninput: () => revisar(), onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); aplicar.click(); } },
  });
  const escritas = () => extraer(nueva.value.split(/[\s,]+/).filter(Boolean).map((e) => `#${e.replace(/^#+/, '')}`).join(' '));
  const aplicar = h('button', {
    type: 'button', class: 'boton principal',
    onclick: () => cerrar({ poner: [...poner.values(), ...escritas().filter((e) => !poner.has(clave(e)))], quitar: [...quitar.values()] }),
  }, 'Guardar');
  function revisar() { aplicar.disabled = !poner.size && !quitar.size && !escritas().length; }
  revisar();
  return [
    h('p', { class: 'nota-suave' }, 'Poner'),
    h('div', { class: 'fila-etiquetas envuelta', role: 'group', 'aria-label': 'Poner etiquetas' },
      almacen.etiquetasConocidas().filter((e) => !enTodas.has(e.clave)).slice(0, 12).map((e) => ficha(poner, e))),
    nueva,
    puestas.length ? [h('p', { class: 'nota-suave' }, 'Quitar'),
      h('div', { class: 'fila-etiquetas envuelta quitar-etiquetas', role: 'group', 'aria-label': 'Quitar etiquetas' },
        puestas.slice(0, 12).map((e) => ficha(quitar, e, h('small', {}, String(e.total)))))] : null,
    h('div', { class: 'acciones' }, aplicar, h('button', { type: 'button', class: 'boton', onclick: () => cerrar(null) }, 'Cancelar')),
  ];
});

/** Nuevo nombre para una etiqueta, o null si se cancela. */
export const pedirNombre = (etiqueta, cuantas) => dialogo(`Cambiar #${etiqueta}`, (cerrar) => {
  const leer = () => extraer(`#${campo.value.trim().replace(/^#+/, '').replace(/\s+/g, '-')}`)[0] ?? '';
  const aviso = h('p', { class: 'nota-suave', role: 'status' });
  const guardar = h('button', { type: 'button', class: 'boton principal', onclick: () => cerrar(leer()) }, 'Guardar');
  const revisar = () => {
    const nueva = leer();
    guardar.disabled = !nueva || nueva === etiqueta;
    const otra = nueva && clave(nueva) !== clave(etiqueta) && almacen.etiquetasConocidas().find((e) => e.clave === clave(nueva) && e.total);
    aviso.textContent = otra ? `#${otra.etiqueta} ya está en ${otra.total} ${otra.total === 1 ? 'nota' : 'notas'}: quedarán juntas.` : `Cambia en ${cuantas === 1 ? 'la nota que la tiene' : `las ${cuantas} notas que la tienen`}.`;
  };
  const campo = h('input', {
    class: 'campo', value: etiqueta, 'aria-label': 'Nombre nuevo', autocapitalize: 'none', autocomplete: 'off', enterkeyhint: 'done',
    oninput: () => revisar(), onkeydown: (e) => { if (e.key === 'Enter' && !guardar.disabled) { e.preventDefault(); guardar.click(); } },
  });
  revisar();
  return [campo, aviso, h('div', { class: 'acciones' }, guardar, h('button', { type: 'button', class: 'boton', onclick: () => cerrar(null) }, 'Cancelar'))];
});

/** Menú corto junto al botón que lo abre. opciones: [{ texto, dibujo, elegida, accion }]. */
export function menu(ancla, nombre, opciones) {
  const m = h('div', { class: 'menu-corto', role: 'menu', 'aria-label': nombre, popover: 'auto' }, opciones.map((o) => h('button', {
    type: 'button', role: o.elegida === undefined ? 'menuitem' : 'menuitemradio', 'aria-checked': o.elegida === undefined ? null : String(o.elegida),
    onclick: () => { m.hidePopover(); if (!o.elegida) o.accion(); },
  }, o.dibujo, o.texto)));
  m.addEventListener('toggle', (e) => { if (e.newState === 'closed') { m.remove(); if (ancla.isConnected) ancla.focus({ preventScroll: true }); } });
  m.addEventListener('keydown', (e) => {
    const paso = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!paso) return;
    e.preventDefault();
    const botones = [...m.children];
    botones.at((botones.indexOf(document.activeElement) + paso) % botones.length).focus();
  });
  document.body.append(m);
  m.showPopover();
  const a = ancla.getBoundingClientRect();
  const { width, height } = m.getBoundingClientRect();
  m.style.left = `${Math.max(12, Math.min(a.right - width, innerWidth - width - 12))}px`;
  m.style.top = `${a.bottom + height + 12 < innerHeight ? a.bottom : Math.max(12, a.top - height)}px`;
  (m.querySelector('[aria-checked="true"]') ?? m.firstChild).focus({ preventScroll: true });
}

export const marca = (estado) => h('span', { class: `marca ${estado}` });
export const opcionesEstado = (actual, alElegir) => ORDEN_ESTADOS.map((e) => ({
  texto: ESTADOS[e], dibujo: marca(e), elegida: e === actual, accion: () => alElegir(e),
}));

export function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = h('a', { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Texto de una nota con enlaces y etiquetas que se pueden tocar. */
export function textoVivo(texto) {
  const partes = [];
  let pos = 0;
  for (const m of texto.matchAll(/https?:\/\/[^\s<>]+|(?<![\p{L}\p{N}_/#&-])#[\p{L}\p{M}\p{N}_/-]+/gu)) {
    let t = m[0];
    let destino;
    if (t[0] === '#') {
      const [e] = extraer(t);
      if (!e) continue;
      destino = { class: 'en-texto', href: `#/notas?etiqueta=${encodeURIComponent(e)}` };
    } else {
      t = t.replace(/[.,;:!?)\]»"']+$/, '');
      destino = { href: t, target: '_blank', rel: 'noopener noreferrer' };
    }
    partes.push(texto.slice(pos, m.index), h('a', destino, t));
    pos = m.index + t.length;
  }
  partes.push(texto.slice(pos));
  return partes;
}

/** Marca una tarea sobre lo que hay en el disco, y solo si sigue siendo la misma línea. */
const marcarTarea = (id, linea, numero) => almacen.cambiar(id, (n) => {
  if (leerTarea(n.texto.split('\n')[numero] ?? '')?.texto !== leerTarea(linea).texto) throw new Error('La nota cambió en otra ventana. Ábrela para ver cómo quedó.');
  return { texto: alternarTarea(n.texto, numero) };
});

/** Contenido completo de una nota: tareas que se pueden marcar y texto con enlaces. */
export function cuerpoNota(n) {
  const partes = [];
  let suelto = [];
  const cerrar = () => { if (suelto.length) partes.push(h('div', {}, textoVivo(suelto.join('\n')))); suelto = []; };
  n.texto.split('\n').forEach((linea, i) => {
    const t = leerTarea(linea);
    if (!t) { suelto.push(linea); return; }
    cerrar();
    const casilla = h('input', {
      type: 'checkbox', checked: t.hecha, 'aria-label': t.texto || 'Pendiente',
      onchange: guardando(async () => { await marcarTarea(n.id, linea, i); confirmar('Guardado', null, { ms: 1800 }); }, { alFallar: () => { casilla.checked = t.hecha; } }),
    });
    partes.push(h('div', { class: `tarea ${t.hecha ? 'hecha' : ''}` }, h('label', {}, casilla), h('span', {}, textoVivo(t.texto))));
  });
  cerrar();
  return partes;
}

/**
 * Botones de los que se elige uno. Si `alElegir` devuelve una promesa, el botón queda «esperando»
 * y no se marca solo: quien lo usa llama a poner(valor) con lo que de verdad quedó guardado.
 */
export function segmentos(nombre, opciones, actual, alElegir) {
  const botones = new Map(opciones.map(([valor, ...contenido]) => [valor, h('button', {
    type: 'button',
    onclick: async (e) => {
      const b = e.currentTarget;
      if (b.getAttribute('aria-pressed') === 'true') return;
      const espera = alElegir(valor);
      if (!(espera instanceof Promise)) { grupo.poner(valor); return; }
      b.classList.add('esperando');
      try { await espera; } finally { b.classList.remove('esperando'); }
    },
  }, contenido)]));
  const grupo = h('div', { class: 'segmentos', role: 'group', 'aria-label': nombre }, [...botones.values()]);
  grupo.poner = (valor) => botones.forEach((b, v) => b.setAttribute('aria-pressed', String(v === valor)));
  grupo.poner(actual);
  return grupo;
}

/** Los tres estados de una reflexión. */
export const selectorEstado = (actual, alElegir) =>
  segmentos('Estado', ORDEN_ESTADOS.map((e) => [e, marca(e), ESTADOS[e]]), actual, alElegir);

/** Reflexión, o simple nota. */
export const selectorGrupo = (actual, alElegir) =>
  segmentos('Qué es', [['reflexion', icono('farol'), 'Reflexión'], ['nota', icono('hoja'), 'Nota o dato']], actual, alElegir);
