// ZIP mínimo, sin librerías: escribir (sin comprimir) y leer (para el .zip que exporta WhatsApp).

const TABLA = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLA[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function unir(trozos) {
  const salida = new Uint8Array(trozos.reduce((s, t) => s + t.length, 0));
  let pos = 0;
  for (const t of trozos) { salida.set(t, pos); pos += t.length; }
  return salida;
}

/** archivos: [{ nombre, contenido }] -> Uint8Array con el .zip */
export function crearZip(archivos, fecha = new Date()) {
  const utf8 = new TextEncoder();
  const horaDos = (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | (fecha.getSeconds() >> 1);
  const diaDos = ((fecha.getFullYear() - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate();
  const locales = [];
  const central = [];
  let desplazamiento = 0;
  for (const { nombre, contenido } of archivos) {
    const n = utf8.encode(nombre);
    const datos = utf8.encode(contenido);
    // Campos comunes: versión, bandera UTF-8 (bit 11), método 0, hora, día, crc, tamaños, nombre.
    const comun = new DataView(new ArrayBuffer(26));
    comun.setUint16(0, 20, true);
    comun.setUint16(2, 0x0800, true);
    comun.setUint16(6, horaDos, true);
    comun.setUint16(8, diaDos, true);
    comun.setUint32(10, crc32(datos), true);
    comun.setUint32(14, datos.length, true);
    comun.setUint32(18, datos.length, true);
    comun.setUint16(22, n.length, true);
    const campos = new Uint8Array(comun.buffer);
    const local = unir([Uint8Array.of(0x50, 0x4b, 3, 4), campos, n, datos]);
    const cola = new DataView(new ArrayBuffer(14));
    cola.setUint32(10, desplazamiento, true);
    central.push(unir([Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), campos, new Uint8Array(cola.buffer), n]));
    locales.push(local);
    desplazamiento += local.length;
  }
  const directorio = unir(central);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, archivos.length, true);
  fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, directorio.length, true);
  fin.setUint32(16, desplazamiento, true);
  return unir([...locales, directorio, new Uint8Array(fin.buffer)]);
}

/** Lee como texto los archivos de un .zip cuyo nombre acepte `filtro`. */
export async function leerZip(bytes, filtro = () => true) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fin = bytes.length - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin -= 1;
  if (fin < 0) throw new Error('El archivo .zip está dañado o incompleto.');
  const total = v.getUint16(fin + 10, true);
  let pos = v.getUint32(fin + 16, true);
  const salida = [];
  for (let i = 0; i < total; i++) {
    if (v.getUint32(pos, true) !== 0x02014b50) throw new Error('El archivo .zip está dañado o incompleto.');
    const metodo = v.getUint16(pos + 10, true);
    const tam = v.getUint32(pos + 20, true);
    const largoNombre = v.getUint16(pos + 28, true);
    const local = v.getUint32(pos + 42, true);
    const nombre = new TextDecoder().decode(bytes.subarray(pos + 46, pos + 46 + largoNombre));
    pos += 46 + largoNombre + v.getUint16(pos + 30, true) + v.getUint16(pos + 32, true);
    if (!filtro(nombre)) continue;
    const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const datos = bytes.subarray(inicio, inicio + tam);
    if (metodo !== 0 && metodo !== 8) throw new Error('Este .zip usa una compresión que no puedo leer.');
    const flujo = new Blob([datos]).stream();
    const texto = await new Response(metodo === 8
      ? flujo.pipeThrough(new DecompressionStream('deflate-raw')) : flujo).text();
    salida.push({ nombre, contenido: texto });
  }
  return salida;
}
