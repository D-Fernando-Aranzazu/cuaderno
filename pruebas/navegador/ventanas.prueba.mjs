// La app instalada y una pestaña de Chrome a la vez, en segundo plano, congelada y sin internet.
import assert from 'node:assert/strict';
import { AVISO, EN_DISCO as base, boton, esperar, parte, sembrar } from './arnes.mjs';
import { inventar } from './inventadas.mjs';

const notas = inventar(300);
const r = notas.find((n) => n.etiquetas.includes('reflexion') && n.estado === 'abierta');
const FILA = `document.querySelector('.lista .nota[data-id="${r.id}"]')`;

await parte('ventanas', 8746, async ({ c, v, paso }) => {
  const { js, hasta, ir } = v;
  await js(sembrar(notas));
  await v.abrir();
  const w = await c.ventana();
  await w.abrir();
  const disco = () => js(`(${base}).then(x => x.find(n => n.id === '${r.id}'))`);

  await paso('un cambio en una ventana se ve en la otra', async () => {
    await v.alFrente();
    await ir('#/notas');
    await w.js(`import('./js/almacen.js').then(a => a.cambiar('${r.id}', { estado: 'retomar' }))`);
    await hasta(`${FILA}?.className.includes('retomar')`);
  });
  await paso('cambios distintos a la misma nota desde las dos ventanas a la vez: quedan los dos', async () => {
    const cambio = (x, c2) => x.js(`import('./js/almacen.js').then(a => a.cambiar('${r.id}', ${c2}).then(() => 1))`);
    await Promise.all([cambio(v, "{ estado: 'resuelta' }"), cambio(w, '{ fijada: true }'), cambio(v, "n => ({ texto: n.texto + ' uno' })"), cambio(w, "n => ({ texto: n.texto + ' dos' })")]);
    const n = await disco();
    assert.deepEqual([n.estado, n.fijada], ['resuelta', true]);
    assert.match(n.texto, / uno/);
    assert.match(n.texto, / dos/);
  });
  await paso('cien cambios cruzados: ninguno se pierde y las dos ventanas terminan iguales al disco', async () => {
    const suma = (x, letra) => x.js(`import('./js/almacen.js').then(a => Promise.all(Array.from({ length: 50 }, (_, i) => a.cambiar('${notas[7].id}', n => ({ texto: n.texto + ' ${letra}' + i })))).then(() => 1))`);
    await Promise.all([suma(v, 'a'), suma(w, 'b')]);
    const texto = await js(`(${base}).then(x => x.find(n => n.id === '${notas[7].id}').texto)`);
    for (let i = 0; i < 50; i++) assert.ok(texto.includes(` a${i}`) && texto.includes(` b${i}`), `falta el ${i}`);
    const enMemoria = `import('./js/almacen.js').then(a => a.obtener('${notas[7].id}').texto)`;
    await hasta(`${enMemoria}.then(t => t === ${JSON.stringify(texto)})`);
    await w.hasta(`${enMemoria}.then(t => t === ${JSON.stringify(texto)})`);
  });
  await paso('una ventana que estuvo congelada no trae de vuelta lo viejo', async () => {
    await w.ir(`#/nota/${r.id}`);
    await v.alFrente();
    await w.congelar(true);
    await js(`import('./js/almacen.js').then(a => a.cambiar('${r.id}', n => ({ estado: 'retomar', texto: 'Texto nuevo #reflexion' })))`);
    await w.congelar(false);
    await w.alFrente();
    await w.hasta("document.querySelector('#vista textarea').value === 'Texto nuevo #reflexion'");
    await w.ir('#/notas');
    await esperar(200);
    const n = await disco();
    assert.deepEqual([n.texto, n.estado], ['Texto nuevo #reflexion', 'retomar']);
  });
  await paso('salir de la app justo después de tocar Guardar: la nota queda', async () => {
    await v.alFrente();
    await ir('#/');
    await js('campo.focus()');
    await v.escribir('Guardada y me fui');
    await v.tocar('"#guardar"');
    await w.alFrente(); // v pasa a segundo plano
    await v.congelar(true);
    await w.hasta(`(${base}).then(x => x.filter(n => n.texto === 'Guardada y me fui').length === 1)`);
    await v.congelar(false);
    await v.alFrente();
    await hasta(`${AVISO}.includes('Nota guardada') || document.getElementById('campo').value === ''`);
  });
  await paso('editar una nota y pasar a otra app sin esperar: lo escrito queda', async () => {
    await ir(`#/nota/${notas[20].id}`);
    await hasta("!!document.querySelector('#vista textarea')");
    await js("(t => { t.focus(); t.setSelectionRange(0, 0); })(document.querySelector('#vista textarea'))");
    await v.escribir('Al vuelo. ');
    await w.alFrente();
    await w.hasta(`(${base}).then(x => x.find(n => n.id === '${notas[20].id}').texto.startsWith('Al vuelo. '))`);
    await v.alFrente();
  });
  await paso('sin internet y sin servidor: abre, guarda, cambia estados y al reabrir todo sigue', async () => {
    await hasta('!!navigator.serviceWorker.controller');
    await v.sinRed(true);
    await c.apagar();
    await v.abrir();
    await js('campo.focus()');
    await v.escribir('Desde el avión #reflexion');
    await v.tocar('"#guardar"');
    await hasta(`${AVISO}.includes('Reflexión guardada')`);
    await ir('#/notas?grupo=reflexion');
    await v.tocar("document.querySelector('.lista .nota.abierta .punto')");
    await v.tocar(boton('Para retomar', '.menu-corto'));
    await hasta(`${AVISO}.includes('Guardada para retomar')`);
    await v.abrir('#/notas?estado=retomar');
    await hasta("[...document.querySelectorAll('.lista .nota')].some(l => l.textContent.includes('Desde el avión'))");
    await c.servir();
    await v.sinRed(false);
  });
  await paso('Más comprueba el disco y dice cuántas notas hay de verdad', async () => {
    await ir('#/mas');
    const total = await js(`(${base}).then(x => x.length)`);
    await hasta(`document.getElementById('vista').innerText.includes('Comprobado ahora: ${total} notas guardadas en el disco')`);
    assert.match(await js("document.getElementById('vista').innerText"), /Cuaderno 3\.\d+\.\d+/);
  });
  await paso('sin errores en la consola', async () => assert.deepEqual([...v.errores.filter((e) => !/ERR_(INTERNET_DISCONNECTED|CONNECTION_REFUSED)/.test(e)), ...w.errores], []));
});
