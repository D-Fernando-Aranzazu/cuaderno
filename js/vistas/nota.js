// Una nota: se edita y se guarda sola.
import * as almacen from '../almacen.js';
import { hora, nombreDia } from '../fechas.js';
import { ESTADOS } from '../notas.js';
import { h, filaNota, intentar, moverAPapelera, selectorEstado, avisar } from '../ui.js';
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
    if (!texto) { aviso.textContent = 'Una nota vacía no se guarda: se conserva el texto anterior.'; return; }
    if (texto === guardado) return;
    const antes = guardado;
    guardado = texto;
    // Si el disco falla, la próxima tecla (o salir de la nota) lo vuelve a intentar.
    try { await almacen.cambiar(id, { texto }); } catch (e) { guardado = antes; throw e; }
    aviso.textContent = 'Cambios guardados';
  });
  const campo = h('textarea', {
    class: 'campo voz', value: nota.texto, 'aria-label': 'Texto de la nota', rows: 6,
    oninput: () => { aviso.textContent = ''; clearTimeout(reloj); reloj = setTimeout(guardar, 500); },
  });
  const alOcultar = () => { if (document.hidden) guardar(); };
  document.addEventListener('visibilitychange', alOcultar);

  const relacionadas = h('div', { class: 'bloque' });
  function pintar() {
    const origen = nota.continua && almacen.obtener(nota.continua);
    const hijas = almacen.vivas().filter((n) => n.continua === id);
    relacionadas.replaceChildren(
      ...(origen && !origen.borrada ? [h('h2', {}, 'Viene de'), h('ul', {}, filaNota(origen, { conDia: true }))] : []),
      ...(hijas.length ? [h('h2', {}, 'Siguió en'), h('ul', {}, hijas.map((n) => filaNota(n, { conDia: true })))] : []));
  }

  raiz.replaceChildren(
    h('div', { class: 'cabecera' },
      h('button', { type: 'button', class: 'boton texto', onclick: () => (history.length > 1 ? history.back() : (location.hash = '#/notas')) }, 'Volver'),
      h('p', { class: 'nota-suave' }, `${nombreDia(nota.creada)}, ${hora(nota.creada)}${nota.origen === 'whatsapp' ? ', desde WhatsApp' : ''}`)),
    selectorEstado(nota.estado, intentar(async (estado) => { await almacen.cambiar(id, { estado }); aviso.textContent = `Estado: ${ESTADOS[estado]}`; })),
    campo, aviso,
    h('div', { class: 'acciones' },
      nota.borrada
        ? h('button', { type: 'button', class: 'boton principal', onclick: intentar(async () => { await almacen.cambiar(id, { borrada: null }); avisar('Recuperada'); location.hash = '#/notas'; }) }, 'Recuperar')
        : h('button', { type: 'button', class: 'boton principal', onclick: intentar(async () => { await guardar(); continuar(id); }) }, 'Continuar la idea'),
      !nota.borrada && h('button', { type: 'button', class: 'boton texto peligro', onclick: intentar(async () => { await guardar(); await moverAPapelera(id); location.hash = '#/notas'; }) }, 'Mover a la papelera')),
    relacionadas);
  pintar();
  return { pintar, cerrar: () => { document.removeEventListener('visibilitychange', alOcultar); guardar(); } };
}
