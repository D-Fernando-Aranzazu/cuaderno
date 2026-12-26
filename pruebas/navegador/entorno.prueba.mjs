// Prueba en Chrome real: copias, compartir, sin conexión y tamaños de pantalla.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crearZip, leerZip } from '../../js/zip.js';
import { AVISO, EN_DISCO as base, LISTA, RAIZ, VISIBLE as visible, boton, esperar, parte } from './arnes.mjs';

await parte('entorno', 8736, async ({ c, v, paso }) => {
  const { js, hasta, ir, escribir, foto, archivo, cdp, pantalla } = v;
  const { descargado, perfil, url: URL_APP } = c;
  /** Toque de dedo en un botón por su texto. */
  const pulsar = async (texto, donde) => { await hasta(`!!${boton(texto, donde)}`, `botón ${texto}`); await v.tocar(boton(texto, donde)); };

  await js(`(async () => { const a = await import('./js/almacen.js'); const { crearNota } = await import('./js/notas.js');
    await a.guardar(Array.from({ length: 9 }, (_, i) => crearNota('Nota de prueba ' + i + (i % 2 ? ' #gym' : ' #mesa'), { creada: Date.now() - i * 3e7 }))); })()`);
  await paso('exportar JSON y Markdown, y restaurar', async () => {
    await ir('#/exportar');
    await pulsar('Guardar copia completa');
    const copia = await descargado(/^cuaderno-[\d-]+\.zip$/);
    assert.equal(JSON.parse((await leerZip(new Uint8Array(readFileSync(copia)), (x) => x === 'cuaderno.json'))[0].contenido).notas.length, 9);
    await pulsar('Markdown por etiqueta');
    const zip = await leerZip(new Uint8Array(readFileSync(await descargado(/etiquetas.*\.zip$/))));
    assert.ok(zip.some((a) => a.nombre === 'Cuaderno/gym.md'));
    await js(`(${base}).then(async x => (await import('./js/almacen.js')).eliminar(x.map(n => n.id)))`);
    assert.equal(await js(`(${base}).then(x => x.length)`), 0);
    await archivo('#vista input[type=file]', copia);
    await hasta(`(${base}).then(x => x.length === 9)`);
  });
  await paso('compartir desde otra app llega al borrador sin pasar por el servidor', async () => {
    await hasta('!!navigator.serviceWorker.controller', 'service worker activo');
    // Android envía un formulario desde fuera; aquí se levanta la CSP para poder imitarlo.
    await ir('#/');
    await cdp('Page.setBypassCSP', { enabled: true });
    await cdp('Page.reload');
    await hasta(LISTA);
    await js(`(() => { const f = document.createElement('form'); f.method = 'post'; f.enctype = 'multipart/form-data'; f.action = 'compartir';
      const i = document.createElement('input'); i.name = 'text'; i.value = 'Idea compartida'; f.append(i); document.body.append(f); f.submit(); })()`);
    await hasta("window.campo?.value === 'Idea compartida'");
    assert.equal(await js('location.search'), '');
    await cdp('Page.setBypassCSP', { enabled: false });
  });
  await paso('sin servidor ni internet la app abre y guarda', async () => {
    await c.apagar();
    await cdp('Page.navigate', { url: 'about:blank' });
    await cdp('Page.navigate', { url: URL_APP });
    await hasta(LISTA, 'carga sin conexión');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 10)`);
    await c.servir();
  });
  await paso('Chrome la considera instalable', async () => {
    const { installabilityErrors } = await cdp('Page.getInstallabilityErrors');
    assert.deepEqual(installabilityErrors.map((e) => e.errorId).filter((e) => e !== 'in-incognito'), []);
    const m = await cdp('Page.getAppManifest');
    assert.deepEqual(m.errors, []);
  });
  await paso('con 5.000 notas la búsqueda responde en menos de 100 ms', async () => {
    const ms = await js(`(async () => {
      const a = await import('./js/almacen.js'); const { crearNota } = await import('./js/notas.js');
      const notas = Array.from({ length: 5000 }, (_, i) => crearNota('Idea número ' + i + ' sobre el camino y la ciudad #tema' + (i % 40), { creada: Date.now() - i * 7e6 }));
      await a.guardar(notas); location.hash = '#/notas'; await new Promise(r => setTimeout(r, 400));
      const b = document.getElementById('buscar'); const t = performance.now(); b.value = 'numero 4321'; b.dispatchEvent(new Event('input')); b.offsetHeight;
      const ms = performance.now() - t; if (document.querySelectorAll('.nota').length !== 1) throw new Error('no encontró');
      await a.eliminar(notas.map(n => n.id)); return ms; })()`);
    console.log(`  ${ms.toFixed(0)} ms`);
    assert.ok(ms < 100);
  });
  await paso('nada se sale del ancho; con el teclado abierto se ve Guardar', async () => {
    const nota = await js(`(${base}).then(x => '#/nota/' + x[0].id)`);
    await js(`(${base}).then(async x => { const { claveDia } = await import('./js/fechas.js'); await (await import('./js/almacen.js')).cambiar(x[0].id, { vuelve: claveDia(Date.now()) }); })`);
    for (const [ancho, alto] of [[320, 640], [412, 915], [1280, 800]]) {
      await pantalla(ancho, alto, ancho < 900);
      for (const r of ['#/', '#/notas', '#/temas', '#/domingo', '#/mas', '#/importar', '#/exportar', '#/ordenar', nota]) {
        await ir(r);
        assert.doesNotMatch(await js(visible), /\b(false|null|undefined|NaN)\b/, r);
        assert.ok(await js('document.documentElement.scrollWidth <= innerWidth'), `${r} a ${ancho}px`);
      }
    }
    // Con el dictado activado hay cinco botones: redondos, y Guardar dentro del margen.
    await ir('#/');
    await js("document.getElementById('microfono').hidden = false");
    for (const ancho of [320, 360, 399, 400, 412]) {
      await pantalla(ancho, 740, true);
      const m = await js(`(() => { const g = document.getElementById('guardar'); const c = campo.getBoundingClientRect();
        return { dentro: g.getBoundingClientRect().right <= c.right + 1, entero: g.scrollWidth <= g.clientWidth,
          redondos: [...document.querySelectorAll('.boton-redondo')].filter(b => !b.hidden).map(b => b.getBoundingClientRect()).every(r => r.width >= 44 && Math.abs(r.width - r.height) <= 1) }; })()`);
      assert.deepEqual(m, { dentro: true, entero: true, redondos: true }, `barra a ${ancho}px`);
    }
    await js("document.getElementById('microfono').hidden = true");
    await pantalla(1280, 800, false);
    await ir('#/'); await foto('9-computador');
    await pantalla(412, 480, true);
    await js('campo.focus()');
    await escribir('Escribo con el teclado abierto #gym');
    await esperar(150);
    assert.ok(await js("document.getElementById('guardar').getBoundingClientRect().bottom <= innerHeight"));
    await foto('10-teclado');
    await pantalla(412, 915, true);
    await js("window.aplicarTema('claro')");
    await ir('#/domingo'); await foto('11-claro');
    await ir('#/mas'); await foto('12-mas');
  });
  await paso('sin errores en la consola', async () => assert.deepEqual(v.errores, []));
});
