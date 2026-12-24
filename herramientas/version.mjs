// Actualiza en sw.js la lista de archivos y una versión calculada con su contenido.
// Así es imposible publicar un cambio y que el celular se quede con lo viejo.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = new URL('../', import.meta.url);

export function calcular() {
  const archivos = ['index.html', 'estilos.css', 'manifest.webmanifest',
    ...['js', 'iconos'].flatMap((d) => readdirSync(new URL(`${d}/`, RAIZ), { recursive: true })
      .map((f) => `${d}/${f.replaceAll('\\', '/')}`).filter((f) => /\.(js|png|svg)$/.test(f)))].sort();
  const actual = readFileSync(new URL('sw.js', RAIZ), 'utf8');
  const conLista = actual.replace(/const ARCHIVOS = \[[\s\S]*?\];/,
    `const ARCHIVOS = [\n  './',\n${archivos.filter((a) => a !== 'index.html').map((a) => `  '${a}',`).join('\n')}\n];`);
  const suma = createHash('sha256').update(conLista.replace(/const VERSION = '.*?';/, ''));
  for (const a of archivos) suma.update(a).update(readFileSync(new URL(a, RAIZ)));
  return { actual, nuevo: conLista.replace(/const VERSION = '.*?';/, `const VERSION = '${suma.digest('hex').slice(0, 10)}';`) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { actual, nuevo } = calcular();
  writeFileSync(new URL('sw.js', RAIZ), nuevo);
  console.log(actual === nuevo ? 'sw.js ya estaba al día' : 'sw.js actualizado');
}
