// ZIP mínimo, sin librerías. Trabaja con Blob para no cargar en memoria cientos de
// fotos a la vez: el navegador las deja en el disco hasta que hacen falta.

const TABLA = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLA[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** archivos: [{ nombre, contenido: texto o Blob }] -> Blob con el .zip (sin comprimir) */
export async function crearZip(archivos, fecha = new Date()) {
  const utf8 = new TextEncoder();
  const horaDos = (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | (fecha.getSeconds() >> 1);
  const diaDos = ((fecha.getFullYear() - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate();
  const locales = [];
  const central = [];
  let posicion = 0;
  let largoCentral = 0;
  for (const { nombre, contenido } of archivos) {
    const n = utf8.encode(nombre);
    const cuerpo = contenido instanceof Blob ? contenido : new Blob([contenido]);
    // Campos comunes: versión, bandera UTF-8 (bit 11), método 0, hora, día, crc, tamaños, nombre.
    const comun = new DataView(new ArrayBuffer(26));
    comun.setUint16(0, 20, true);
    comun.setUint16(2, 0x0800, true);
    comun.setUint16(6, horaDos, true);
    comun.setUint16(8, diaDos, true);
    comun.setUint32(10, crc32(new Uint8Array(await cuerpo.arrayBuffer())), true);
    comun.setUint32(14, cuerpo.size, true);
    comun.setUint32(18, cuerpo.size, true);
    comun.setUint16(22, n.length, true);
    const cola = new DataView(new ArrayBuffer(14));
    cola.setUint32(10, posicion, true);
    locales.push(Uint8Array.of(0x50, 0x4b, 3, 4), comun.buffer, n, cuerpo);
    central.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), comun.buffer, cola.buffer, n);
    posicion += 30 + n.length + cuerpo.size;
    largoCentral += 46 + n.length;
    if (posicion + largoCentral > 0xfffffff0 || locales.length / 4 > 65000) throw new Error('Hay demasiados archivos para un solo .zip.');
  }
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, archivos.length, true);
  fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, largoCentral, true);
  fin.setUint32(16, posicion, true);
  return new Blob([...locales, ...central, fin.buffer], { type: 'application/zip' });
}

const DANADO = 'El archivo .zip está dañado o incompleto.';
const tramo = async (blob, desde, hasta) => new DataView(await blob.slice(desde, hasta).arrayBuffer());

/** Lista el contenido sin descomprimir. Cada entrada se lee solo al llamar a leer(). */
export async function abrirZip(blob) {
  const inicioCola = Math.max(0, blob.size - 65557);
  const cola = await tramo(blob, inicioCola, blob.size);
  let fin = cola.byteLength - 22;
  while (fin >= 0 && cola.getUint32(fin, true) !== 0x06054b50) fin -= 1;
  if (fin < 0) throw new Error(DANADO);
  const total = cola.getUint16(fin + 10, true);
  const desde = cola.getUint32(fin + 16, true);
  if (desde === 0xffffffff) throw new Error('Este .zip es demasiado grande. Exporta el chat sin archivos.');
  const v = await tramo(blob, desde, desde + cola.getUint32(fin + 12, true));
  const entradas = [];
  let pos = 0;
  for (let i = 0; i < total; i++) {
    if (pos + 46 > v.byteLength || v.getUint32(pos, true) !== 0x02014b50) throw new Error(DANADO);
    const metodo = v.getUint16(pos + 10, true);
    const tam = v.getUint32(pos + 20, true);
    const largo = v.getUint16(pos + 28, true);
    const local = v.getUint32(pos + 42, true);
    const nombre = new TextDecoder().decode(new Uint8Array(v.buffer, pos + 46, largo));
    pos += 46 + largo + v.getUint16(pos + 30, true) + v.getUint16(pos + 32, true);
    entradas.push({
      nombre,
      async leer() {
        if (metodo !== 0 && metodo !== 8) throw new Error('Este .zip usa una compresión que no puedo leer.');
        const c = await tramo(blob, local, local + 30);
        const inicio = local + 30 + c.getUint16(26, true) + c.getUint16(28, true);
        const datos = blob.slice(inicio, inicio + tam);
        return metodo === 0 ? datos
          : new Response(datos.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      },
    });
  }
  return entradas;
}

/** Lee como texto los archivos de un .zip cuyo nombre acepte `filtro`. */
export async function leerZip(datos, filtro = () => true) {
  const entradas = await abrirZip(datos instanceof Blob ? datos : new Blob([datos]));
  return Promise.all(entradas.filter((e) => filtro(e.nombre))
    .map(async (e) => ({ nombre: e.nombre, contenido: await (await e.leer()).text() })));
}
