// Más: ordenar, importar, exportar, papelera y preferencias.
import { archivosDeNotas, registroDe } from '../adjuntos.js';
import * as almacen from '../almacen.js';
import { ajustes } from '../almacen.js';
import { ARCHIVO, elegir, estado as estadoCarpeta, puedeCarpeta, reactivar, soltar } from '../carpeta.js';
import { hacerCopia } from '../copia.js';
import { aDiario, aJSON, aMarkdown, leerJSON, nombreAdjunto, porFusionar } from '../exportar.js';
import { claveDia, haceCuanto, hora } from '../fechas.js';
import { avisar, descargar, filaNota, h, intentar, preguntar } from '../ui.js';
import { hayVoz, pedirPermiso, vozAceptada } from '../voz.js';
import { abrirZip, crearZip } from '../zip.js';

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
        type: 'checkbox', checked: vozAceptada(), onchange: async (e) => { if (e.target.checked) await pedirPermiso(); else ajustes.poner('voz', 'no'); pintar(); },
      }), h('span', {}, 'Dictar con el navegador', h('br'), h('span', { class: 'nota-suave' }, 'Añade un botón que convierte tu voz en texto. En Chrome, el audio se envía a los servidores de Google. Las notas de voz y el micrófono de tu teclado no usan esta función.'))) : '',
      seguro);
  }
  pintar();
  Promise.all([navigator.storage?.persisted?.(), navigator.storage?.estimate?.()]).then(([p, e]) => {
    const mb = (e?.usage ?? 0) / 1048576;
    seguro.textContent = `Tus notas están solo en este dispositivo, sin cifrar. ${p
      ? 'El navegador se comprometió a no borrarlas para liberar espacio, pero desinstalar la app o borrar los datos del sitio sí las elimina.'
      : 'El navegador podría borrarlas si se queda sin espacio: instala la app y guarda copias.'} Ocupan ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB.`;
  }).catch(console.error);
  return { pintar };
}

/** Copia automática en una carpeta del dispositivo. */
function pintarCarpeta(caja) {
  const c = estadoCarpeta();
  const al = (f, listo) => intentar(async () => { if (await f()) avisar(listo); });
  const escoger = (texto, clase = '') => h('button', { type: 'button', class: `boton ${clase}`, onclick: al(elegir, `Copia guardada en ${ARCHIVO}`) }, texto);
  const partes = [h('h2', {}, 'Copia automática en una carpeta')];
  if (!puedeCarpeta) {
    partes.push(h('p', { class: 'nota-suave' }, 'Este navegador no puede escribir en carpetas. En Android hace falta Chrome 132 o más reciente. Mientras tanto usa «Guardar copia completa».'));
  } else if (!c.activa) {
    partes.push(h('p', { class: 'nota-suave' }, `Elige una carpeta, por ejemplo una que Syncthing lleve a tu computador. Cuaderno mantendrá ahí ${ARCHIVO} y tus fotos y audios, sin cifrar. Solo escribe copias: no cambia tus notas ni borra nada de la carpeta.`),
      h('div', { class: 'acciones' }, escoger('Elegir carpeta')));
  } else {
    partes.push(h('p', {}, `Carpeta: ${c.nombre}`),
      h('p', { class: c.error ? 'error' : 'nota-suave', role: 'status' }, c.error || (c.ultima
        ? `Última copia: ${haceCuanto(c.ultima)}, ${hora(c.ultima)}.${c.pendiente ? ' Hay cambios sin copiar.' : ''}` : 'Todavía no hay copia.')),
      h('p', { class: 'nota-suave' }, 'Se actualiza sola unos segundos después de cada cambio. Si Android quita el permiso al cerrar la app, Escribir te mostrará un botón para ponerla al día.'),
      h('div', { class: 'acciones' },
        h('button', { type: 'button', class: 'boton', onclick: al(reactivar, 'Copia al día') }, 'Copiar ahora'),
        escoger('Cambiar carpeta', 'texto'),
        h('button', { type: 'button', class: 'boton texto', onclick: intentar(async () => { await soltar(); avisar('Ya no se copia. Lo que hay en la carpeta se queda ahí.'); }) }, 'Dejar de copiar')));
  }
  caja.replaceChildren(...partes);
}

