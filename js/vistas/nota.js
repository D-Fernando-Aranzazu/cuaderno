// Una nota: se edita y se guarda sola.
import { compartir, guardarArchivos, verAdjuntos } from '../adjuntos.js';
import * as almacen from '../almacen.js';
import { alternarTarea, leerTarea } from '../tareas.js';
import { cuandoVuelve, hora, nombreDia } from '../fechas.js';
import { icono } from '../iconos.js';
import { ESTADOS, porVolver } from '../notas.js';
import { h, filaNota, intentar, moverAPapelera, programar, selectorEstado, avisar } from '../ui.js';
import { continuar } from './escribir.js';

export function vistaNota(raiz, _parametros, id) {
  const nota = almacen.obtener(id);
  if (!nota) {
    raiz.replaceChildren(h('h1', {}, 'Esta nota ya no existe'), h('p', {}, h('a', { class: 'boton', href: '#/notas' }, 'Ver todas las notas')));
    return {};
  }
  let guardado = nota.texto;
  let reloj;
  const aviso = h('p', { class: 'nota-suave', role: 'status' });
  const guardar = intentar(async () => {
    clearTimeout(reloj);
    const texto = campo.value.trim();
    if (!texto && !almacen.obtener(id)?.adjuntos.length) { aviso.textContent = 'Una nota vacía no se guarda: se conserva el texto anterior.'; return; }
    if (texto === guardado) return;
    const antes = guardado;
    guardado = texto;
    // Si el disco falla, la próxima tecla (o salir de la nota) lo vuelve a intentar.
    try { await almacen.cambiar(id, { texto }); } catch (e) { guardado = antes; throw e; }
    aviso.textContent = 'Cambios guardados';
  });
  const campo = h('textarea', {
    class: 'hoja', value: nota.texto, 'aria-label': 'Texto de la nota', rows: 3, placeholder: 'Añade un texto',
    oninput: () => { aviso.textContent = ''; clearTimeout(reloj); reloj = setTimeout(guardar, 500); },
  });
  const alOcultar = () => { if (document.hidden) guardar(); };
  document.addEventListener('visibilitychange', alOcultar);

  // Fotos y audios de la nota
  const fotos = h('div');
  const elegir = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { adjuntar([...elegir.files]); elegir.value = ''; } });
  const adjuntar = intentar(async (archivos) => {
    await guardar();
    const fichas = await guardarArchivos(archivos);
    if (fichas.length) await almacen.cambiar(id, { adjuntos: [...almacen.obtener(id).adjuntos, ...fichas] });
  });
  const quitar = intentar(async (a) => {
    const antes = almacen.obtener(id).adjuntos;
    if (antes.length === 1 && !campo.value.trim()) { avisar('Es lo único que hay en la nota. Muévela a la papelera.'); return; }
    await almacen.cambiar(id, { adjuntos: antes.filter((x) => x.id !== a.id) });
    avisar(a.tipo === 'audio' ? 'Audio quitado' : 'Foto quitada', { texto: 'Deshacer', accion: intentar(() => almacen.cambiar(id, { adjuntos: antes })) });
  });
  let pintados = null;

  // Las tareas se marcan aquí sin tener que editar el texto a mano.
  const tareas = h('div', { class: 'tareas' });
  function pintarTareas() {
    tareas.replaceChildren(...campo.value.split('\n').flatMap((l, i) => {
      const t = leerTarea(l);
      return t && t.texto ? [h('label', { class: `tarea ${t.hecha ? 'hecha' : ''}` }, h('input', {
        type: 'checkbox', checked: t.hecha, onchange: () => { campo.value = alternarTarea(campo.value, i); pintarTareas(); guardar(); },
      }), h('span', {}, t.texto))] : [];
    }));
  }
  campo.addEventListener('input', pintarTareas);

  const herramienta = (dibujo, nombre, accion, clase = '') => h('button', { type: 'button', class: clase, onclick: intentar(accion) }, icono(dibujo), nombre);
  const fijar = herramienta('fijar', 'Fijar', async () => {
    const { fijada } = await almacen.cambiar(id, { fijada: !almacen.obtener(id).fijada });
    aviso.textContent = fijada ? 'Fijada: queda arriba en Notas' : 'Ya no está fijada';
  });
  const volver = herramienta('vuelve', 'Vuelve', async () => { await guardar(); await programar(id); });
  const vuelta = h('p', { class: 'cuando' });
  const estado = h('div');
  let estadoPintado = null;

  const relacionadas = h('div', { class: 'bloque' });
  function pintar() {
    const actual = almacen.obtener(id);
    if (!actual) return;
    // Cambió en otra ventana y aquí no se ha tocado: se muestra lo más reciente.
    if (actual.texto !== guardado && campo.value.trim() === guardado) {
      guardado = actual.texto;
      campo.value = guardado;
      pintarTareas();
    }
    fijar.setAttribute('aria-pressed', String(actual.fijada));
    volver.setAttribute('aria-pressed', String(porVolver(actual)));
    vuelta.hidden = !porVolver(actual);
    vuelta.textContent = porVolver(actual) ? `Vuelve ${cuandoVuelve(actual.vuelve)}` : '';
    if (actual.estado !== estadoPintado) {
      estadoPintado = actual.estado;
      estado.replaceChildren(selectorEstado(actual.estado, intentar(async (e) => { estadoPintado = e; await almacen.cambiar(id, { estado: e }); aviso.textContent = `Estado: ${ESTADOS[e]}`; })));
    }
    const clavesFotos = actual.adjuntos.map((a) => a.id).join();
    if (clavesFotos !== pintados) { // así un audio que suena no se corta al editar
      pintados = clavesFotos;
      fotos.replaceChildren(verAdjuntos(actual.adjuntos, { alQuitar: actual.borrada ? null : quitar }) ?? '');
    }
    const origen = nota.continua && almacen.obtener(nota.continua);
    const hijas = almacen.vivas().filter((n) => n.continua === id);
    relacionadas.replaceChildren(
      ...(origen && !origen.borrada ? [h('h2', {}, 'Viene de'), h('ul', {}, filaNota(origen, { conDia: true }))] : []),
      ...(hijas.length ? [h('h2', {}, 'Siguió en'), h('ul', {}, hijas.map((n) => filaNota(n, { conDia: true })))] : []));
  }

  raiz.replaceChildren(
    h('div', { class: 'cabecera' },
      h('button', { type: 'button', class: 'boton-icono al-borde', 'aria-label': 'Volver', onclick: () => (history.length > 1 ? history.back() : (location.hash = '#/notas')) }, icono('atras')),
      h('p', { class: 'nota-suave' }, `${nombreDia(nota.creada)}, ${hora(nota.creada)}${nota.origen === 'whatsapp' ? ', desde WhatsApp' : ''}`)),
    estado, vuelta, tareas, campo, elegir, fotos,
    h('div', { class: 'acciones' },
      nota.borrada
        ? h('button', { type: 'button', class: 'boton principal', onclick: intentar(async () => { await almacen.cambiar(id, { borrada: null }); avisar('Recuperada'); location.hash = '#/notas'; }) }, 'Recuperar')
        : h('button', { type: 'button', class: 'boton principal ancho', onclick: intentar(async () => { await guardar(); continuar(id); }) }, 'Continuar la idea')),
    h('div', { class: 'herramientas' },
      !nota.borrada && volver,
      !nota.borrada && herramienta('foto', 'Foto', () => elegir.click()),
      herramienta('compartir', 'Enviar', async () => { await guardar(); await compartir(almacen.obtener(id)); }),
      !nota.borrada && fijar,
      !nota.borrada && herramienta('papelera', 'Papelera', async () => { await guardar(); await moverAPapelera(id); location.hash = '#/notas'; }, 'peligro')),
    aviso,
    relacionadas);
  pintarTareas();
  pintar();
  return { pintar, adjuntar: nota.borrada ? null : adjuntar, cerrar: () => { document.removeEventListener('visibilitychange', alOcultar); guardar(); } };
}
