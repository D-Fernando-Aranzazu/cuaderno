// Toda la batería en Chrome real: npm run test-navegador
// Usa perfiles temporales: no toca tus notas ni tu Chrome. Cada parte es un archivo de
// pruebas/navegador/ y se puede correr sola: node pruebas/navegador/guardar.prueba.mjs
// Necesita el historial de git (la etiqueta v1.0 y el commit de la 2.3.0) para probar la actualización.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const PARTES = [
  ['guardar'], ['uso'], ['archivos'], ['entorno'], ['seleccion'], ['grupos'], ['ventanas'], ['lazos'], ['dictado', { MODO: 'continuo' }], ['dictado', { MODO: 'frase' }],
  ['actualizar', { DESDE: '2.3.0' }], ['actualizar', { DESDE: '1.0' }],
];
// Miden tiempos: van al final y de a una, para que las demás no las frenen.
const SOLAS = [['lista', { NOTAS: '300' }], ['lista', { NOTAS: '3000' }]];

const correr = ([nombre, entorno = {}]) => new Promise((resolver) => {
  const p = spawn(process.execPath, [fileURLToPath(new URL(`navegador/${nombre}.prueba.mjs`, import.meta.url))], { env: { ...process.env, ...entorno } });
  let salida = '';
  p.stdout.on('data', (d) => { salida += d; });
  p.stderr.on('data', (d) => { salida += d; });
  p.on('close', (codigo) => { process.stdout.write(salida); resolver([nombre, codigo]); });
});

const resultados = [];
const cola = [...PARTES];
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
  while (cola.length) resultados.push(await correr(cola.shift()));
}));
for (const p of SOLAS) resultados.push(await correr(p));

const malas = resultados.filter(([, codigo]) => codigo).map(([nombre]) => nombre);
console.log(malas.length ? `\nFallaron: ${malas.join(', ')}. Hay una captura de cada falla en capturas/` : `\nLas ${resultados.length} partes pasaron. Imágenes en capturas/`);
process.exit(malas.length ? 1 : 0);
