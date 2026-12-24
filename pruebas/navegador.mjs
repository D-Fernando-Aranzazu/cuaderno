// Prueba de punta a punta en Chrome real, sin librerías: npm run test-navegador
// Usa un perfil temporal: no toca tus notas ni tu Chrome.
// Dos partes independientes que corren a la vez: «uso» (escribir, importar, ordenar)
// y «entorno» (copias, compartir, sin conexión, tamaños de pantalla).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerZip } from '../js/zip.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const PARTE = process.argv[2];
if (!PARTE) {
  const salidas = await Promise.all(['uso', 'entorno'].map((parte) => new Promise((r) => {
    spawn(process.execPath, [fileURLToPath(import.meta.url), parte], { stdio: 'inherit' }).on('close', r);
  })));
  process.exit(salidas.some(Boolean) ? 1 : 0);
}
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((r) => r && existsSync(r));
if (!CHROME) throw new Error('No encuentro Chrome. Indica la ruta en la variable CHROME.');
const PUERTO = PARTE === 'uso' ? 8735 : 8736;
const URL_APP = `http://localhost:${PUERTO}/`;
const perfil = mkdtempSync(join(tmpdir(), 'cuaderno-'));
const descargas = join(perfil, 'descargas');
mkdirSync(descargas);
mkdirSync(join(RAIZ, 'capturas'), { recursive: true });
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const servir = async () => {
  const p = spawn(process.execPath, [join(RAIZ, 'herramientas/servidor.mjs')], { env: { ...process.env, PUERTO } });
  await new Promise((r) => p.stdout.once('data', r));
  return p;
};
let servidor = await servir();
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}/perfil`, '--no-first-run', '--no-default-browser-check', 'about:blank']);
const extremo = await new Promise((r) => {
  let s = '';
  chrome.stderr.on('data', (d) => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) r(m[0]); });
});
const ws = new WebSocket(extremo);
await new Promise((r) => { ws.onopen = r; });
let n = 0;
const pendientes = new Map();
const errores = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { const p = pendientes.get(m.id); pendientes.delete(m.id); if (m.error) p.no(new Error(m.error.message)); else p.si(m.result); }
  if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errores.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
};
let sesion;
const cdp = (method, params = {}) => new Promise((si, no) => { const id = ++n; pendientes.set(id, { si, no }); ws.send(JSON.stringify({ id, method, params, sessionId: sesion })); });
const { targetInfos } = await cdp('Target.getTargets');
sesion = (await cdp('Target.attachToTarget', { targetId: targetInfos.find((t) => t.type === 'page').targetId, flatten: true })).sessionId;
for (const d of ['Page', 'Runtime', 'Log', 'DOM']) await cdp(`${d}.enable`);
await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: descargas });

const js = async (expresion) => {
  const r = await cdp('Runtime.evaluate', { expression: expresion, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const hasta = async (expresion, que = expresion) => {
  for (let i = 0; i < 80; i++) { try { if (await js(expresion)) return; } catch { /* aún navegando */ } await esperar(60); }
  throw new Error(`No ocurrió: ${que}`);
};
const pantalla = (width, height, mobile) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
const foto = async (nombre) => { await esperar(250); const { data } = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(RAIZ, 'capturas', `${nombre}.png`), Buffer.from(data, 'base64')); };
const escribir = (text) => cdp('Input.insertText', { text });
const boton = (texto, donde = 'body') => `[...document.querySelectorAll('${donde} button, ${donde} a')].find(b => b.textContent.trim().startsWith(${JSON.stringify(texto)}) && b.checkVisibility())`;
const tocar = async (texto, donde) => { await hasta(`!!${boton(texto, donde)}`, `botón ${texto}`); await js(`${boton(texto, donde)}.click()`); };
const ir = async (hash) => { await js(`location.hash = '${hash}'`); await esperar(120); };
const visible = "document.querySelector('.vista:not([hidden])').innerText";
const base = "new Promise((r,e)=>{const p=indexedDB.open('cuaderno',1);p.onerror=e;p.onsuccess=()=>{const q=p.result.transaction('notas').objectStore('notas').getAll();q.onsuccess=()=>{p.result.close();r(q.result)}}})";
const archivo = async (selector, ruta) => {
  const { result } = await cdp('Runtime.evaluate', { expression: `document.querySelector('${selector}')` });
  await cdp('DOM.setFileInputFiles', { files: [ruta], objectId: result.objectId });
};
const descargado = async (patron) => {
  for (let i = 0; i < 80; i++) { const f = readdirSync(descargas).find((x) => patron.test(x)); if (f) { await esperar(150); return join(descargas, f); } await esperar(60); }
  throw new Error(`No se descargó ${patron}`);
};
let hechas = 0;
const paso = async (nombre, f) => {
  try { await f(); hechas += 1; console.log(`✔ ${nombre}`); } catch (e) { await foto(`error-${PARTE}`).catch(() => {}); throw new Error(`✖ ${nombre}\n${e.stack}`); }
};

let codigo = 0;
try {
  await pantalla(412, 915, true);
  await cdp('Page.navigate', { url: URL_APP });
  await hasta("document.querySelectorAll('#sugerencias button').length > 5", 'carga');

  if (PARTE === 'uso') {
  await paso('al abrir, el cursor ya está en el campo', async () => {
    assert.equal(await js('document.activeElement.id'), 'campo');
    await foto('1-escribir-vacio');
  });
  await paso('escribir y guardar con un toque deja la nota en disco y el campo listo', async () => {
    await escribir('Press inclinado 50 lb: 12, 9, 8 #gym');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 1)`);
    assert.equal(await js('campo.value'), '');
    assert.equal(await js('document.activeElement.id'), 'campo');
    assert.equal(await js("document.querySelectorAll('#camino-semana .huella').length"), 1);
  });
  await paso('sugiere etiquetas usadas y las completa', async () => {
    await escribir('Hoy subo peso #gy');
    await hasta(`${boton('#gym', '#sugerencias')} && true`);
    await tocar('#gym', '#sugerencias');
    assert.equal(await js('campo.value'), 'Hoy subo peso #gym ');
  });
  await paso('muestra lo último en esa etiqueta', async () => {
    assert.match(await js("document.getElementById('ultima').innerText"), /Lo último en #gym[\s\S]*50 lb/);
    await foto('2-escribir-gym');
  });
  await paso('el borrador sobrevive al cierre de la app', async () => {
    await cdp('Page.reload');
    await hasta("window.campo?.value === 'Hoy subo peso #gym '", 'borrador recuperado');
    await hasta("document.querySelectorAll('#sugerencias button').length > 5");
  });
  await paso('Deshacer devuelve el texto al campo', async () => {
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 2)`);
    await tocar('Deshacer', '#mensaje');
    await hasta("campo.value === 'Hoy subo peso #gym'");
    assert.equal(await js(`(${base}).then(x => x.length)`), 1);
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 2)`);
  });
  await paso('el texto de una nota nunca se ejecuta como HTML', async () => {
    await escribir('<img src=x onerror="window.mal=1"> <b>no</b> #mesa');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 3)`);
    await ir('#/notas');
    assert.equal(await js("document.querySelectorAll('.nota img, .nota b').length"), 0);
    assert.equal(await js('window.mal'), undefined);
  });
  await paso('importar pegando: fechas mes/día, vista previa y sin duplicados', async () => {
    const chat = readFileSync(join(RAIZ, 'pruebas/ejemplos/android-mes-dia.txt'), 'utf8');
    await ir('#/importar');
    await js("document.querySelector('#vista textarea').focus()");
    await escribir(chat);
    await hasta(`${boton('Importar 5')} && true`);
    assert.equal(await js("document.querySelector('#vista select').value"), 'mda');
    assert.match(await js(visible), /13 de noviembre de 2025, 21:05/);
    assert.doesNotMatch(await js(visible), /\b(false|null|undefined|NaN)\b/);
    await foto('3-importar');
    await tocar('Importar 5');
    await hasta(`${visible}.includes('5 notas importadas')`);
    await ir('#/mas'); await ir('#/importar');
    await archivo('#vista input[type=file]', join(RAIZ, 'pruebas/ejemplos/android-mes-dia.txt'));
    await tocar('Importar 5');
    await hasta(`${visible}.includes('No había nada nuevo')`);
    assert.equal(await js(`(${base}).then(x => x.length)`), 8);
  });
  await paso('búsqueda instantánea por texto (sin tildes) y etiqueta', async () => {
    await ir('#/notas');
    await js("document.getElementById('buscar').focus()");
    await escribir('caminando #refle');
    assert.equal(await js("document.querySelectorAll('.nota').length"), 1);
    assert.equal(await js('document.activeElement.id'), 'buscar');
    await ir('#/notas?etiqueta=gym');
    assert.equal(await js("document.querySelectorAll('.nota').length"), 3);
    await foto('4-notas');
  });
  await paso('el círculo cambia el estado y se puede filtrar por él', async () => {
    await js("document.querySelector('.nota .punto').click()");
    await hasta("document.querySelector('.nota .marca.retomar') && true");
    await ir('#/notas?estado=retomar');
    assert.equal(await js("document.querySelectorAll('.nota').length"), 1);
  });
  await paso('editar guarda solo, y continuar enlaza las dos ideas', async () => {
    await js("document.querySelector('.nota .pie a').click()");
    await hasta("document.querySelector('#vista textarea') && true");
    await js("(t => { t.focus(); t.setSelectionRange(t.value.length, t.value.length); })(document.querySelector('#vista textarea'))");
    await escribir(' y descanso');
    await hasta(`${visible}.includes('Cambios guardados')`);
    await foto('5-nota');
    await tocar('Continuar la idea');
    await hasta("!document.getElementById('continuacion').hidden");
    await escribir('La siguiente vez, menos peso');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.some(n => n.continua))`);
    assert.ok(await js(`(${base}).then(x => x.some(n => n.texto.endsWith('y descanso')))`));
  });
  await paso('ordenar pone etiquetas a las notas sueltas', async () => {
    await ir('#/ordenar');
    await tocar('#gym', '#vista');
    await foto('6-ordenar');
    await tocar('Guardar y seguir');
    await hasta(`(${base}).then(x => x.some(n => n.texto === 'La siguiente vez, menos peso #gym'))`);
  });
  await paso('domingo: conteo, abiertas, grupos y nota vieja', async () => {
    await ir('#/domingo');
    const t = await js(visible);
    assert.match(t, /Dejaste 4 notas\. Lo que más volvió fue #gym/);
    assert.match(t, /Siguen abiertas \(3\)/);
    assert.match(t, /Pensabas esto hace 1 año/);
    await foto('7-domingo');
    await js('scrollTo(0, 900)');
    await foto('8-domingo-abajo');
  });
  await paso('papelera: mover, recuperar', async () => {
    const id = await js(`(${base}).then(x => x.find(n => n.texto.includes('<img')).id)`);
    await ir(`#/nota/${id}`);
    await tocar('Mover a la papelera');
    await hasta(`(${base}).then(x => x.some(n => n.borrada))`);
    await ir('#/papelera');
    await tocar('Recuperar', '#vista');
    await hasta(`(${base}).then(x => !x.some(n => n.borrada))`);
  });
  } else {
  await js(`(async () => { const a = await import('./js/almacen.js'); const { crearNota } = await import('./js/notas.js');
    await a.guardar(Array.from({ length: 9 }, (_, i) => crearNota('Nota de prueba ' + i + (i % 2 ? ' #gym' : ' #mesa'), { creada: Date.now() - i * 3e7 }))); })()`);
  await paso('exportar JSON y Markdown, y restaurar', async () => {
    await ir('#/exportar');
    await tocar('Guardar copia completa');
    const copia = await descargado(/^cuaderno-[\d-]+\.json$/);
    assert.equal(JSON.parse(readFileSync(copia, 'utf8')).notas.length, 9);
    await tocar('Markdown por etiqueta');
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
    await hasta("document.querySelectorAll('#sugerencias button').length > 5");
    await js(`(() => { const f = document.createElement('form'); f.method = 'post'; f.enctype = 'multipart/form-data'; f.action = 'compartir';
      const i = document.createElement('input'); i.name = 'text'; i.value = 'Idea compartida'; f.append(i); document.body.append(f); f.submit(); })()`);
    await hasta("window.campo?.value === 'Idea compartida'");
    assert.equal(await js('location.search'), '');
    await cdp('Page.setBypassCSP', { enabled: false });
  });
  await paso('sin servidor ni internet la app abre y guarda', async () => {
    servidor.kill();
    await esperar(200);
    await cdp('Page.navigate', { url: 'about:blank' });
    await cdp('Page.navigate', { url: URL_APP });
    await hasta("document.querySelectorAll('#sugerencias button').length > 5", 'carga sin conexión');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 10)`);
    servidor = await servir();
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
    for (const [ancho, alto] of [[320, 640], [412, 915], [1280, 800]]) {
      await pantalla(ancho, alto, ancho < 900);
      for (const r of ['#/', '#/notas', '#/domingo', '#/mas', '#/importar', '#/exportar', '#/ordenar']) {
        await ir(r);
        assert.doesNotMatch(await js(visible), /\b(false|null|undefined|NaN)\b/, r);
        assert.ok(await js('document.documentElement.scrollWidth <= innerWidth'), `${r} a ${ancho}px`);
      }
    }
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
  }
  await paso('sin errores en la consola', async () => assert.deepEqual(errores, []));
  console.log(`\n${hechas} comprobaciones correctas (${PARTE}). Imágenes en capturas/`);
} catch (e) {
  codigo = 1;
  console.error(e.message, errores);
} finally {
  await cdp('Browser.close').catch(() => {});
  servidor.kill();
  await esperar(500);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* lo limpia el sistema */ }
  process.exit(codigo);
}
