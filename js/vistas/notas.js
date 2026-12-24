// Lista con búsqueda instantánea. El campo de búsqueda no se vuelve a crear al
// filtrar, para que el cursor no salte.
import * as almacen from '../almacen.js';
import { filtrar } from '../busqueda.js';
import { contar, clave } from '../etiquetas.js';
import { desdeClave, inicioDia, nombreDia } from '../fechas.js';
import { ESTADOS, ORDEN_ESTADOS } from '../notas.js';
import { filaNota, h } from '../ui.js';

const PAGINA = 60;

export function vistaNotas(raiz, parametros) {
  const filtro = {
    consulta: parametros.get('q') ?? '',
    estado: parametros.get('estado') ?? '',
    etiqueta: parametros.get('etiqueta') ?? '',
    dia: desdeClave(parametros.get('dia')) ? parametros.get('dia') : '',
  };
  let visibles = PAGINA;

  const buscar = h('input', {
    class: 'campo', type: 'search', value: filtro.consulta, id: 'buscar', enterkeyhint: 'search',
    placeholder: 'Buscar palabras o #etiqueta', 'aria-label': 'Buscar en tus notas', autocomplete: 'off',
    oninput: () => cambiar({ consulta: buscar.value }),
  });
  const estados = h('div', { class: 'fila-etiquetas', role: 'group', 'aria-label': 'Filtrar por estado' });
  const etiquetas = h('div', { class: 'fila-etiquetas', role: 'group', 'aria-label': 'Filtrar por etiqueta' });
  const cuenta = h('p', { class: 'nota-suave', role: 'status' });
  const lista = h('div', { class: 'lista' });
  const final = h('div');

  function cambiar(cambios) {
    Object.assign(filtro, cambios);
    visibles = PAGINA;
    const p = new URLSearchParams();
    if (filtro.consulta) p.set('q', filtro.consulta);
    ['estado', 'etiqueta', 'dia'].forEach((k) => filtro[k] && p.set(k, filtro[k]));
    // Se anota en la dirección para que «atrás» devuelva a la misma búsqueda.
    history.replaceState(null, '', `#/notas${p.size ? `?${p}` : ''}`);
    pintar();
  }

  function pintar() {
    const vivas = almacen.vivas();
    const { estado, ...sinEstado } = filtro;
    const base = filtrar(vivas, sinEstado);
    const halladas = estado ? base.filter((n) => n.estado === estado) : base;

    const foco = document.activeElement?.dataset?.filtro;
    estados.replaceChildren(...['', ...ORDEN_ESTADOS].map((e) => h('button', {
      type: 'button', class: 'etiqueta', 'aria-pressed': String(estado === e), 'data-filtro': `e:${e}`,
      onclick: () => cambiar({ estado: e }),
    }, e && h('span', { class: `marca ${e}` }), e ? ESTADOS[e] : 'Todas',
    h('small', {}, String(e ? base.filter((n) => n.estado === e).length : base.length)))));

    const conteo = contar(vivas);
    const activa = conteo.find((c) => c.clave === clave(filtro.etiqueta));
    const orden = [...(activa ? [activa] : []), ...conteo.filter((c) => c !== activa)].slice(0, 30);
    etiquetas.hidden = !orden.length;
    etiquetas.replaceChildren(
      ...(filtro.dia ? [h('button', { type: 'button', class: 'etiqueta', 'aria-pressed': 'true', onclick: () => cambiar({ dia: '' }) }, nombreDia(desdeClave(filtro.dia)), h('small', {}, 'quitar'))] : []),
      ...orden.map((c) => h('button', {
        type: 'button', class: 'etiqueta', 'aria-pressed': String(c === activa), 'data-filtro': `t:${c.clave}`,
        onclick: () => cambiar({ etiqueta: c === activa ? '' : c.etiqueta }),
      }, `#${c.etiqueta}`, h('small', {}, String(c.total)))));
    if (filtro.dia) etiquetas.hidden = false;
    if (foco) raiz.querySelector(`[data-filtro="${CSS.escape(foco)}"]`)?.focus();

    const filtrando = filtro.consulta.trim() || estado || filtro.etiqueta || filtro.dia;
    cuenta.hidden = !filtrando || !halladas.length;
    cuenta.textContent = `${halladas.length} ${halladas.length === 1 ? 'nota' : 'notas'}`;

    const bloques = [];
    let dia = null;
    let ul;
    for (const n of halladas.slice(0, visibles)) {
      if (inicioDia(n.creada) !== dia) {
        dia = inicioDia(n.creada);
        ul = h('ul');
        bloques.push(h('h2', {}, nombreDia(dia)), ul);
      }
      ul.append(filaNota(n));
    }
    if (!halladas.length) {
      bloques.push(h('p', { class: 'nota-suave' }, filtrando
        ? 'Ninguna nota coincide. Prueba con menos palabras o quita un filtro.'
        : 'Aquí aparecerán tus notas, de la más nueva a la más vieja.'));
      if (!vivas.length) bloques.push(h('p', { class: 'acciones' }, h('a', { class: 'boton principal', href: '#/' }, 'Escribir la primera'), h('a', { class: 'boton', href: '#/importar' }, 'Importar de WhatsApp')));
    }
    lista.replaceChildren(...bloques);
    final.replaceChildren(...(halladas.length > visibles
      ? [h('button', { type: 'button', class: 'boton', onclick: () => { visibles += PAGINA; pintar(); } }, 'Ver más')] : []));
  }

  // Al acercarse al final se cargan más, sin tener que tocar el botón.
  const vigia = new IntersectionObserver((e) => {
    if (e[0].isIntersecting && final.childElementCount) { visibles += PAGINA; pintar(); }
  }, { rootMargin: '600px' });

  raiz.replaceChildren(h('h1', { hidden: true }, 'Notas'), h('div', { class: 'buscador' }, buscar, estados, etiquetas), cuenta, lista, final);
  pintar();
  vigia.observe(final);
  return { pintar, cerrar: () => vigia.disconnect() };
}
