// Más: ordenar, importar, exportar, papelera y preferencias.
import * as almacen from '../almacen.js';
import { ajustes } from '../almacen.js';
import { aDiario, aJSON, aMarkdown, leerJSON, porFusionar } from '../exportar.js';
import { claveDia, haceCuanto } from '../fechas.js';
import { avisar, descargar, filaNota, h, intentar, preguntar } from '../ui.js';
import { hayVoz, vozAceptada } from '../voz.js';
import { crearZip } from '../zip.js';

let instalacion = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); instalacion = e; });
addEventListener('appinstalled', () => { instalacion = null; });

const fila = (titulo, detalle, destino) => h('li', {}, typeof destino === 'string'
  ? h('a', { href: destino }, titulo, h('small', {}, detalle))
  : h('button', { type: 'button', onclick: destino }, titulo, h('small', {}, detalle)));

export function vistaMas(raiz) {
  const seguro = h('p', { class: 'nota-suave' });
  function pintar() {
    const sin = almacen.vivas().filter((n) => !n.etiquetas.length).length;
    const copia = Number(ajustes.leer('copia', 0));
    const tema = ajustes.leer('tema', 'oscuro');
    raiz.replaceChildren(h('h1', {}, 'Más'),
      h('ul', { class: 'menu' },
        instalacion ? fila('Instalar Cuaderno', 'Queda como una app, con su propio icono', intentar(async () => { await instalacion.prompt(); instalacion = null; pintar(); })) : '',
        fila('Ordenar', sin ? `${sin} ${sin === 1 ? 'nota' : 'notas'} sin etiqueta, de a una` : 'Todas tus notas tienen etiqueta', '#/ordenar'),
        fila('Importar de WhatsApp', 'Desde el chat exportado, con sus fechas', '#/importar'),
        fila('Exportar y copias', copia ? `Última copia: ${haceCuanto(copia)}` : 'Aún no has guardado una copia', '#/exportar'),
        fila('Papelera', `${almacen.papelera().length} notas. No se vacía sola`, '#/papelera')),
      h('div', { class: 'campo-con-titulo' }, h('span', {}, 'Apariencia'),
        h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Apariencia' },
          [['oscuro', 'Oscura'], ['claro', 'Clara'], ['sistema', 'Del sistema']].map(([v, t]) => h('button', {
            type: 'button', 'aria-pressed': String(v === tema),
            onclick: () => { ajustes.poner('tema', v); window.aplicarTema(v); pintar(); },
          }, t)))),
      hayVoz ? h('label', { class: 'opcion' }, h('input', {
        type: 'checkbox', checked: vozAceptada(), onchange: (e) => ajustes.poner('voz', e.target.checked ? 'si' : 'no'),
      }), h('span', {}, 'Dictar con el navegador', h('br'), h('span', { class: 'nota-suave' }, 'En Chrome, el audio se envía a los servidores de Google. El micrófono de tu teclado no usa esta función.'))) : '',
      seguro);
  }
  pintar();
  navigator.storage?.persisted?.().then((p) => {
    seguro.textContent = `Tus notas están solo en este dispositivo, sin cifrar. ${p
      ? 'El navegador se comprometió a no borrarlas para liberar espacio, pero desinstalar la app o borrar los datos del sitio sí las elimina.'
      : 'El navegador podría borrarlas si se queda sin espacio: instala la app y guarda copias.'}`;
  });
  return { pintar };
}

export function vistaExportar(raiz) {
  const hoy = claveDia(Date.now());
  const archivo = h('input', {
    type: 'file', accept: '.json,application/json', class: 'campo', 'aria-label': 'Copia en JSON',
    onchange: intentar(async () => {
      const f = archivo.files[0];
      if (!f) return;
      archivo.value = '';
      const { notas, danadas } = leerJSON(await f.text());
      const cambios = porFusionar(almacen.todas(), notas);
      if (cambios.length) await almacen.guardar(cambios);
      avisar(`${cambios.length} notas traídas de la copia; ${notas.length - cambios.length} ya estaban al día.${danadas ? ` ${danadas} dañadas no se pudieron leer.` : ''}`, null, 9000);
    }),
  });
  const zip = (nombre, crear) => intentar(async () => {
    const notas = almacen.vivas();
    if (!notas.length) { avisar('Todavía no hay notas para exportar'); return; }
    descargar(`${nombre}-${hoy}.zip`, crearZip(crear(notas)), 'application/zip');
  });
  raiz.replaceChildren(h('h1', {}, 'Exportar y copias'),
    h('ul', { class: 'menu' },
      fila('Guardar copia completa', 'JSON con todo, incluidos los estados y la papelera', intentar(async () => {
        descargar(`cuaderno-${hoy}.json`, aJSON(almacen.todas()), 'application/json');
        ajustes.poner('copia', String(Date.now()));
        avisar('Copia descargada. Guárdala fuera del celular.');
      })),
      fila('Markdown por etiqueta', 'Un archivo por etiqueta, listo para Obsidian', zip('cuaderno-etiquetas', aMarkdown)),
      fila('Markdown por día', 'Para la carpeta Diario de tu bóveda: tus Temas lo encuentran solos', zip('cuaderno-diario', aDiario))),
    h('div', { class: 'bloque' }, h('h2', {}, 'Restaurar o unir una copia'),
      h('p', { class: 'nota-suave' }, 'Suma las notas de la copia a las de este dispositivo. Si una nota está en ambos lados, queda la versión editada más tarde. Así también pasas notas entre el celular y el computador.'), archivo));
  return {};
}

export function vistaPapelera(raiz) {
  function pintar() {
    const notas = almacen.papelera();
    raiz.replaceChildren(h('div', { class: 'cabecera' }, h('h1', {}, 'Papelera'),
      notas.length ? h('button', {
        type: 'button', class: 'boton texto peligro',
        onclick: intentar(async () => {
          const r = await preguntar(`¿Eliminar ${notas.length} ${notas.length === 1 ? 'nota' : 'notas'} para siempre?`, 'Esto no se puede deshacer.',
            [{ texto: 'Conservar', valor: 'no' }, { texto: 'Eliminar', valor: 'si', clase: 'peligro' }]);
          if (r === 'si') await almacen.eliminar(notas.map((n) => n.id));
        }),
      }, 'Vaciar') : ''),
    notas.length ? h('ul', {}, notas.map((n) => h('li', { class: 'bloque' }, h('ul', {}, filaNota(n, { conDia: true })),
      h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'boton', onclick: intentar(() => almacen.cambiar(n.id, { borrada: null })) }, 'Recuperar')))))
      : h('p', { class: 'nota-suave' }, 'No hay notas en la papelera.'));
  }
  pintar();
  return { pintar };
}
