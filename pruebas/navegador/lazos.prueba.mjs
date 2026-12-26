// Notas unidas: el hilo completo, conectar, desconectar, unir varias en una, y que las
// conexiones entren y salgan por las copias.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { leerZip } from '../../js/zip.js';
import { AVISO, EN_DISCO as base, boton, esperar, parte, sembrar } from './arnes.mjs';
import { inventar } from './inventadas.mjs';

const DIA = 86400000;
const molde = inventar(1)[0]; // con la forma de la 2.3: sin el campo conexiones
const nota = (id, texto, hace, extra) => ({ ...molde, id, texto, etiquetas: [...texto.matchAll(/#([a-zñ]+)/g)].map((m) => m[1]), estado: 'abierta', creada: Date.now() - hace * DIA, modificada: Date.now() - hace * DIA, ...extra });
const notas = [
  ...Array.from({ length: 12 }, (_, i) => nota(`h${i}`, `Paso ${i} del viaje al páramo #reflexion`, 60 - i, { continua: i ? `h${i - 1}` : null })),
  nota('m1', 'El miedo a decidir me deja quieto #reflexion', 30, { estado: 'resuelta' }),
  nota('m2', 'Decidir con miedo también es decidir #reflexion #mesa', 20, { estado: 'retomar' }),
  nota('m3', '- [ ] Preguntar por el taller de miedo escénico', 10),
  nota('g1', 'Press de banca 50 lb #gimnasio', 9), nota('g2', 'Sentadilla 80 lb #gimnasio #gym', 8), nota('g3', 'Remo #gym', 7),
  nota('p1', 'Tirada hace tiempo', 40, { borrada: Date.now() - DIA }),
  ...inventar(40).map((n) => ({ ...n, id: `r-${n.id}`, creada: n.creada - 200 * DIA })),
];
const FILA = (id) => `document.querySelector('.lista .nota[data-id="${id}"]')`;

await parte('lazos', 8749, async ({ c, v, paso }) => {
  const { js, hasta, ir, foto } = v;
  await js(sembrar(notas));
  await v.abrir();
  const disco = (id) => js(`(${base}).then(x => x.find(n => n.id === '${id}'))`);
  const abrir = async (id) => { await ir(`#/nota/${id}`); await hasta("!!document.querySelector('#vista textarea')"); };
  const HILO = "[...document.querySelectorAll('.hilo li')].map(l => l.querySelector('.breve').textContent.slice(0, 7).trim())";

  await paso('la nota muestra el hilo en orden, dónde se está, y se puede ver entero y saltar', async () => {
    await abrir('h5');
    assert.deepEqual(await js(HILO), ['Paso 2', 'Paso 3', 'Paso 4', 'Paso 5', 'Paso 6', 'Paso 7', 'Paso 8']);
    assert.match(await js("document.querySelector('.hilo .actual').textContent"), /Estás aquí.*Paso 5/);
    await foto('70-hilo');
    await v.tocar(boton('Ver las 12', '#vista'));
    assert.equal((await js(HILO)).length, 12);
    await v.tocar("document.querySelector('.hilo li:last-child a')");
    await hasta("document.querySelector('#vista textarea').value.startsWith('Paso 11')");
    await v.atras();
    await hasta("document.querySelector('#vista textarea').value.startsWith('Paso 5')");
  });

  await paso('Conectar sugiere las que se parecen y dice por qué; queda escrito en las dos', async () => {
    await abrir('m1');
    await v.tocar(boton('Conectar', '#vista'));
    await hasta("!!document.querySelector('dialog .elegibles')");
    const sugeridas = await js("[...document.querySelectorAll('dialog .elegibles li')].map(l => l.textContent)");
    assert.match(sugeridas[0], /Decidir con miedo.*También: .*(miedo|decidir)/);
    await foto('71-conectar');
    await v.tocar("document.querySelector('dialog .elegibles button')");
    await v.tocar("document.querySelector('dialog input')");
    await v.escribir('escenico');
    await hasta("document.querySelectorAll('dialog .elegibles button').length === 1");
    await v.tocar("document.querySelector('dialog .elegibles button')");
    await v.tocar(boton('Guardar', 'dialog'));
    await hasta(`${AVISO}.includes('conectada con 2 notas más')`);
    assert.deepEqual([(await disco('m1')).conexiones, (await disco('m2')).conexiones, (await disco('m3')).conexiones], [['m2', 'm3'], ['m1'], ['m1']]);
    assert.match(await js("document.querySelector('.conexiones').previousElementSibling.textContent"), /Conectada con 2 notas/);
    await foto('72-conectada');
  });

  await paso('la lista lo señala con discreción, y desde ahí se leen juntas', async () => {
    await ir('#/notas?grupo=');
    await js(`${FILA('m1')}.scrollIntoView({ block: 'center' })`);
    assert.equal(await js(`${FILA('m1')}.querySelector('.lazo').textContent`), '2');
    assert.equal(await js(`${FILA('m2')}.querySelector('.lazo').textContent`), '1');
    assert.equal(await js(`${FILA('g1')}.querySelector('.lazo')`), null);
    await v.tocar(`${FILA('m1')}.querySelector('.lazo')`);
    await hasta("document.querySelector('.tema-abierto')?.innerText.includes('Van juntas')");
    assert.deepEqual(await js("[...document.querySelectorAll('.lista .nota')].map(l => l.dataset.id)"), ['m1', 'm2', 'm3']);
    await foto('73-juntas');
  });

  await paso('unir varias en una: todo el texto, el estado y los lazos en la más vieja; Deshacer lo deja idéntico', async () => {
    const antes = Object.fromEntries((await js(base)).map((n) => [n.id, n]));
    await v.tocar(boton('Seleccionar', '.encabezado-lista'));
    await v.tocar("document.querySelector('.barra-elegidas .boton.texto')");
    await v.tocar(boton('Unir', '.barra-acciones'));
    assert.ok(await js("[...document.querySelectorAll('.menu-corto button')].every(b => b.offsetHeight <= 56 && b.querySelector('svg').getBoundingClientRect().width <= 26)"), 'cada opción en una línea, con su icono pequeño');
    await foto('74-unir');
    await v.tocar(boton('Unir en una sola nota', '.menu-corto'));
    await hasta(`${AVISO}.includes('3 notas unidas en una')`);
    const una = await disco('m1');
    assert.equal(una.texto, 'El miedo a decidir me deja quieto\n\nDecidir con miedo también es decidir\n\n- [ ] Preguntar por el taller de miedo escénico #reflexion #mesa');
    assert.equal(una.estado, 'retomar');
    assert.deepEqual(una.conexiones, []);
    assert.ok((await disco('m2')).borrada && (await disco('m3')).borrada, 'las otras quedan en la papelera, no se borran');
    await v.tocar(boton('Deshacer', '#mensaje'));
    await hasta(`${AVISO}.includes('Deshecho')`);
    assert.deepEqual(Object.fromEntries((await js(base)).map((n) => [n.id, n])), antes);
  });

  await paso('unir una nota del medio de un hilo no rompe el hilo', async () => {
    await js(`import('./js/acciones.js').then(a => a.unirNotas(['h3', 'h4']))`);
    assert.equal((await disco('h5')).continua, 'h3');
    await abrir('h5');
    assert.deepEqual((await js(HILO)).slice(0, 4), ['Paso 1', 'Paso 2', 'Paso 3', 'Paso 5']);
    await v.tocar(boton('Separar de la anterior', '#vista'));
    await hasta(`${AVISO}.includes('ya no continúa a la anterior')`);
    assert.equal((await js(HILO))[0], 'Paso 5', 'lo que sigue se va con ella');
  });

  await paso('conectar y desconectar entre sí desde la selección', async () => {
    await ir('#/notas?grupo=nota');
    await v.mantener(FILA('g1')); await v.tocar(FILA('g2')); await v.tocar(FILA('g3'));
    await v.tocar(boton('Unir', '.barra-acciones'));
    await v.tocar(boton('Conectar entre sí', '.menu-corto'));
    await hasta(`${AVISO}.includes('3 notas conectadas entre sí')`);
    assert.deepEqual([(await disco('g1')).conexiones.sort(), (await disco('g3')).conexiones.sort()], [['g2', 'g3'], ['g1', 'g2']]);
    await abrir('g1');
    await v.tocar("document.querySelector('.conexiones [aria-label=Desconectar]')");
    await hasta(`${AVISO}.includes('ya no están conectadas')`);
    assert.equal((await disco('g1')).conexiones.length, 1);
    assert.equal(await js("document.querySelectorAll('.conexiones li').length"), 1);
  });

  await paso('un id que no existe o está en la papelera no rompe ni se muestra', async () => {
    await js(sembrar([nota('q1', 'Conectada con fantasmas', 1, { conexiones: ['no-existe', 'p1', 'q1'], continua: 'tampoco' })]));
    await v.abrir();
    await abrir('q1');
    assert.equal(await js("document.querySelectorAll('.conexiones li, .hilo li').length"), 0);
    await ir('#/notas?grupo=');
    assert.equal(await js(`${FILA('q1')}.querySelector('.lazo')`), null);
    await ir('#/notas?con=no-existe');
    assert.match(await js("document.querySelector('.tema-abierto').innerText"), /ya no existe/);
  });

  await paso('renombrar una etiqueta en todas las notas, juntándola con la que ya había', async () => {
    await ir('#/notas?etiqueta=gimnasio');
    await v.tocar(boton('Renombrar', '.encabezado-lista'));
    await js("(i => { i.focus(); i.select(); })(document.querySelector('dialog input'))");
    await v.escribir('gym');
    await hasta("/#gym ya está en \\d+ notas/.test(document.querySelector('dialog').innerText)");
    await foto('75-renombrar');
    await v.tocar(boton('Guardar', 'dialog'));
    await hasta(`${AVISO}.includes('#gimnasio ahora es #gym en 2 notas')`);
    assert.deepEqual([(await disco('g1')).texto, (await disco('g2')).texto], ['Press de banca 50 lb #gym', 'Sentadilla 80 lb #gym']);
    assert.match(await js('location.hash'), /etiqueta=gym/);
  });

  await paso('importar el archivo con conexiones: entran en las dos, también en notas ya importadas o editadas aquí', async () => {
    await ir('#/exportar');
    await v.tocar(boton('Guardar copia completa', '#vista'));
    const copia = JSON.parse((await leerZip(new Uint8Array(readFileSync(await c.descargado(/^cuaderno-[\d-]+\.zip$/))), (x) => x === 'cuaderno.json'))[0].contenido);
    assert.deepEqual(copia.notas.find((n) => n.id === 'g3').conexiones.sort(), (await disco('g3')).conexiones.sort(), 'la copia las lleva');
    const [a, b, d] = copia.notas.filter((n) => n.id.startsWith('r-')).slice(0, 3).map((n) => n.id);
    // En el celular se cambió el estado de una después de hacer el archivo.
    await js(`import('./js/almacen.js').then(m => m.cambiar('${b}', { fijada: true }).then(() => 1))`);
    const corregidas = copia.notas.map((n) => ({ ...n, ...(n.id === a ? { texto: `${n.texto} #corregida`, modificada: n.modificada + 1000, conexiones: [b, d] } : {}),
      ...(n.id === b ? { conexiones: [a] } : {}), ...(n.id === d ? { conexiones: [a] } : {}) }));
    const ruta = join(c.perfil, 'con-lazos.json');
    writeFileSync(ruta, JSON.stringify({ ...copia, notas: corregidas }));
    await v.archivo('#vista input[type=file]', ruta);
    await hasta(`${AVISO}.includes('1 nota traída de la copia. 2 recibieron solo sus conexiones')`, 'cuenta lo que entró', 8000);
    assert.deepEqual([(await disco(a)).conexiones, (await disco(b)).conexiones, (await disco(d)).conexiones], [[b, d], [a], [a]]);
    assert.equal((await disco(b)).fijada, true, 'lo editado aquí se respeta');
    await v.archivo('#vista input[type=file]', ruta);
    await hasta(`${AVISO}.includes('no traía nada nuevo')`, 'importarlo otra vez no cambia nada', 8000);
  });

  await paso('ida y vuelta: exportar, empezar de cero e importar conserva hilos y conexiones; gana la editada más tarde', async () => {
    const todo = async () => Object.fromEntries((await js(base)).map((n) => [n.id, n]));
    const antes = await todo();
    assert.ok(Object.values(antes).filter((n) => n.continua).length > 5 && Object.values(antes).filter((n) => n.conexiones?.length).length > 4, 'hay hilos y conexiones que perder');
    // La copia del paso anterior tiene el mismo nombre: se quita para no leer la vieja.
    readdirSync(c.descargas).forEach((f) => rmSync(join(c.descargas, f)));
    await ir('#/exportar');
    await v.tocar(boton('Guardar copia completa', '#vista'));
    const copia = await c.descargado(/^cuaderno-[\d-]+\.zip$/);
    // Un celular nuevo: sin ninguna nota.
    await js(`import('./js/almacen.js').then(a => a.eliminar(a.todas().map(n => n.id)).then(() => 1))`);
    assert.equal((await js(base)).length, 0);
    await v.archivo('#vista input[type=file]', copia);
    await hasta(`(${base}).then(x => x.length === ${Object.keys(antes).length})`, 'vuelven todas', 8000);
    // La nota rota a propósito vuelve reparada: sin conectarse consigo misma y con la pareja completa.
    antes.q1.conexiones = ['no-existe', 'p1'];
    antes.p1.conexiones = ['q1'];
    assert.deepEqual(await todo(), antes, 'cada nota idéntica, con su continua y sus conexiones');
    // Se edita una y se desconecta otra; la misma copia, más vieja, ya no las pisa.
    await js(`import('./js/acciones.js').then(a => a.cambiarConexiones('g3', { quitar: ['g2'] })).then(() => import('./js/almacen.js')).then(a => a.cambiar('h2', { texto: 'Editada después', continua: null })).then(() => 1)`);
    const editado = await todo();
    await js("document.getElementById('mensaje').replaceChildren()");
    await v.archivo('#vista input[type=file]', copia);
    await hasta(`${AVISO}.includes('no traía nada nuevo')`, 'la copia vieja no pisa nada', 8000);
    assert.deepEqual(await todo(), editado);
  });

  await paso('a 320 px los botones caben y nada se sale', async () => {
    await v.pantalla(320, 640);
    await abrir('h5');
    assert.ok(await js('document.documentElement.scrollWidth <= innerWidth'));
    await ir('#/notas?grupo=');
    await v.tocar(boton('Seleccionar', '.encabezado-lista'));
    await esperar(100);
    assert.ok(await js("[...document.querySelectorAll('.barra-acciones button')].every(b => b.scrollWidth <= b.clientWidth + 1 && b.querySelector('span').offsetHeight < 20)"), 'los rótulos no se parten');
    await foto('76-320');
    await v.atras();
    await v.pantalla(412, 915);
  });
  await paso('sin errores en la consola', async () => assert.deepEqual(v.errores, []));
});
