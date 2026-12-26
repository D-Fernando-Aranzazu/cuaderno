// El domingo: leer la semana sin prisa y dejar una sola idea encendida.
import { miniatura } from '../adjuntos.js';
import * as almacen from '../almacen.js';
import { ajustes } from '../almacen.js';
import { dibujarCamino } from '../camino.js';
import { claveDia, desdeClave, inicioSemana, rangoSemana, sumarDias } from '../fechas.js';
import { icono } from '../iconos.js';
import { REFLEXION, conEtiquetas, crearNota, esReflexion } from '../notas.js';
import { diasDesde, notaVieja, resumenSemana } from '../resumen.js';
import { confirmar, guardando } from '../avisos.js';
import { filaNota } from '../fila.js';
import { h } from '../h.js';
import { tarjetaVieja } from './escribir.js';

const notasTexto = (n) => `${n} ${n === 1 ? 'nota' : 'notas'}`;

export function vistaDomingo(raiz, parametros) {
  const ahora = Date.now();
  const actual = inicioSemana(ahora);
  const inicio = Math.min(actual, inicioSemana(desdeClave(parametros.get('semana')) ?? ahora));
  const enlace = (dias) => `#/domingo?semana=${claveDia(sumarDias(inicio, dias))}`;
  // Leer una semana terminada (o el propio domingo) apaga el aviso.
  if (inicio < actual || new Date(ahora).getDay() === 0) {
    if ((ajustes.leer('domingo-visto') ?? '') < claveDia(inicio)) ajustes.poner('domingo-visto', claveDia(inicio));
  }
  let vieja = notaVieja(almacen.vivas(), ahora);

  let porCerrar = null;
  const cierre = h('textarea', { class: 'campo voz', rows: 3, 'aria-label': 'Qué idea de esta semana quieres seguir pensando' });
  const cajaCierre = h('div', { class: 'bloque' },
    h('h2', {}, '¿Qué idea de esta semana quieres seguir pensando?'), cierre,
    h('div', { class: 'acciones' }, h('button', {
      type: 'button', class: 'boton principal',
      onclick: guardando(async () => {
        const texto = cierre.value.trim();
        if (!texto) { cierre.focus(); return; }
        porCerrar ??= crypto.randomUUID(); // reintentar no la guarda dos veces
        await almacen.guardar(crearNota(conEtiquetas(texto, [REFLEXION, 'domingo']), { id: porCerrar, estado: 'retomar' }));
        porCerrar = null;
        if (cierre.value.trim() === texto) cierre.value = '';
        confirmar('Reflexión guardada para retomar');
      }, { detalle: 'Lo que escribiste sigue en el campo.' }),
    }, 'Guardar para retomar')));

  const resumen = h('div', { class: 'vista' });
  const cajaVieja = h('div');
  function pintarVieja() {
    if (vieja) vieja = almacen.obtener(vieja.id);
    if (!vieja || vieja.borrada || !esReflexion(vieja)) vieja = notaVieja(almacen.vivas(), ahora);
    cajaVieja.replaceChildren(vieja
      ? tarjetaVieja(vieja, () => { vieja = notaVieja(almacen.vivas(), ahora, { evitar: vieja.id }); pintarVieja(); })
      : h('p', { class: 'nota-suave' }, 'Cuando tengas reflexiones de hace más de un mes, aquí saldrá una al azar para releer.'));
  }
  const cajaCopia = h('div');

  function pintar() {
    const r = resumenSemana(almacen.vivas(), inicio);
    const maximo = r.conteo[0]?.total ?? 1;
    const abiertos = new Set([...resumen.querySelectorAll('details[open]')].map((d) => d.dataset.grupo));
    const repetidas = r.conteo.filter((c) => c.total > 1).slice(0, 2).map((c) => `#${c.etiqueta}`);
    const frase = !r.total
      ? (inicio === actual ? 'Esta semana el camino está por andar.' : 'Esa semana no dejaste notas.')
      : `Dejaste ${notasTexto(r.total)}${r.reflexiones ? `, ${r.reflexiones === r.total ? (r.total === 1 ? 'una reflexión' : 'todas reflexiones') : `${r.reflexiones} ${r.reflexiones === 1 ? 'de ellas una reflexión' : 'de ellas reflexiones'}`}` : ''}.${repetidas.length ? ` Lo que más volvió fue ${repetidas.join(' y ')}.` : ''}`;
    const grupo = (nombre, notas) => h('details', { 'data-grupo': nombre, open: abiertos.has(nombre) },
      h('summary', {}, `${nombre} (${notas.length})`), h('ul', {}, notas.map((n) => filaNota(n, { conDia: true }))));
    resumen.replaceChildren(
      dibujarCamino(r.porDia), h('p', { class: 'frase' }, frase),
      r.conteo.length ? h('div', { class: 'bloque' }, h('h2', {}, 'Lo que más se repite'),
        h('div', { class: 'barras' }, r.conteo.slice(0, 8).map((c) =>
          h('a', { href: `#/notas?etiqueta=${encodeURIComponent(c.etiqueta)}` },
            h('span', {}, `#${c.etiqueta}`), h('progress', { max: maximo, value: c.total, 'aria-hidden': 'true' }), h('span', {}, String(c.total)))))) : '',
      r.fotos.length ? h('div', { class: 'bloque' }, h('h2', {}, 'Lo que viste'), h('div', { class: 'galeria' }, r.fotos.slice(0, 12).map(({ nota, foto }) =>
        h('a', { href: `#/nota/${encodeURIComponent(nota.id)}`, 'aria-label': 'Abrir la nota de esta foto' }, miniatura(foto))))) : '',
      r.abiertas.length ? h('div', { class: 'bloque' }, h('h2', {}, `Reflexiones abiertas (${r.abiertas.length})`),
        h('p', { class: 'nota-suave' }, 'Toca el círculo para dejarlas para retomar o resueltas.'),
        h('ul', {}, r.abiertas.map((n) => filaNota(n, { conDia: true })))) : '',
      r.abiertasAntes ? h('p', {}, h('a', { href: '#/notas?estado=abierta' }, r.abiertasAntes === 1 ? 'Ver también la abierta de antes' : `Ver también las ${r.abiertasAntes} abiertas de antes`)) : '',
      r.total ? h('div', { class: 'bloque' }, h('h2', {}, 'La semana por etiqueta'),
        h('div', {}, r.grupos.map((g) => grupo(`#${g.etiqueta}`, g.notas)), r.sinEtiqueta.length ? grupo('Sin etiqueta', r.sinEtiqueta) : '')) : '');
    pintarVieja();
    const copia = Number(ajustes.leer('copia', 0));
    const dias = copia ? diasDesde(copia, ahora) : Infinity;
    cajaCopia.replaceChildren(almacen.vivas().length && dias >= 14
      ? h('p', { class: 'nota-suave' }, copia ? `Tu última copia es de hace ${dias} días. ` : 'Todavía no has guardado una copia de tus notas. ',
        h('a', { href: '#/exportar' }, 'Guardar una copia')) : '');
  }

  raiz.replaceChildren(
    h('div', { class: 'cabecera' }, h('h1', {}, `Del ${rangoSemana(inicio)}`),
      h('a', { class: 'boton-icono', href: enlace(-7), 'aria-label': 'Semana anterior', title: 'Semana anterior' }, icono('atras')),
      inicio < actual && h('a', { class: 'boton-icono', href: enlace(7), 'aria-label': 'Semana siguiente', title: 'Semana siguiente' }, icono('adelante'))),
    resumen, h('div', { class: 'bloque' }, h('h2', {}, 'Para releer'), cajaVieja), cajaCierre, cajaCopia);
  pintar();
  return { pintar };
}
