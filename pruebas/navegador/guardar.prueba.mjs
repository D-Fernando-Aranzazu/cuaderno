// Guardar de verdad. Cada caso reproduce una forma en que la 2.3.0 no guardaba o no lo decía:
//   CUADERNO=/ruta/a/la/2.3.0 node pruebas/navegador/guardar.prueba.mjs   → debe fallar
//   node pruebas/navegador/guardar.prueba.mjs                              → debe pasar
// El disco se ocupa, se rompe o se frena de verdad (otra transacción abierta, cuota llena,
// conexión cerrada); lo que se mira es la pantalla y lo que quedó escrito, no el código.
import assert from 'node:assert/strict';
import { AVISO, EN_DISCO as base, boton, esperar, parte, sembrar } from './arnes.mjs';
import { inventar } from './inventadas.mjs';

// Una conexión aparte que mantiene ocupadas las notas, como lo haría otra ventana a medio guardar.
const OCUPAR = `(() => { const p = indexedDB.open('cuaderno'); p.onsuccess = () => { window.ocupar = (ms) => { window.libre = false;
  const s = p.result.transaction(['notas', 'archivos'], 'readwrite').objectStore('notas'); const fin = performance.now() + ms;
  const seguir = () => { s.get('x').onsuccess = () => { if (performance.now() < fin && !window.libre) seguir(); }; }; seguir(); }; }; })()`;
const notas = inventar(300);
const reflexion = notas.find((n) => n.etiquetas.includes('reflexion') && n.estado === 'retomar');
const enDisco = (id = reflexion.id) => `(${base}).then(x => x.find(n => n.id === '${id}'))`;
const MARCADA = "document.querySelector('.segmentos[aria-label=Estado] [aria-pressed=true]').textContent";
const LISTO = "document.body.dataset.listo || document.querySelectorAll('#sugerencias button').length > 5"; // también en la 2.3.0
const BORRADOR = "localStorage.getItem('cuaderno:borrador')";

