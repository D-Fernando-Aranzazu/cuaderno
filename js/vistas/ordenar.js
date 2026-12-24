// Ordenar: las notas sin etiqueta, una por una. Pensado para ratos muertos
// (entre series, en el bus) y para poner al día lo que llegó de WhatsApp.
import { verAdjuntos } from '../adjuntos.js';
import * as almacen from '../almacen.js';
import { clave } from '../etiquetas.js';
import { hora, nombreDia } from '../fechas.js';
import { conEtiquetas } from '../notas.js';
import { avisar, h, intentar, moverAPapelera, selectorEstado, textoVivo } from '../ui.js';

const saltadas = new Set(); // solo dura mientras la app está abierta

export function vistaOrdenar(raiz) {
  let actual = null;
  let ocupado = false; // para que el aviso de cambio no redibuje a mitad de un paso
  function pintar() {
    if (ocupado) return;
    const pendientes = almacen.vivas().filter((n) => !n.etiquetas.length);
    const n = pendientes.find((x) => !saltadas.has(x.id));
    if (n && n === actual) return;
    actual = n;
    if (!n) {
      raiz.replaceChildren(h('h1', {}, pendientes.length ? 'Llegaste al final' : 'Todo tiene etiqueta'),
        h('p', {}, pendientes.length ? `Quedan ${pendientes.length} que saltaste.` : 'Cuando guardes notas sin etiqueta, podrás ordenarlas aquí.'),
        h('div', { class: 'acciones' },
          pendientes.length ? h('button', { type: 'button', class: 'boton principal', onclick: () => { saltadas.clear(); pintar(); } }, 'Volver a verlas') : '',
          h('a', { class: 'boton', href: '#/' }, 'Escribir')));
      return;
    }
    const elegidas = new Set();
    let { estado } = n;
    const siguiente = h('button', { type: 'button', class: 'boton principal', onclick: intentar(async () => {
      const nuevas = [...elegidas, ...nueva.value.trim().split(/[\s,]+/).filter(Boolean)];
      const texto = conEtiquetas(n.texto, nuevas);
      if (texto === n.texto) { avisar('Elige una etiqueta, o salta esta nota'); return; }
      ocupado = true;
      try { await almacen.cambiar(n.id, { texto, estado }); } finally { ocupado = false; }
      avisar('Ordenada', { texto: 'Deshacer', accion: intentar(() => almacen.cambiar(n.id, { texto: n.texto, estado: n.estado })) });
      pintar();
      scrollTo(0, 0);
    }) }, 'Guardar y seguir');
    const nueva = h('input', {
      class: 'campo', placeholder: 'Otra etiqueta', 'aria-label': 'Otra etiqueta', autocapitalize: 'none', autocomplete: 'off',
      onkeydown: (e) => { if (e.key === 'Enter') siguiente.click(); },
    });
    raiz.replaceChildren(
      h('div', { class: 'cabecera' }, h('h1', {}, 'Ordenar'), h('span', { class: 'nota-suave' }, `Quedan ${pendientes.length}`)),
      h('article', { class: 'reencuentro' }, h('p', { class: 'nota-suave' }, `${nombreDia(n.creada)}, ${hora(n.creada)}`),
        n.texto && h('div', { class: 'cuerpo' }, textoVivo(n.texto)), verAdjuntos(n.adjuntos)),
      h('div', { class: 'fila-etiquetas envuelta', role: 'group', 'aria-label': 'Etiquetas' },
        almacen.etiquetasConocidas().slice(0, 16).map((e) => h('button', {
          type: 'button', class: 'etiqueta', 'aria-pressed': 'false',
          onclick: (ev) => {
            const puesta = [...elegidas].some((x) => clave(x) === e.clave);
            if (puesta) elegidas.delete(e.etiqueta); else elegidas.add(e.etiqueta);
            ev.currentTarget.setAttribute('aria-pressed', String(!puesta));
          },
        }, `#${e.etiqueta}`))),
      nueva, selectorEstado(estado, (e) => { estado = e; }),
      h('div', { class: 'acciones' }, siguiente,
        h('button', { type: 'button', class: 'boton', onclick: () => { saltadas.add(n.id); pintar(); } }, 'Saltar'),
        h('button', { type: 'button', class: 'boton texto peligro', onclick: intentar(() => moverAPapelera(n.id)) }, 'Papelera')));
  }
  pintar();
  return { pintar };
}