export function vistaExportar(raiz) {
  const hoy = claveDia(Date.now());
  const archivo = h('input', {
    type: 'file', multiple: true, accept: '.zip,.json,application/zip,application/json,image/*,audio/*', class: 'campo', 'aria-label': 'Copia de Cuaderno',
    onchange: intentar(async () => {
      // Un .zip, o el .json de la carpeta de copias junto con sus fotos y audios.
      const elegidos = [...archivo.files];
      if (!elegidos.length) return;
      const f = elegidos.find((x) => /\.(zip|json)$/i.test(x.name)) ?? elegidos[0];
      archivo.value = '';
      const esZip = new Uint8Array(await f.slice(0, 1).arrayBuffer())[0] === 0x50;
      const entradas = new Map(esZip ? (await abrirZip(f)).map((e) => [e.nombre, e.leer])
        : elegidos.filter((x) => x !== f).map((x) => [`archivos/${x.name}`, async () => x]));
      if (esZip && !entradas.has('cuaderno.json')) throw new Error('Este .zip no es una copia de Cuaderno.');
      const { notas, danadas } = leerJSON(await (esZip ? await entradas.get('cuaderno.json')() : f).text());
      // Primero los archivos que falten y después las notas que los usan.
      const presentes = new Set(await almacen.idsArchivos());
      for (const a of notas.flatMap((n) => n.adjuntos)) {
        const leer = entradas.get(`archivos/${nombreAdjunto(a)}`);
        if (!leer || presentes.has(a.id)) continue;
        presentes.add(a.id);
        await almacen.guardarArchivos([await registroDe(a, await leer())]);
      }
      const cambios = porFusionar(almacen.todas(), notas);
      await almacen.guardar(cambios);
      avisar(`${cambios.length} notas traídas de la copia; ${notas.length - cambios.length} ya estaban al día.${danadas ? ` ${danadas} dañadas no se pudieron leer.` : ''}`, null, 9000);
    }),
  });
  const zip = (nombre, crear) => intentar(async () => {
    const notas = almacen.vivas();
    if (!notas.length) { avisar('Todavía no hay notas para exportar'); return; }
    avisar('Preparando los archivos', null, 0);
    const adjuntos = (await archivosDeNotas(notas)).map((a) => ({ nombre: `Cuaderno/adjuntos/${a.nombre}`, contenido: a.blob }));
    descargar(`${nombre}-${hoy}.zip`, await crearZip([...crear(notas), ...adjuntos]), 'application/zip');
    avisar('Descargado');
  });
  const carpeta = h('div', { class: 'bloque' });
  const pintar = () => pintarCarpeta(carpeta);
  pintar();
  raiz.replaceChildren(h('h1', {}, 'Exportar y copias'), carpeta,
    h('ul', { class: 'menu' },
      fila('Guardar copia completa', 'Un .zip con todo: notas, fotos, audios y papelera', hacerCopia),
      fila('Solo el texto, en JSON', 'Más liviano, pero sin fotos ni audios', intentar(async () => {
        descargar(`cuaderno-${hoy}.json`, aJSON(almacen.todas()), 'application/json');
        avisar('Descargado, sin fotos ni audios');
      })),
      fila('Markdown por etiqueta', 'Un archivo por etiqueta, listo para Obsidian', zip('cuaderno-etiquetas', aMarkdown)),
      fila('Markdown por día', 'Para la carpeta Diario de tu bóveda: tus Temas lo encuentran solos', zip('cuaderno-diario', aDiario))),
    h('div', { class: 'bloque' }, h('h2', {}, 'Restaurar o unir una copia'),
      h('p', { class: 'nota-suave' }, 'Suma las notas de la copia a las de este dispositivo. Si una nota está en ambos lados, queda la versión editada más tarde. Así también pasas notas entre el celular y el computador. De la carpeta de copias, elige cuaderno-copia.json junto con las fotos y audios.'), archivo));
  return { pintar };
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
