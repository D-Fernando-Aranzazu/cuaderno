import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leerChat, aNotas } from '../js/whatsapp.js';
import { claveDia, hora } from '../js/fechas.js';

const ejemplo = (n) => readFileSync(new URL(`./ejemplos/${n}.txt`, import.meta.url), 'utf8');
const cuando = (m) => `${claveDia(m.fecha ?? m.creada)} ${hora(m.fecha ?? m.creada)}`;
const ahora = new Date(2026, 11, 23, 12).getTime();
const leer = (t, o) => leerChat(t, { ahora, ...o });

test('Android con mes/día', () => {
  const r = leer(ejemplo('android-mes-dia'));
  assert.equal(r.orden, 'mda');
  assert.equal(r.seguro, true);
  assert.deepEqual(r.mensajes.map(cuando), ['2025-11-13 21:05', '2025-11-13 21:06',
    '2025-11-14 00:00', '2025-11-14 12:30', '2025-12-02 07:00']);
  assert.equal(r.mensajes[1].texto, 'Dos cosas:\n- la primera\n\n- la segunda: con dos puntos');
  assert.equal(r.mensajes[3].texto, 'Press 50 lb: 12, 9, 8 #gym');
  assert.equal(r.omitidos.multimedia, 1);
  assert.equal(r.omitidos.eliminados, 1);
  assert.equal(r.omitidos.sistema.length, 1);
});

test('Android en español con día/mes, pie de foto y dos autores', () => {
  const r = leer(ejemplo('android-dia-mes'));
  assert.equal(r.orden, 'dma');
  assert.deepEqual(r.autores, ['Caminante', 'Otra Persona']);
  assert.deepEqual(r.mensajes.map((m) => m.texto),
    ['¿Y si la mesa va contra la ventana? #mesa', 'Así quedó el boceto', 'Me gusta']);
  assert.equal(cuando(r.mensajes[2]), '2025-11-14 21:15');
});

test('iPhone: corchetes, segundos, marcas invisibles y CRLF', () => {
  const r = leer(ejemplo('iphone'));
  assert.equal(r.mensajes.length, 2);
  assert.equal(r.mensajes[1].texto, 'Primera idea');
  assert.equal(cuando(r.mensajes[1]), '2025-11-13 21:06');
  assert.equal(r.omitidos.multimedia, 1);
});

test('copiado de WhatsApp Web: la hora va primero', () => {
  const r = leer('[9:05 p. m., 13/3/2026] Yo: hola');
  assert.equal(cuando(r.mensajes[0]), '2026-03-13 21:05');
});

test('copiado del celular sin año: usa el más reciente que no sea futuro', () => {
  const r = leer('[24/12, 8:00 a. m.] Yo: navidad pasada\n[22/12, 8:00 a. m.] Yo: ayer');
  assert.deepEqual(r.mensajes.map(cuando), ['2025-12-24 08:00', '2026-12-22 08:00']);
});

test('29 de febrero sin año encuentra el último bisiesto', () => {
  assert.equal(cuando(leer('[29/2, 8:00 a. m.] Yo: x').mensajes[0]), '2024-02-29 08:00');
});

test('fechas ambiguas: decide el orden cronológico', () => {
  // Como día/mes sería 1 feb, 1 mar, 2 ene (retrocede). Como mes/día avanza.
  const r = leer('1/2/25, 8:00 - Yo: a\n1/3/25, 8:00 - Yo: b\n2/1/25, 8:00 - Yo: c');
  assert.equal(r.orden, 'mda');
});

test('sin ninguna pista avisa que no está seguro y respeta la elección', () => {
  const t = '3/4/25, 8:00 - Yo: a';
  assert.equal(leer(t).seguro, false);
  assert.equal(cuando(leer(t).mensajes[0]), '2025-04-03 08:00');
  assert.equal(cuando(leer(t, { orden: 'mda' }).mensajes[0]), '2025-03-04 08:00');
});

test('una fecha imposible dentro de un mensaje es parte del texto', () => {
  const r = leer('13/1/25, 8:00 - Yo: lista\n31/2/25, 9:00 - esto no existe');
  assert.equal(r.mensajes.length, 1);
  assert.match(r.mensajes[0].texto, /esto no existe/);
});

test('texto que no es un chat no produce mensajes ni se pierde en silencio', () => {
  const r = leer('Hola, esto es una nota cualquiera');
  assert.equal(r.mensajes.length, 0);
  assert.equal(r.omitidos.sueltas.length, 1);
});

test('importar dos veces, o un chat más largo, no duplica', () => {
  const base = '13/1/25, 8:00 - Yo: a\n13/1/25, 8:00 - Yo: a\n13/1/25, 8:00 - Yo: b';
  const uno = aNotas(leer(base).mensajes);
  const dos = aNotas(leer(`${base}\n14/1/25, 8:00 - Yo: c`).mensajes, { etiqueta: 'viejo' });
  assert.equal(new Set(uno.map((n) => n.id)).size, 3);
  assert.deepEqual(dos.slice(0, 3).map((n) => n.id), uno.map((n) => n.id));
});

test('las notas conservan fecha, orden, etiquetas y estado elegido', () => {
  const [a, b] = aNotas(leer('13/1/25, 8:00 - Yo: uno #Mesa\n13/1/25, 8:00 - Yo: dos').mensajes,
    { estado: 'retomar', etiqueta: '#whatsapp' });
  assert.equal(cuando(a), '2025-01-13 08:00');
  assert.ok(b.creada > a.creada);
  assert.deepEqual(a.etiquetas, ['mesa', 'whatsapp']);
  assert.equal(a.estado, 'retomar');
  assert.equal(a.origen, 'whatsapp');
});

test('chat con archivos: la foto se une a su pie y conserva el mismo id', () => {
  const sin = '13/1/25, 8:00 - Yo: <Multimedia omitido>\nEl boceto\n13/1/25, 8:05 - Yo: <Multimedia omitido>';
  const con = '13/1/25, 8:00 - Yo: IMG-1.jpg (archivo adjunto)\nEl boceto\n13/1/25, 8:05 - Yo: PTT-2.opus (archivo adjunto)\n13/1/25, 8:06 - Yo: VID-3.mp4 (archivo adjunto)';
  const a = leer(sin);
  const b = leer(con, { archivos: new Set(['IMG-1.jpg', 'PTT-2.opus']) });
  assert.deepEqual(b.mensajes.map((m) => [m.texto, m.archivo]), [['El boceto', 'IMG-1.jpg'], ['', 'PTT-2.opus']]);
  assert.equal(b.omitidos.multimedia, 1);
  assert.equal(aNotas(a.mensajes)[0].id, aNotas(b.mensajes)[0].id);
});

test('iPhone con archivos', () => {
  const r = leer('[13/1/25, 8:00:00] Yo: \u200e<adjunto: 0001-PHOTO.jpg>', { archivos: new Set(['0001-PHOTO.jpg']) });
  assert.equal(r.mensajes[0].archivo, '0001-PHOTO.jpg');
});
