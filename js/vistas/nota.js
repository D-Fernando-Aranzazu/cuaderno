// Una nota: se edita y se guarda sola. Arriba dice siempre si lo escrito ya está guardado.
import { cambiarConexiones, conectar, ponerEstado, ponerGrupo, programar, recuperar, separarDelHilo, tirar } from '../acciones.js';
import { compartir, guardarArchivos, verAdjuntos } from '../adjuntos.js';
import * as almacen from '../almacen.js';
import { avisar, confirmar, esperando, guardando, intentar, motivo } from '../avisos.js';
import { cuandoVuelve, hora, nombreDia } from '../fechas.js';
import { h } from '../h.js';
import { icono } from '../iconos.js';
import { enBreve, esReflexion, grupoDe, porVolver } from '../notas.js';
import { alternarTarea, leerTarea } from '../tareas.js';
import { selectorEstado, selectorGrupo } from '../ui.js';
import { continuar } from './escribir.js';

export function vistaNota(raiz, _parametros, id, { hayLista }) {
  const nota = almacen.obtener(id);
  if (!nota) {
    raiz.replaceChildren(h('h1', {}, 'Esta nota ya no existe'), h('p', {}, h('a', { class: 'boton', href: '#/notas' }, 'Ver todas las notas')));
    return {};
  }
  /** De vuelta a la lista, en el mismo punto si se vino de ella. */
  const salir = () => { if (hayLista) history.back(); else location.hash = '#/notas'; };

  // --- El texto ---
  // Se compara con lo que el campo muestra: abrir una nota sin tocarla nunca la modifica.
  let guardado = nota.texto;
  let reloj;
  let enCurso = Promise.resolve(true);
  const letrero = h('p', { class: 'guardado', role: 'status' });
  const decir = (texto, clase = '') => { letrero.className = `guardado ${clase}`; letrero.replaceChildren(clase === 'listo' ? icono('listo') : '', texto); };
  const sinCambios = () => campo.value.trim() === guardado.replace(/\r\n?/g, '\n').trim();

  async function escribirTexto() {
    clearTimeout(reloj);
    if (sinCambios()) { almacen.ediciones.poner(id, null); return true; }
    const texto = campo.value.trim();
    if (!texto && !almacen.obtener(id)?.adjuntos.length) { decir('Vacía no se guarda: queda el texto anterior'); return true; }
    decir('Guardando');
    try {
      await esperando(() => almacen.cambiar(id, { texto }));
      guardado = texto;
      if (sinCambios()) { almacen.ediciones.poner(id, null); decir('Guardado', 'listo'); }
      return true;
    } catch (e) {
      console.error(e);
      decir('Sin guardar', 'falla');
      avisar(`No se guardó el cambio. ${motivo(e)} Lo que escribiste sigue aquí.`, { texto: 'Reintentar', accion: () => guardar() }, 0, { tipo: 'error' });
      return false;
    }
  }
  // De a una y en orden: la última tecla siempre es la que queda.
  const guardar = () => { enCurso = enCurso.then(escribirTexto); return enCurso; };
  /** Guarda lo escrito y sigue solo si quedó en el disco. */
  const trasGuardar = (f) => async (...args) => { if (await guardar()) await f(...args); };

  const alEscribir = () => {
    // Una copia aparte en cada tecla: si Android cierra la app, al volver se recupera.
    almacen.ediciones.poner(id, { texto: campo.value, base: almacen.obtener(id)?.modificada ?? 0 });
    decir('Sin guardar todavía');
    clearTimeout(reloj);
    reloj = setTimeout(guardar, 500);
    pintarTareas();
  };
  const campo = h('textarea', { class: 'hoja', value: nota.texto, 'aria-label': 'Texto de la nota', rows: 3, placeholder: 'Añade un texto', oninput: alEscribir });
  const alOcultar = () => { if (document.hidden) guardar(); };
  document.addEventListener('visibilitychange', alOcultar);

  // --- Fotos y audios ---
  const fotos = h('div');
  const elegir = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { adjuntar([...elegir.files]); elegir.value = ''; } });
  const adjuntar = guardando(async (archivos) => {
    if (!await guardar()) return;
    const fichas = await guardarArchivos(archivos);
    if (!fichas.length) return;
    await almacen.cambiar(id, (n) => ({ adjuntos: [...n.adjuntos, ...fichas] }));
    confirmar(fichas.length === 1 ? 'Guardado en la nota' : `${fichas.length} archivos guardados en la nota`, null, { ms: 2500 });
  });
  const quitar = guardando(async (a) => {
    if (almacen.obtener(id).adjuntos.length === 1 && !campo.value.trim()) { avisar('Es lo único que hay en la nota. Muévela a la papelera.'); return; }
    const hechos = await almacen.cambiarVarias([id], (n) => ({ adjuntos: n.adjuntos.filter((x) => x.id !== a.id) }));
    confirmar(a.tipo === 'audio' ? 'Audio quitado' : 'Foto quitada', () => almacen.deshacer(hechos));
  });
  let pintados = null;

  // --- Las tareas se marcan aquí sin tener que editar el texto a mano ---
  const tareas = h('div', { class: 'tareas' });
  function pintarTareas() {
    tareas.replaceChildren(...campo.value.split('\n').flatMap((l, i) => {
      const t = leerTarea(l);
      return t && t.texto ? [h('label', { class: `tarea ${t.hecha ? 'hecha' : ''}` }, h('input', {
        type: 'checkbox', checked: t.hecha, onchange: () => { campo.value = alternarTarea(campo.value, i); alEscribir(); guardar(); },
      }), h('span', {}, t.texto))] : [];
    }));
  }

  // --- Qué es y en qué estado está ---
  // Los botones se marcan con lo que quedó en el disco, no con lo que se tocó.
  const grupo = selectorGrupo(grupoDe(nota), trasGuardar((g) => ponerGrupo([id], g)));
  const estado = selectorEstado(nota.estado, trasGuardar((e) => ponerEstado([id], e)));
  const herramienta = (dibujo, nombre, accion, clase = '') => h('button', { type: 'button', class: clase, onclick: accion }, icono(dibujo), nombre);
  const fijar = herramienta('fijar', 'Fijar', guardando(async () => {
    const { fijada } = await almacen.cambiar(id, (n) => ({ fijada: !n.fijada }));
    confirmar(fijada ? 'Guardado: queda fijada arriba en Notas' : 'Guardado: ya no está fijada', null, { ms: 2500 });
  }));
  const volver = herramienta('vuelve', 'Vuelve', trasGuardar(() => programar(id)));
  const vuelta = h('p', { class: 'cuando' });
  const seguir = h('button', { type: 'button', class: 'boton principal ancho', onclick: trasGuardar(() => continuar(id)) });
  const relacionadas = h('div', { class: 'bloque' });

  // --- El hilo y las conexiones ---
  const CERCA = 3; // del hilo se ven las tres de antes y las tres de después; el resto, al pedirlo
  let hiloEntero = false;
  const breve = (n, extra) => h('li', { class: n.id === id ? 'actual' : null, 'aria-current': n.id === id ? 'true' : null },
    h(n.id === id ? 'div' : 'a', n.id === id ? {} : { href: `#/nota/${encodeURIComponent(n.id)}` },
      h('small', {}, `${nombreDia(n.creada)}${n.id === id ? '. Estás aquí' : ''}`), h('span', { class: 'breve' }, enBreve(n))), extra);
  function pintarLazos(actual) {
    const { hilo, conectadas, juntas } = almacen.lazos();
    const orden = hilo(id);
    const con = conectadas(id);
    const puesto = Math.max(0, orden.findIndex((n) => n.id === id));
    const visibles = hiloEntero ? orden : orden.slice(Math.max(0, puesto - CERCA), puesto + CERCA + 1);
    const anterior = actual.continua && almacen.obtener(actual.continua);
    relacionadas.replaceChildren(...[
      orden.length ? [h('h2', {}, `El hilo (${orden.length} notas)`), h('ol', { class: 'hilo' }, visibles.map((n) => breve(n))),
        h('div', { class: 'acciones' },
          visibles.length < orden.length && h('button', { type: 'button', class: 'boton', onclick: () => { hiloEntero = true; pintarLazos(almacen.obtener(id)); } }, `Ver las ${orden.length}`),
          anterior && !anterior.borrada && !actual.borrada && h('button', { type: 'button', class: 'boton texto', onclick: () => separarDelHilo(id) }, 'Separar de la anterior'))] : [],
      con.length ? [h('h2', {}, `Conectada con ${con.length === 1 ? 'otra nota' : `${con.length} notas`}`), h('ul', { class: 'conexiones' }, con.map((n) => breve(n, !actual.borrada && h('button', {
        type: 'button', class: 'boton-icono', 'aria-label': 'Desconectar', title: 'Desconectar', onclick: () => cambiarConexiones(id, { quitar: [n.id] }),
      }, icono('cerrar')))))] : [],
      juntas(id).size ? h('p', {}, h('a', { class: 'boton', href: `#/notas?con=${encodeURIComponent(id)}` }, icono('lazo'), 'Leerlas juntas')) : [],
    ].flat().filter(Boolean));
  }

  function pintar(cambio) {
    const actual = almacen.obtener(id);
    if (!actual) { decir('Esta nota se eliminó en otra ventana'); return; }
    const propia = !cambio?.ids || cambio.ids.has(id);
    if (propia) {
      // Cambió por otro camino y aquí no se ha tocado: se muestra lo más reciente.
      if (actual.texto !== guardado && sinCambios()) {
        guardado = actual.texto;
        campo.value = guardado;
        pintarTareas();
      }
      const reflexion = esReflexion(actual);
      grupo.poner(grupoDe(actual));
      estado.poner(actual.estado);
      estado.hidden = !reflexion;
      seguir.textContent = reflexion ? 'Continuar la idea' : 'Escribir a partir de esta';
      fijar.setAttribute('aria-pressed', String(actual.fijada));
      volver.setAttribute('aria-pressed', String(porVolver(actual)));
      vuelta.hidden = !porVolver(actual);
      vuelta.textContent = porVolver(actual) ? `Vuelve ${cuandoVuelve(actual.vuelve)}` : '';
      const clavesFotos = actual.adjuntos.map((a) => a.id).join();
      if (clavesFotos !== pintados) { // así un audio que suena no se corta al editar
        pintados = clavesFotos;
        fotos.replaceChildren(verAdjuntos(actual.adjuntos, { alQuitar: actual.borrada ? null : quitar }) ?? '');
      }
    }
    pintarLazos(actual);
  }

  raiz.replaceChildren(
    h('div', { class: 'cabecera fija' },
      h('button', { type: 'button', class: 'boton-icono al-borde', 'aria-label': 'Volver', onclick: () => (history.length > 1 ? history.back() : (location.hash = '#/notas')) }, icono('atras')),
      h('p', { class: 'nota-suave' }, `${nombreDia(nota.creada)}, ${hora(nota.creada)}${nota.origen === 'whatsapp' ? ', desde WhatsApp' : ''}`), letrero),
    ...(nota.borrada ? [] : [h('div', { class: 'que-es' }, grupo, estado)]), vuelta, tareas, campo, elegir, fotos,
    h('div', { class: 'acciones' }, nota.borrada
      ? h('button', { type: 'button', class: 'boton principal', onclick: async () => { if (await recuperar([id], { viaja: true })) location.hash = '#/notas'; } }, 'Recuperar')
      : [seguir, h('button', { type: 'button', class: 'boton', onclick: trasGuardar(() => conectar(id)) }, icono('lazo'), 'Conectar')]),
    h('div', { class: 'herramientas' },
      !nota.borrada && volver,
      !nota.borrada && herramienta('foto', 'Foto', () => elegir.click()),
      herramienta('compartir', 'Enviar', intentar(async () => { await guardar(); await compartir({ ...almacen.obtener(id), texto: campo.value.trim() }); })),
      !nota.borrada && fijar,
      !nota.borrada && herramienta('papelera', 'Papelera', trasGuardar(async () => { if (await tirar([id], { viaja: true })) salir(); }), 'peligro')),
    relacionadas);
  pintar();
  // Quedó algo a medio guardar la última vez: se pone en el campo y se guarda.
  const pendiente = almacen.ediciones.leer()[id];
  if (pendiente && pendiente.base >= nota.modificada && pendiente.texto.trim() !== guardado) { campo.value = pendiente.texto; guardar(); }
  pintarTareas();
  return {
    pintar,
    adjuntar: nota.borrada ? null : adjuntar,
    cerrar: () => { document.removeEventListener('visibilitychange', alOcultar); guardar(); },
  };
}
