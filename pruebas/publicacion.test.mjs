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