// Los fallos se acumulan: así una sola corrida contra la 2.3.0 los muestra todos.
await parte('guardar', Number(process.env.PUERTO_APP ?? 8740), async ({ c, v, paso: exigir }) => {
  const { js, hasta, ir, escribir } = v;
  const fallas = [];
  const paso = (que, f) => (process.env.CUADERNO ? exigir(que, f).catch(async (e) => { fallas.push(que); console.log(`✖ ${que}: ${e.message.split('\n')[1]}`); await preparar(); }) : exigir(que, f));
  const preparar = async () => {
    await v.alFrente();
    await v.abrir('', LISTO);
    await js(sembrar(notas));
    await js("localStorage.clear()");
    await v.abrir('', LISTO);
    await js(OCUPAR);
    await hasta('!!window.ocupar');
  };
  const abrirNota = async (id = reflexion.id) => { await ir(`#/nota/${id}`); await hasta("!!document.querySelector('#vista textarea')"); };
  await preparar();

  await paso('cambiar el estado: se confirma en pantalla y solo cuando ya está en el disco', async () => {
    await abrirNota();
    await js('ocupar(1500)');
    await v.tocar(boton('Resuelta', '#vista'));
    await esperar(300);
    assert.equal(await js(MARCADA), 'Para retomar', 'mientras el disco no confirma, no se da por hecho');
    assert.doesNotMatch(await js(AVISO), /Guardada/);
    await hasta(`${AVISO}.includes('Guardando')`, 'dice que está guardando', 1500);
    await hasta(`${AVISO}.includes('Guardada como resuelta')`, 'confirma', 4000);
    assert.equal(await js(`${enDisco()}.then(n => n.estado)`), 'resuelta');
    assert.equal(await js(MARCADA), 'Resuelta');
    await v.foto('30-estado-confirmado');
  });

  await paso('editar el texto y cambiar el estado a la vez: no se pierde ninguno de los dos', async () => {
    await preparar();
    await abrirNota();
    await js("(t => { t.focus(); t.setSelectionRange(0, 0); })(document.querySelector('#vista textarea'))");
    await escribir('Algo más. ');
    await js('ocupar(1200)');
    await v.tocar(boton('Resuelta', '#vista'));
    await esperar(100);
    await v.atras();
    await esperar(2500);
    const n = await js(enDisco());
    assert.equal(n.estado, 'resuelta', 'el estado elegido quedó guardado');
    assert.match(n.texto, /^Algo más\. /, 'y el texto también');
  });

  await paso('Guardar en Escribir: dice que guarda, luego que guardó, y la nota está en el disco', async () => {
    await preparar();
    await js('campo.focus()');
    await escribir('Comprar tornillos');
    await js('ocupar(1200)');
    await v.tocar('"#guardar"');
    await hasta("document.getElementById('guardar').innerText.includes('Guardando')", 'el botón dice Guardando', 600);
    assert.equal(await js('campo.value'), 'Comprar tornillos', 'el texto no se quita hasta que esté guardado');
    await hasta("document.getElementById('guardar').innerText.includes('Guardada')", 'el botón dice Guardada', 3000);
    assert.match(await js(AVISO), /Nota guardada/);
    assert.equal(await js(`(${base}).then(x => x.filter(n => n.texto === 'Comprar tornillos').length)`), 1);
    assert.equal(await js('campo.value'), '');
    await v.foto('31-guardada');
  });

  await paso('otra ventana congelada con el disco ocupado: avisa, no pierde el texto y Reintentar guarda una sola vez', async () => {
    await preparar();
    const otra = await c.ventana();
    await otra.abrir('', LISTO);
    await otra.js(OCUPAR);
    await otra.hasta('!!window.ocupar');
    await otra.js('ocupar(1e9)');
    await esperar(200);
    await v.alFrente();
    await otra.congelar(true);
    await js('campo.focus()');
    await escribir('Una idea que no se puede perder #reflexion');
    await v.tocar('"#guardar"');
    await hasta(`${AVISO}.includes('tardando')`, 'dice que está tardando', 5000);
    await v.foto('32-tardando');
    await hasta(`${AVISO}.includes('No se guardó')`, 'dice que no se guardó', 14000);
    assert.match(await js(AVISO), /otra ventana/);
    assert.equal(await js('campo.value'), 'Una idea que no se puede perder #reflexion');
    assert.equal(await js(BORRADOR), 'Una idea que no se puede perder #reflexion', 'también sobrevive a cerrar la app');
    await v.foto('33-no-se-guardo');
    await otra.congelar(false);
    await otra.cerrar();
    await v.alFrente();
    await v.tocar(boton('Reintentar', '#mensaje'));
    await hasta(`${AVISO}.includes('Reflexión guardada')`, 'al reintentar se guarda', 8000);
    assert.equal(await js(`(${base}).then(x => x.filter(n => n.texto.startsWith('Una idea que no')).length)`), 1, 'no queda duplicada');
  });

  await paso('la conexión con el disco murió sin avisar: se renueva sola y el cambio queda guardado', async () => {
    await preparar();
    await js(`(() => { const o = IDBDatabase.prototype.transaction; const viejas = new WeakSet(); let marcar = true;
      IDBDatabase.prototype.transaction = function (...a) { if (this.name === 'cuaderno' && (marcar || viejas.has(this))) { marcar = false; viejas.add(this); throw new DOMException('The database connection is closing.', 'InvalidStateError'); } return o.apply(this, a); }; })()`);
    await js('campo.focus()');
    await escribir('Después de dormir la app');
    await v.tocar('"#guardar"');
    await hasta(`(${base}).then(x => x.some(n => n.texto === 'Después de dormir la app'))`, 'la nota llega al disco');
    await hasta(`/uardada/.test(${AVISO})`);
  });

  await paso('la base no responde al abrir: se dice, se puede navegar y escribir, y al volver todo está', async () => {
    const { identifier } = await v.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `const abrirBase = IDBFactory.prototype.open; window.muda = true;
      IDBFactory.prototype.open = function (n, ...r) { return n === 'cuaderno' && window.muda ? {} : abrirBase.call(this, n, ...r); };` });
    await v.abrir('', '!!window.campo');
    await js('campo.focus()');
    await escribir('Escrita sin base');
    await hasta(`${AVISO}.includes('tardando')`, 'avisa que está tardando', 5000);
    await v.tocar("document.querySelector('#navegacion a[href=\"#/notas\"]')");
    await hasta("document.getElementById('vista').innerText.includes('Abriendo tus notas')", 'Notas abre y dice qué espera', 1000);
    await hasta(`${AVISO}.includes('No se pudieron abrir')`, 'reconoce que no pudo', 14000);
    await js('window.muda = false');
    await v.tocar(boton('Reintentar', '#mensaje'));
    await hasta("document.querySelectorAll('.nota').length > 10", 'al reintentar salen las notas', 8000);
    await ir('#/');
    assert.equal(await js('campo.value'), 'Escrita sin base');
    await v.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  });

  await paso('sin espacio en el celular: lo dice con sus palabras y no borra lo escrito', async () => {
    await preparar();
    // Lo que hace Chrome con el disco lleno: acepta el pedido y luego cancela la transacción con este error.
    await js(`(() => { const o = IDBObjectStore.prototype.put; window.lleno = true; IDBObjectStore.prototype.put = function (...a) { const p = o.apply(this, a);
      if (window.lleno && this.name === 'notas') { const t = this.transaction; Object.defineProperty(t, 'error', { value: new DOMException('Encountered full disk', 'QuotaExceededError') }); t.abort(); } return p; }; })()`);
    await js('campo.focus()');
    const largo = `Texto que no cabe ${'palabras y más palabras '.repeat(2000)}fin`;
    await escribir(largo);
    await v.tocar('"#guardar"');
    await hasta(`${AVISO}.includes('No queda espacio')`, 'dice que no hay espacio', 3000);
    assert.equal(await js('campo.value.trim().length'), largo.length);
    await js('window.lleno = false');
    await v.tocar('"#guardar"');
    await hasta(`(${base}).then(x => x.some(n => n.texto.startsWith('Texto que no cabe')))`, 'con espacio, se guarda');
  });

  await paso('Android cierra la app en medio de una edición: al volver, lo escrito se guarda solo', async () => {
    await preparar();
    await abrirNota();
    await js("(t => { t.focus(); t.setSelectionRange(0, 0); })(document.querySelector('#vista textarea'))");
    await js('ocupar(1e9)');
    await escribir('Escrito justo antes. ');
    v.cdp('Page.crash'); // muere sin despedirse, como cuando Android necesita la memoria
    await esperar(400);
    const w = await c.ventana();
    await w.abrir('', LISTO);
    await w.hasta(`${enDisco()}.then(n => n.texto.startsWith('Escrito justo antes. '))`, 'la edición a medias llegó al disco');
    await w.foto('34-edicion-recuperada');
    assert.deepEqual(w.errores, []);
  });
  if (fallas.length) throw new Error(`${fallas.length} formas de no guardar en esta versión`);
}, { sitio: process.env.CUADERNO, abrir: false });
