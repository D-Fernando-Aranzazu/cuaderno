import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { calcular } from '../herramientas/version.mjs';

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('sw.js está al día (si falla: npm run version-sw)', () => {
  const { actual, nuevo } = calcular();
  assert.ok(actual === nuevo, 'ejecuta npm run version-sw');
});
test('los iconos del manifest existen y las rutas son relativas', () => {
  const m = JSON.parse(leer('manifest.webmanifest'));
  m.icons.forEach((i) => assert.ok(existsSync(new URL(`../${i.src}`, import.meta.url)), i.src));
  assert.equal(m.start_url, './');
  assert.doesNotMatch(leer('index.html'), /(src|href)="\//);
});
test('la versión que se ve en la app es la de package.json', async () => {
  const { VERSION } = await import('../js/version.js');
  assert.equal(VERSION, JSON.parse(leer('package.json')).version);
});
test('los textos no llevan rayas largas', () => {
  // En whatsapp.js sí aparecen: son las que escriben algunos celulares y hay que reconocerlas.
  for (const f of ['index.html', 'README.md', ...calcular().nuevo.match(/js\/[\w/]+\.js/g).filter((x) => x !== 'js/whatsapp.js')]) assert.doesNotMatch(leer(f), /[\u2013\u2014]/, f);
});
