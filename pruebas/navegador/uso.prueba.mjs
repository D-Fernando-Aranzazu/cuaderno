// Prueba en Chrome real: escribir, importar, ordenar, domingo y papelera.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crearZip, leerZip } from '../../js/zip.js';
import { AVISO, EN_DISCO as base, LISTA, RAIZ, VISIBLE as visible, boton, esperar, parte } from './arnes.mjs';

await parte('uso', 8735, async ({ c, v, paso }) => {
  const { js, hasta, ir, escribir, foto, archivo, cdp, pantalla } = v;
  const { descargado, perfil, url: URL_APP } = c;
  /** Toque de dedo en un botón por su texto. */
  const pulsar = async (texto, donde) => { await hasta(`!!${boton(texto, donde)}`, `botón ${texto}`); await v.tocar(boton(texto, donde)); };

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
    await pulsar('#gym', '#sugerencias');
    assert.equal(await js('campo.value'), 'Hoy subo peso #gym ');
  });
  await paso('muestra lo último en esa etiqueta', async () => {
    assert.match(await js("document.getElementById('ultima').innerText"), /Lo último en #gym[\s\S]*50 lb/);
    await foto('2-escribir-gym');
  });
  await paso('el borrador sobrevive al cierre de la app', async () => {
    await cdp('Page.reload');
    await hasta("window.campo?.value === 'Hoy subo peso #gym '", 'borrador recuperado');
    await hasta(LISTA);
  });
  await paso('Deshacer devuelve el texto al campo', async () => {
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.length === 2)`);
    await pulsar('Deshacer', '#mensaje');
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
  await paso('Repetir trae lo último de la etiqueta y se puede deshacer', async () => {
    await ir('#/');
    await escribir('#gym');
    await pulsar('Repetir', '#ultima');
    assert.equal(await js('campo.value'), 'Hoy subo peso #gym');
    assert.equal(await js(boton('Repetir', '#ultima') + ' ?? null'), null, 'ya está copiado: no se ofrece otra vez');
    assert.equal(await js(AVISO), '', 'ningún aviso tapa la pantalla: Deshacer está donde estaba Repetir');
    await v.punto('"#guardar"'); // falla si algo tapa Guardar
    await pulsar('Deshacer', '#ultima');
    assert.equal(await js('campo.value'), '#gym');
    await js("campo.value = ''; campo.dispatchEvent(new Event('input'))");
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
    await pulsar('Importar 5');
    await hasta(`${visible}.includes('5 notas importadas')`);
    await ir('#/mas'); await ir('#/importar');
    await archivo('#vista input[type=file]', join(RAIZ, 'pruebas/ejemplos/android-mes-dia.txt'));
    await pulsar('Importar 5');
    await hasta(`${visible}.includes('No había nada nuevo')`);
    assert.equal(await js(`(${base}).then(x => x.length)`), 8);
  });
  await paso('búsqueda instantánea por texto (sin tildes) y etiqueta', async () => {
    await ir('#/notas');
    await js("document.getElementById('buscar').focus()");
    await escribir('caminando #refle');
    assert.equal(await js("document.querySelectorAll('.nota').length"), 1);
    assert.equal(await js('document.activeElement.id'), 'buscar');
    assert.deepEqual(await js("[...CSS.highlights.get('busqueda')].map(String)"), ['Caminando']);
    await foto('13-busqueda');
    await ir('#/notas?etiqueta=gym');
    assert.equal(await js("document.querySelectorAll('.nota').length"), 3);
    await foto('4-notas');
  });
  await paso('solo la reflexión lleva círculo: ofrece los tres estados y se puede filtrar por él', async () => {
    assert.equal(await js("document.querySelectorAll('.nota .punto').length"), 0, 'las de #gym son simples notas');
    await ir('#/notas?etiqueta=reflexion');
    await v.tocar("document.querySelector('.nota .punto')");
    await pulsar('Para retomar', '.menu-corto');
    await hasta("document.querySelector('.nota .marca.retomar') && true");
    await ir('#/notas?estado=retomar');
    assert.equal(await js("document.querySelectorAll('.nota').length"), 1);
    await ir('#/notas?etiqueta=gym');
  });
  await paso('editar guarda solo, y continuar enlaza las dos ideas', async () => {
    await js("document.querySelector('.nota .pie a').click()");
    await hasta("document.querySelector('#vista textarea') && true");
    await js("(t => { t.focus(); t.setSelectionRange(t.value.length, t.value.length); })(document.querySelector('#vista textarea'))");
    await escribir(' y descanso');
    await hasta("document.querySelector('.guardado.listo')?.textContent === 'Guardado'");
    await foto('5-nota');
    await pulsar('Escribir a partir de esta');
    await hasta("!document.getElementById('continuacion').hidden && document.activeElement === campo");
    await escribir('La siguiente vez, menos peso');
    await js("document.getElementById('guardar').click()");
    await hasta(`(${base}).then(x => x.some(n => n.continua))`);
    assert.ok(await js(`(${base}).then(x => x.some(n => n.texto.endsWith('y descanso')))`));
  });
  await paso('cerrar la app conserva la idea que se continúa y la que reaparece hoy', async () => {
    const id = await js(`(${base}).then(x => x.find(n => n.origen === 'whatsapp').id)`);
    await js(`import('./js/vistas/escribir.js').then(e => e.continuar('${id}'))`);
    await hasta("!document.getElementById('continuacion').hidden");
    await escribir('Sigo pensando');
    await js("localStorage.setItem('cuaderno:domingo-visto', '2999-01-01'); localStorage.setItem('cuaderno:reencuentro', '')");
    await cdp('Page.reload'); await esperar(200); await hasta(LISTA);
    const hoy = await js("localStorage.getItem('cuaderno:reencuentro')");
    assert.match(hoy, /\|.+/);
    for (let i = 0; i < 4; i++) { await cdp('Page.reload'); await esperar(200); await hasta(LISTA); }
    assert.equal(await js("localStorage.getItem('cuaderno:reencuentro')"), hoy, 'la idea del día no cambia al reabrir');
    assert.equal(await js("document.getElementById('continuacion').hidden"), false);
    assert.equal(await js("localStorage.getItem('cuaderno:borrador-continua')"), id);
    await js("campo.value = ''; localStorage.removeItem('cuaderno:domingo-visto')");
    await pulsar('Soltar', '#continuacion');
  });
  await paso('ordenar pone etiquetas a las notas sueltas', async () => {
    await ir('#/ordenar');
    await pulsar('#gym', '#vista');
    await foto('6-ordenar');
    await pulsar('Guardar y seguir');
    await hasta(`(${base}).then(x => x.some(n => n.texto === 'La siguiente vez, menos peso #gym'))`);
  });
  await paso('domingo: conteo, abiertas, grupos y nota vieja', async () => {
    await ir('#/domingo');
    const t = await js(visible);
    assert.match(t, /Dejaste 4 notas\. Lo que más volvió fue #gym/);
    assert.doesNotMatch(t, /abiertas/, 'las simples notas no quedan abiertas');
    assert.match(t, /Pensabas esto hace 1 año/);
    assert.match(await js("document.querySelector('.reencuentro').innerText"), /#reflexi[oó]n/i, 'para releer solo salen reflexiones');
    await js("import('./js/avisos.js').then(a => a.cerrarAviso())");
    await foto('7-domingo');
    await js('scrollTo(0, 900)');
    await foto('8-domingo-abajo');
  });
  await paso('papelera: mover, recuperar', async () => {
    const id = await js(`(${base}).then(x => x.find(n => n.texto.includes('<img')).id)`);
    await ir(`#/nota/${id}`);
    await pulsar('Papelera', '#vista');
    await hasta(`(${base}).then(x => x.some(n => n.borrada))`);
    await ir('#/papelera');
    await pulsar('Recuperar', '#vista');
    await hasta(`(${base}).then(x => !x.some(n => n.borrada))`);
  });
  await paso('una nota con día vuelve a Escribir, y se resuelve o se aplaza con un toque', async () => {
    await ir('#/');
    await pulsar('Vuelve', '#sugerencias');
    await hasta("!!document.querySelector('dialog[open]')");
    await foto('14-elegir-dia');
    await pulsar('Mañana', 'dialog');
    await hasta(`!!${boton('Vuelve mañana', '#sugerencias')}`);
    await escribir('Llamar al banco');
    await cdp('Page.reload'); // el día elegido también es parte del borrador
    await hasta(`campo.value === 'Llamar al banco' && !!${boton('Vuelve mañana', '#sugerencias')}`);
    await js("document.getElementById('guardar').click()");
    await hasta("document.getElementById('mensaje').innerText.includes('Nota guardada. Vuelve mañana')");
    const [n] = await js(`(${base}).then(x => x.filter(n => n.texto === 'Llamar al banco'))`);
    assert.equal(n.estado, 'abierta', 'una simple nota no queda para retomar aunque vuelva');
    assert.equal(await js("document.getElementById('vuelven').hidden"), true, 'todavía no es el día');
    assert.ok(await js(`!!${boton('Vuelve', '#sugerencias')} && !${boton('Vuelve mañana', '#sugerencias')}`), 'el día no se queda pegado');
    // Pasan los días: una vence hoy y otra venció anteayer.
    await js(`(async () => { const a = await import('./js/almacen.js'); const { crearNota } = await import('./js/notas.js'); const { claveDia, sumarDias } = await import('./js/fechas.js');
      await a.cambiar('${n.id}', { vuelve: claveDia(Date.now()) });
      await a.guardar(crearNota('- [ ] Pagar el recibo\\n- [ ] Guardar el comprobante', { vuelve: claveDia(sumarDias(Date.now(), -2)), estado: 'retomar' })); })()`);
    await hasta("document.querySelectorAll('#vuelven li').length === 2");
    assert.match(await js("document.getElementById('vuelven').innerText"), /Vuelven hoy \(2\)[\s\S]*Pagar el recibo[\s\S]*Te espera desde hace 2 días[\s\S]*Llamar al banco/);
    await foto('15-vuelven');
    await v.tocar("document.querySelector('#vuelven .listo')");
    await hasta("document.querySelectorAll('#vuelven li').length === 1");
    assert.equal(await js(`(${base}).then(x => x.find(n => /recibo/.test(n.texto)).vuelve)`), null, 'Listo en una simple nota: ya no vuelve');
    await pulsar('Deshacer', '#mensaje');
    await hasta("document.querySelectorAll('#vuelven li').length === 2");
    await js("document.querySelectorAll('#vuelven .boton-icono')[0].click()");
    await pulsar('En una semana', 'dialog');
    await hasta("document.querySelectorAll('#vuelven li').length === 1");
    await ir('#/notas?tipo=vuelve');
    assert.match(await js(visible), /Hoy[\s\S]*Llamar al banco[\s\S]*Pagar el recibo/);
    assert.ok(await js("(b => b.left >= 0 && b.right <= innerWidth)(document.querySelector('[data-filtro=\"c:vuelve\"]').getBoundingClientRect())"), 'el filtro puesto se ve');
    await foto('16-agenda');
    await ir(`#/nota/${n.id}`);
    assert.match(await js(visible), /Vuelve hoy/);
    await pulsar('Vuelve', '#vista .herramientas');
    await pulsar('Que no vuelva', 'dialog');
    await hasta(`(${base}).then(x => x.find(n => n.texto === 'Llamar al banco').vuelve === null)`);
    await js(`(${base}).then(async x => (await import('./js/almacen.js')).eliminar(x.filter(n => /banco|recibo/.test(n.texto)).map(n => n.id)))`);
  });
  await paso('sin errores en la consola', async () => assert.deepEqual(v.errores, []));
});
