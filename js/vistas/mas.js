// Más: ordenar, importar, exportar, papelera y preferencias.
import { recuperar } from '../acciones.js';
import { actualizar, hayActualizacion } from '../actualizacion.js';
import { archivosDeNotas, registroDe } from '../adjuntos.js';
import * as almacen from '../almacen.js';
import { ajustes } from '../almacen.js';
import { ARCHIVO, elegir, estado as estadoCarpeta, puedeCarpeta, reactivar, soltar } from '../carpeta.js';
import { hacerCopia } from '../copia.js';
import { completarParejas } from '../lazos.js';
import { aDiario, aJSON, aMarkdown, leerJSON, masNuevasAqui, nombreAdjunto, porFusionar } from '../exportar.js';
import { claveDia, haceCuanto, hora } from '../fechas.js';
import { avisar, confirmar, esperando, intentar } from '../avisos.js';
import { filaNota } from '../fila.js';
import { h } from '../h.js';
import { descargar, preguntar } from '../ui.js';
import { VERSION } from '../version.js';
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
  const salud = h('p', { class: 'nota-suave', role: 'status' });
  // Se cuenta lo que hay de verdad en el disco, no lo que la pantalla cree.
  const revisarSalud = () => almacen.saludGuardado().then(({ enDisco, enPantalla, cuando, ms }) => {
    const notas = `${enDisco} ${enDisco === 1 ? 'nota guardada' : 'notas guardadas'} en el disco`;
    salud.className = enDisco === enPantalla ? 'nota-suave' : 'error';
    salud.textContent = enDisco === enPantalla
      ? `Comprobado ahora: ${notas}${cuando ? `. Lo último se guardó a las ${hora(cuando)} y tardó ${ms < 1000 ? `${ms} milisegundos` : `${(ms / 1000).toFixed(1).replace('.', ',')} segundos`}` : ''}.`
      : `En el disco hay ${enDisco} notas y en pantalla ${enPantalla}. Cierra las otras ventanas de Cuaderno y vuelve a abrirlo.`;
  }).catch((e) => { salud.className = 'error'; salud.textContent = `No pude comprobar el disco. ${e.message}`; });
  function pintar() {
    const sin = almacen.vivas().filter((n) => !n.etiquetas.length).length;
    const copia = Number(ajustes.leer('copia', 0));
    const tema = ajustes.leer('tema', 'oscuro');
    raiz.replaceChildren(h('h1', {}, 'Más'),
      h('ul', { class: 'menu' },
        hayActualizacion() ? fila('Actualizar Cuaderno', 'Hay una versión nueva lista. Tus notas y lo que estés escribiendo se conservan', actualizar) : '',
        instalacion ? fila('Instalar Cuaderno', 'Queda como una app, con su propio icono', intentar(async () => { await instalacion.prompt(); instalacion = null; pintar(); })) : '',
        fila('Temas', 'Las reflexiones que hablan de lo mismo, para ordenarlas juntas', '#/temas'),
        fila('Ordenar', sin ? `${sin} ${sin === 1 ? 'nota' : 'notas'} sin etiqueta, de a una` : 'Todas tus notas tienen etiqueta', '#/ordenar'),
        fila('Importar de WhatsApp', 'Desde el chat exportado, con sus fechas', '#/importar'),
        fila('Exportar y copias', copia ? `Última copia: ${haceCuanto(copia)}` : 'Aún no has guardado una copia', '#/exportar'),
        fila('Papelera', `${almacen.papelera().length} ${almacen.papelera().length === 1 ? 'nota' : 'notas'}. No se vacía sola`, '#/papelera')),
      h('div', { class: 'campo-con-titulo' }, h('span', {}, 'Apariencia'),
        h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Apariencia' },
          [['oscuro', 'Oscura'], ['claro', 'Clara'], ['sistema', 'Del sistema']].map(([v, t]) => h('button', {
            type: 'button', 'aria-pressed': String(v === tema),
            onclick: () => { ajustes.poner('tema', v); window.aplicarTema(v); pintar(); },
          }, t)))),
      hayVoz ? h('label', { class: 'opcion' }, h('input', {
        type: 'checkbox', checked: vozAceptada(), onchange: async (e) => { if (e.target.checked) await pedirPermiso(); else ajustes.poner('voz', 'no'); pintar(); },
      }), h('span', {}, 'Dictar con el navegador', h('br'), h('span', { class: 'nota-suave' }, 'Añade un botón que convierte tu voz en texto y sigue escuchando hasta que lo detengas. En Chrome, el audio se envía a los servidores de Google. Las notas de voz y el micrófono de tu teclado no usan esta función.'))) : '',
      h('div', { class: 'bloque' }, h('h2', {}, 'Tus notas'), salud, seguro, h('p', { class: 'nota-suave' }, `Cuaderno ${VERSION}`)));
  }
  pintar();
  revisarSalud();
  Promise.all([navigator.storage?.persisted?.(), navigator.storage?.estimate?.()]).then(([p, e]) => {
    const mb = (e?.usage ?? 0) / 1048576;
    seguro.textContent = `Tus notas están solo en este dispositivo, sin cifrar. ${p
      ? 'El navegador se comprometió a no borrarlas para liberar espacio, pero desinstalar la app o borrar los datos del sitio sí las elimina.'
      : 'El navegador podría borrarlas si se queda sin espacio: instala la app y guarda copias.'} Ocupan ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB.`;
  }).catch(console.error);
  return { pintar: () => { pintar(); revisarSalud(); }, alActualizar: pintar };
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
      avisar('Leyendo la copia', null, 0, { tipo: 'espera' });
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
      const previas = almacen.todas();
      const cambios = porFusionar(previas, notas);
      await esperando(() => almacen.guardar(completarParejas(previas, cambios)));
      // Las de aquí más nuevas que solo recibieron conexiones no cuentan como traídas.
      const edicion = new Map(previas.map((n) => [n.id, n.modificada]));
      const traidas = cambios.filter((n) => edicion.get(n.id) !== n.modificada).length;
      const conectadas = cambios.length - traidas;
      const suyas = masNuevasAqui(previas, notas).length;
      confirmar([!cambios.length ? 'La copia no traía nada nuevo' : `Guardado: ${traidas} ${traidas === 1 ? 'nota traída' : 'notas traídas'} de la copia`,
        conectadas && `${conectadas} ${conectadas === 1 ? 'recibió' : 'recibieron'} solo sus conexiones`,
        `${Math.max(0, notas.length - traidas - suyas)} ya estaban al día`,
        suyas && `${suyas} ${suyas === 1 ? 'se quedó como está aquí porque la editaste' : 'se quedaron como están aquí porque las editaste'} después de esa copia`,
        danadas && `${danadas} dañadas no se pudieron leer`].filter(Boolean).join('. '), null, { ms: 15000 });
    }),
  });
  const zip = (nombre, crear) => intentar(async () => {
    const notas = almacen.vivas();
    if (!notas.length) { avisar('Todavía no hay notas para exportar'); return; }
    avisar('Preparando los archivos', null, 0, { tipo: 'espera' });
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
  return { pintar, alCarpeta: pintar };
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
          if (r !== 'si') return;
          await esperando(() => almacen.eliminar(notas.map((n) => n.id)));
          confirmar('Eliminadas para siempre');
        }),
      }, 'Vaciar') : ''),
    notas.length ? h('ul', {}, notas.map((n) => h('li', { class: 'bloque' }, h('ul', {}, filaNota(n, { conDia: true, quieta: true })),
      h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'boton', onclick: () => recuperar([n.id]) }, 'Recuperar')))))
      : h('p', { class: 'nota-suave' }, 'No hay notas en la papelera.'));
  }
  pintar();
  return { pintar };
}
