// Actualizar en el celular con notas ya guardadas: desde la 1.0 y desde la 2.3.0 de verdad,
// sacadas del historial. Nada se borra, nada cambia, y todo sigue entrando en las copias.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearZip, leerZip } from '../../js/zip.js';
import { AVISO, EN_DISCO as base, RAIZ, VISIBLE as visible, boton, esperar, parte, sembrar, versionAnterior } from './arnes.mjs';
import { inventar } from './inventadas.mjs';

const DESDE = process.env.DESDE ?? '2.3.0';
const sitio = versionAnterior({ '1.0': 'v1.0', '2.3.0': '4d359d4' }[DESDE], mkdtempSync(join(tmpdir(), 'cuaderno-sitio-')));
const VIEJA_LISTA = "document.querySelectorAll('#sugerencias button').length > 5";

await parte(`actualizar-${DESDE}`, DESDE === '1.0' ? 8747 : 8748, async ({ c, v, paso }) => {
  const { js, hasta, ir } = v;
  let antes;
  let vieja; // una segunda ventana que no se actualiza
  const publicar = () => { for (const f of ['index.html', 'estilos.css', 'manifest.webmanifest', 'sw.js', 'js', 'iconos']) cpSync(join(RAIZ, f), join(sitio, f), { recursive: true }); };

  await paso(`se usa la ${DESDE}: notas, estados, una foto y un borrador`, async () => {
    await v.abrir('', VIEJA_LISTA);
    if (DESDE === '1.0') {
      await v.escribir('Mi primera nota en la versión anterior #gym');
      await js("document.getElementById('guardar').click()");
      await hasta(`(${base}).then(x => x.length === 1)`);
      assert.equal((await js(base))[0].adjuntos, undefined, 'así guardaba la 1.0');
    } else {
      const notas = inventar(289);
      notas[3].vuelve = '2026-01-01'; notas[3].estado = 'resuelta'; // dada por hecha en la 2.3
      notas[5].fijada = true; notas[8].borrada = Date.now(); notas[12].continua = notas[20].id;
      await js(sembrar(notas));
      await v.abrir('', VIEJA_LISTA);
      // Una foto guardada por la propia 2.3.0, y un estado cambiado con su círculo.
      await js(`(async () => { const l = document.createElement('canvas'); l.width = 300; l.height = 200; l.getContext('2d').fillRect(0, 0, 300, 200);
        const e = await import('./js/vistas/escribir.js'); await e.adjuntar([new File([await new Promise(r => l.toBlob(r))], 'a.png', { type: 'image/png' })]);
        campo.value = 'Con foto #reflexion'; document.getElementById('guardar').click(); })()`);
      await hasta(`(${base}).then(x => x.length === 290)`);
      await ir('#/notas');
      await js("[...document.querySelectorAll('.nota')].find(l => l.textContent.includes('Con foto')).querySelector('.punto').click()");
      await hasta(`(${base}).then(x => x.some(n => n.texto === 'Con foto #reflexion' && n.estado === 'retomar'))`);
      await ir('#/');
    }
    await js("campo.value = 'Borrador a medias'; campo.dispatchEvent(new Event('input'))");
    antes = await js(base);
    await hasta('!!navigator.serviceWorker.controller');
    await hasta('navigator.serviceWorker.getRegistration().then(r => !!r.active && !r.installing)');
    vieja = await c.ventana();
    await vieja.abrir('', VIEJA_LISTA);
    await v.alFrente();
  });

  await paso('llega la versión nueva, se toca Actualizar y no cambia ni una nota', async () => {
    publicar();
    await v.cdp('Page.reload');
    await hasta(`${AVISO}.includes('Hay una versión nueva')`, 'la vieja la ofrece', 15000);
    await v.tocar(boton('Actualizar', '#mensaje'));
    await hasta("document.body.dataset.listo === '1'", 'abre la nueva', 15000);
    assert.deepEqual(await js(base), antes);
    assert.equal(await js('campo.value'), 'Borrador a medias');
    await ir('#/notas'); await ir('#/notas?grupo=reflexion'); await ir('#/temas'); await ir('#/domingo'); await ir('#/mas'); await ir('#/ordenar'); await ir('#/');
    await esperar(300);
    assert.deepEqual(await js(base), antes, 'recorrer la app tampoco cambia nada');
    assert.equal(await js('indexedDB.databases().then(b => b.find(x => x.name === "cuaderno").version)'), 2);
  });

  if (DESDE === '1.0') {
    await paso('una nota de la 1.0 se edita y se pasa a reflexión sin perder nada', async () => {
      await ir('#/notas');
      assert.match(await js(visible), /Mi primera nota en la versión anterior/);
      await v.tocar("document.querySelector('.nota .farol')");
      await hasta(`(${base}).then(x => x[0].texto === 'Mi primera nota en la versión anterior #gym #reflexion' && x[0].adjuntos.length === 0)`);
      await v.tocar(boton('Deshacer', '#mensaje'));
      await hasta(`(${base}).then(x => x[0].texto === 'Mi primera nota en la versión anterior #gym')`);
      assert.deepEqual(await js(base), antes, 'Deshacer la deja como la escribió la 1.0');
    });
  } else {
    await paso('la foto guardada en la 2.3.0 se ve', async () => {
      await ir('#/notas?tipo=foto');
      await hasta("document.querySelector('.galeria img')?.naturalWidth > 0");
    });
    let copia;
    await paso('la copia completa lleva todas las notas, también las simples con estado y la papelera', async () => {
      await ir('#/exportar');
      await v.tocar(boton('Guardar copia completa', '#vista'));
      copia = JSON.parse((await leerZip(new Uint8Array(readFileSync(await c.descargado(/^cuaderno-[\d-]+\.zip$/))), (x) => x === 'cuaderno.json'))[0].contenido);
      assert.equal(copia.app, 'cuaderno');
      assert.equal(copia.version, 2);
      const ordenar = (l) => [...l].sort((a, b) => (a.id < b.id ? -1 : 1));
      assert.deepEqual(ordenar(copia.notas), ordenar(antes));
    });
    await paso('importar el archivo con las etiquetas corregidas: mismos identificadores y gana la editada más tarde', async () => {
      // Una editada en el celular después de la copia, y otra con el estado resuelto antes.
      await js(`import('./js/almacen.js').then(a => a.cambiar('${antes.find((n) => n.id === 'wa-inventada-40').id}', { texto: 'Editada en el celular' }))`);
      const corregidas = copia.notas.map((n) => {
        if (n.id === 'wa-inventada-40') return { ...n, texto: `${n.texto} #corregida`, modificada: n.modificada + 1000 };
        if (/^wa-inventada-\d*[05]$/.test(n.id)) return { ...n, texto: `${n.texto} #corregida`, modificada: n.modificada + 1000 };
        return n;
      });
      const zip = join(c.perfil, 'corregida.zip');
      writeFileSync(zip, Buffer.from(await (await crearZip([{ nombre: 'cuaderno.json', contenido: JSON.stringify({ ...copia, notas: corregidas }) }])).arrayBuffer()));
      await v.archivo('#vista input[type=file]', zip);
      const esperadas = corregidas.filter((n) => n.texto.endsWith('#corregida') && n.id !== 'wa-inventada-40');
      await hasta(`${AVISO}.includes('${esperadas.length} notas traídas')`, 'trae solo las corregidas', 9000);
      assert.match(await js(AVISO), /1 se quedó como está aquí porque la editaste después/);
      const d = Object.fromEntries((await js(base)).map((n) => [n.id, n]));
      assert.equal(Object.keys(d).length, antes.length, 'ni una de más ni de menos');
      assert.ok(esperadas.every((n) => d[n.id].texto === n.texto && d[n.id].etiquetas.includes('corregida') && d[n.id].estado === n.estado));
      assert.equal(d['wa-inventada-40'].texto, 'Editada en el celular');
      assert.ok(antes.filter((n) => !/^wa-inventada-\d*[05]$/.test(n.id)).every((n) => JSON.stringify(d[n.id]) === JSON.stringify(n)), 'las demás, intactas');
      await v.foto('60-importada');
    });
    await paso('una ventana que se quedó en la 2.3.0 y la nueva conviven sin pisarse', async () => {
      const id = 'wa-inventada-41';
      const cambio = (x, cambios) => x.js(`import('./js/almacen.js').then(a => a.cambiar('${id}', ${cambios})).then(() => 1)`);
      const tiene = (campo, valor) => `import('./js/almacen.js').then(a => a.obtener('${id}').${campo} === '${valor}')`;
      assert.equal(await vieja.js("import('./js/almacen.js').then(a => typeof a.cambiarVarias)"), 'undefined', 'de verdad sigue corriendo la 2.3.0');
      await cambio(v, "{ estado: 'resuelta' }");
      await vieja.hasta(tiene('estado', 'resuelta'), 'la vieja se entera');
      await cambio(vieja, "{ texto: 'Desde la 2.3' }");
      await hasta(tiene('texto', 'Desde la 2.3'), 'la nueva se entera');
      const n = (await js(base)).find((x) => x.id === id);
      assert.deepEqual([n.texto, n.estado], ['Desde la 2.3', 'resuelta']);
    });
  }
  await paso('sin errores en la consola', async () => assert.deepEqual(v.errores, []));
}, { sitio, abrir: false });
