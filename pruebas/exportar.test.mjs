import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { aDiario, aJSON, aMarkdown, leerJSON, masNuevasAqui, nombreArchivo, porFusionar } from '../js/exportar.js';
import { abrirZip, crearZip, leerZip } from '../js/zip.js';
import { crearNota } from '../js/notas.js';

const t = new Date(2026, 11, 23, 7, 40).getTime();
const nota = (texto, extra = {}) => crearNota(texto, { creada: t, modificada: t, ...extra });

test('JSON: ida y vuelta sin pérdidas', () => {
  const ns = [nota('Hola «mundo»\n#gym'), nota('b', { estado: 'resuelta', borrada: t })];
  assert.deepEqual(leerJSON(aJSON(ns)).notas, ns);
});
test('el día en que vuelve una nota viaja en las copias; uno inválido se descarta', () => {
  const n = nota('llamar', { vuelve: '2026-12-27', estado: 'retomar' });
  assert.deepEqual(leerJSON(aJSON([n])).notas, [n]);
  assert.match(aMarkdown([n])[0].contenido, /\*\*Vuelve:\*\* 2026-12-27/);
  assert.equal(leerJSON(aJSON([{ ...n, vuelve: '2026-02-31' }])).notas[0].vuelve, null);
});
test('JSON: rechaza archivos ajenos y aparta notas dañadas', () => {
  assert.throws(() => leerJSON('{'), /JSON válido/);
  assert.throws(() => leerJSON('{"notas":[]}'), /no es una copia/);
  const r = leerJSON(JSON.stringify({ app: 'cuaderno', notas: [{ id: 'a' }, { id: 'b', texto: 'x', creada: 1, estado: 'constructor' }] }));
  assert.equal(r.danadas, 1);
  assert.equal(r.notas[0].estado, 'abierta');
});
test('fusionar: gana la edición más reciente', () => {
  const a = nota('a', { id: '1' });
  const nueva = { ...a, texto: 'b', modificada: t + 1 };
  assert.deepEqual(porFusionar([a], [nueva, nota('c', { id: '2' })]).map((n) => n.id), ['1', '2']);
  assert.deepEqual(porFusionar([nueva], [a]), []);
});
test('una simple nota conserva en la copia el estado que tenía, aunque no se muestre', () => {
  const n = nota('Talla 41', { estado: 'retomar' });
  assert.deepEqual(leerJSON(aJSON([n])).notas, [n]);
  assert.doesNotMatch(aMarkdown([n])[0].contenido, /Estado/);
  assert.match(aMarkdown([nota('Idea #reflexion', { estado: 'retomar' })])[0].contenido, /\*\*Estado:\*\* Para retomar/);
});
test('al unir copias se sabe cuáles se quedaron como estaban por ser más nuevas aquí', () => {
  const aqui = [nota('igual', { id: '1', modificada: t + 9 }), nota('editada aquí', { id: '2', modificada: t + 9 }), nota('vieja', { id: '3' })];
  const llega = [nota('igual', { id: '1' }), nota('otra', { id: '2' }), nota('corregida #reflexion', { id: '3', modificada: t + 1 })];
  assert.deepEqual(porFusionar(aqui, llega).map((n) => n.id), ['3']);
  assert.deepEqual(masNuevasAqui(aqui, llega).map((n) => n.id), ['2']);
});
test('las conexiones viajan en la copia y en Obsidian; las inválidas no entran', () => {
  const a = nota('A #mesa', { id: 'aaa', conexiones: ['bbb'] });
  const b = nota('B #gym', { id: 'bbb', conexiones: ['aaa'] });
  assert.deepEqual(leerJSON(aJSON([a, b])).notas, [a, b]);
  const m = new Map(aMarkdown([a, b]).map((x) => [x.nombre, x.contenido]));
  assert.match(m.get('Cuaderno/mesa.md'), /\*\*Conectada con:\*\* \[\[gym#\^n-bbb\|una idea del 2026-12-23\]\]/);
  assert.match(m.get('Cuaderno/gym.md'), /\[\[mesa#\^n-aaa\|/);
  const [c] = leerJSON(aJSON([{ ...a, conexiones: ['bbb', 'bbb', 'aaa', 7, null, ''] }])).notas;
  assert.deepEqual(c.conexiones, ['bbb']);
  assert.equal('conexiones' in leerJSON(aJSON([{ ...a, conexiones: undefined }])).notas[0], false, 'una copia vieja no dice nada de conexiones');
});
test('unir copias y conexiones: gana la más nueva, pero nadie pierde sus lazos por una copia vieja', () => {
  const vieja = (id, extra) => { const { conexiones, ...n } = nota('x', { id, ...extra }); return n; };
  const llega = { ...nota('corregida', { id: '1' }), conexiones: ['2'] };
  // Aquí se editó después y nunca tuvo conexiones: recibe solo eso.
  assert.deepEqual(porFusionar([vieja('1', { modificada: t + 9, estado: 'resuelta' })], [llega]), [{ ...vieja('1', { modificada: t + 9, estado: 'resuelta' }), conexiones: ['2'] }]);
  // La misma edición, importada antes con una versión que las descartaba.
  assert.equal(porFusionar([vieja('1')], [llega]).length, 1);
  // Aquí se desconectó a mano: no vuelve.
  assert.deepEqual(porFusionar([nota('x', { id: '1', modificada: t + 9 })], [llega]), []);
  // Llega una copia más nueva, pero hecha con una versión sin conexiones.
  assert.deepEqual(porFusionar([nota('x', { id: '1', conexiones: ['2'] })], [vieja('1', { modificada: t + 9 })])[0].conexiones, ['2']);
});
test('Markdown: un archivo por etiqueta, con enlaces entre ideas', () => {
  const a = nota('origen #spinoza', { id: 'aaa' });
  const b = nota('sigue #spinoza #mesa', { id: 'bbb', continua: 'aaa' });
  const m = new Map(aMarkdown([a, b, nota('suelta')]).map((x) => [x.nombre, x.contenido]));
  assert.deepEqual([...m.keys()].sort(), ['Cuaderno/indice.md', 'Cuaderno/mesa.md', 'Cuaderno/sin-etiqueta.md', 'Cuaderno/spinoza.md']);
  assert.match(m.get('Cuaderno/mesa.md'), /\[\[spinoza#\^n-aaa\|una idea del 2026-12-23\]\]/);
  assert.match(m.get('Cuaderno/spinoza.md'), /\n\n\^n-aaa\n/);
});
test('Markdown: nombres válidos y sin choques', () => {
  assert.equal(nombreArchivo('libro/etica'), 'libro-etica');
  assert.equal(nombreArchivo('aux'), 'aux_');
  const nombres = aMarkdown([nota('#a/b #a-b #indice')]).map((x) => x.nombre.toLowerCase());
  assert.equal(new Set(nombres).size, nombres.length);
});
test('Diario: formato de la bóveda, con líneas sangradas', () => {
  const [d] = aDiario([nota('#gym Push\n50 lb')]);
  assert.equal(d.nombre, 'Diario/Cuaderno/2026-12-23 cuaderno.md');
  assert.equal(d.contenido, '- 07:40 #gym Push\n  50 lb\n');
});
test('ZIP: ida y vuelta con tildes', async () => {
  const f = [{ nombre: 'Cuaderno/año.md', contenido: 'ñandú 🚶' }, { nombre: 'b.md', contenido: '' }];
  assert.deepEqual(await leerZip(await crearZip(f)), f);
});
test('ZIP: fotos y textos juntos, y lectura bajo demanda', async () => {
  const foto = new Uint8Array(3000).map((_, i) => i % 251);
  const zip = await crearZip([{ nombre: 'a.txt', contenido: 'hola' }, { nombre: 'f.webp', contenido: new Blob([foto]) }]);
  const e = await abrirZip(zip);
  assert.deepEqual(e.map((x) => x.nombre), ['a.txt', 'f.webp']);
  assert.deepEqual(new Uint8Array(await (await e[1].leer()).arrayBuffer()), foto);
});
test('una nota con solo una foto se copia y se exporta', () => {
  const adjuntos = [{ id: 'k1-a', tipo: 'imagen', mime: 'image/webp', ancho: 10, alto: 5 }];
  const n = nota('', { adjuntos, fijada: true });
  assert.deepEqual(leerJSON(aJSON([n])).notas, [n]);
  assert.match(aMarkdown([n])[0].contenido, /!\[\[cuaderno-k1-a\.webp\]\]/);
  assert.equal(aDiario([n])[0].contenido, '- 07:40 ![[cuaderno-k1-a.webp]]\n');
});
test('las copias de la versión 1 se siguen leyendo', () => {
  const [n] = leerJSON(JSON.stringify({ app: 'cuaderno', version: 1, notas: [{ id: 'a', texto: 'x #gym', creada: 1 }] })).notas;
  assert.deepEqual([n.adjuntos, n.fijada, n.etiquetas], [[], false, ['gym']]);
});
test('una copia manipulada no cuela adjuntos extraños', () => {
  const [n] = leerJSON(JSON.stringify({ app: 'cuaderno', notas: [{ id: 'a', texto: 'x', creada: 1, adjuntos: [{ id: '../x', tipo: 'imagen', mime: 'image/png' }, { id: 'b', tipo: 'imagen', mime: 'text/html' }, null] }] })).notas;
  assert.deepEqual(n.adjuntos, []);
});
test('Diario: las tareas quedan en su propia línea', () => {
  assert.equal(aDiario([nota('- [ ] pan\n- [x] leche')])[0].contenido, '- 07:40\n  - [ ] pan\n  - [x] leche\n');
});
test('ZIP: lee entradas comprimidas, como las de WhatsApp', async () => {
  const datos = deflateRawSync(Buffer.from('hola hola hola hola'));
  const n = Buffer.from('chat.txt');
  const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50); loc.writeUInt16LE(8, 8); loc.writeUInt16LE(n.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(datos.length, 20); cen.writeUInt16LE(n.length, 28);
  const fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50); fin.writeUInt16LE(1, 10); fin.writeUInt32LE(46 + n.length, 12); fin.writeUInt32LE(30 + n.length + datos.length, 16);
  const zip = new Uint8Array(Buffer.concat([loc, n, datos, cen, n, fin]));
  assert.equal((await leerZip(zip))[0].contenido, 'hola hola hola hola');
  await assert.rejects(() => leerZip(new Uint8Array(50)), /dañado/);
});
