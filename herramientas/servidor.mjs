// Servidor local para probar en el computador: npm start
// Solo escucha en este equipo (127.0.0.1) y solo entrega archivos de esta carpeta.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const PUERTO = Number(process.env.PUERTO ?? 8734);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

createServer(async (pedido, respuesta) => {
  try {
    const ruta = decodeURIComponent(new URL(pedido.url, 'http://x').pathname);
    const archivo = normalize(join(RAIZ, ruta.endsWith('/') ? `${ruta}index.html` : ruta));
    const tipo = TIPOS[extname(archivo)];
    if (!archivo.startsWith(RAIZ) || archivo.includes(`${sep}.`) || !tipo) throw new Error('fuera');
    const datos = await readFile(archivo);
    respuesta.writeHead(200, { 'Content-Type': `${tipo}; charset=utf-8`, 'Cache-Control': 'no-cache' }).end(datos);
  } catch { respuesta.writeHead(404).end('No existe'); }
}).listen(PUERTO, '127.0.0.1', () => console.log(`Cuaderno abierto en http://localhost:${PUERTO}`));
