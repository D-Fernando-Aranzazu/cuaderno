// Importador de chats de WhatsApp. Reconoce:
//   Android   12/3/24, 9:05 p. m. - Nombre: texto
//   iPhone    [12/3/24, 9:05:33 p. m.] Nombre: texto
//   Web       [9:05 p. m., 12/3/2024] Nombre: texto     (copiar y pegar)
//   Celular   [12/3, 9:05 p. m.] Nombre: texto          (copiar y pegar, sin año)
//
// OJO con el orden de la fecha: depende del teléfono, no del idioma del chat.
// Un celular en español puede exportar mes/día. Por eso se deduce del chat completo.
import { extraer } from './etiquetas.js';
import { crearNota, conEtiquetas } from './notas.js';

// \s incluye los espacios raros que WhatsApp pone antes de «p. m.» (U+202F y U+00A0).
const FECHA = String.raw`(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{2,4})`;
const FECHA_CORTA = String.raw`(\d{1,4})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?`;
const HORA = String.raw`(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*([ap])\.?\s*m\.?)?`;
const ANDROID = new RegExp(String.raw`^${FECHA},?\s+${HORA}\s+[-–]\s(.*)$`, 'i');
const IPHONE = new RegExp(String.raw`^\[${FECHA_CORTA},?\s+${HORA}\]\s?(.*)$`, 'i');
const WEB = new RegExp(String.raw`^\[${HORA},\s*${FECHA_CORTA}\]\s?(.*)$`, 'i');

const INVISIBLES = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const SIN_ARCHIVO = /^<?(?:.*\s)?(?:multimedia|imagen|audio|v[ií]deo|sticker|gif|documento|tarjeta de contacto|media|image|document|contact card)\s+(?:omitid[oa]|omitted)>?$/i;
const ADJUNTO = /^(?:(.+\.\w{2,5})\s+\((?:archivo adjunto|file attached)\)|<(?:adjunto|attached):\s*(.+)>|null)$/i;
const ELIMINADO = /^(?:eliminaste este mensaje|se eliminó este mensaje|este mensaje fue eliminado|you deleted this message|this message was deleted)\.?$/i;
const EDITADO = /\s*<(?:se editó este mensaje|este mensaje fue editado|this message was edited)\.?>\s*$/i;

/** Separa una línea en sus partes, o null si no es el comienzo de un mensaje. */
function leerCabecera(linea) {
  let m = ANDROID.exec(linea) ?? IPHONE.exec(linea);
  let f;
  let h;
  if (m) {
    f = m.slice(1, 4);
    h = m.slice(4, 8);
  } else {
    m = WEB.exec(linea);
    if (!m) return null;
    h = m.slice(1, 5);
    f = m.slice(5, 8);
  }
  let horas = +h[0];
  if (h[3]) {
    if (horas < 1 || horas > 12) return null;
    horas = (horas % 12) + (h[3].toLowerCase() === 'p' ? 12 : 0);
  }
  if (horas > 23 || +h[1] > 59 || +(h[2] ?? 0) > 59) return null;
  return {
    a: +f[0], b: +f[1], c: f[2] === undefined ? null : +f[2],
    anioPrimero: f[0].length === 4,
    h: horas, min: +h[1], s: +(h[2] ?? 0),
    ingles: /\d\s?[AP]M\b/.test(linea),
    resto: m[8],
  };
}

/** Calcula la fecha con un orden dado ('dma' o 'mda'). Devuelve null si no existe. */
function fechaCon(p, orden, ahora) {
  let anio;
  let mes;
  let dia;
  if (p.anioPrimero) [anio, mes, dia] = [p.a, p.b, p.c];
  else {
    [dia, mes] = orden === 'mda' ? [p.b, p.a] : [p.a, p.b];
    anio = p.c;
  }
  const armar = (y) => {
    const d = new Date(y, mes - 1, dia, p.h, p.min, p.s);
    return d.getMonth() === mes - 1 && d.getDate() === dia ? d.getTime() : null;
  };
  if (anio === null) {
    // Sin año: el más reciente que no caiga en el futuro. Se retrocede hasta
    // ocho años para que el 29 de febrero encuentre su bisiesto.
    const actual = new Date(ahora).getFullYear();
    for (let y = actual; y >= actual - 8; y--) {
      const ts = armar(y);
      if (ts !== null && ts <= ahora) return ts;
    }
    return null;
  }
  return armar(anio < 100 ? 2000 + anio : anio);
}

/** Deduce si el chat usa día/mes o mes/día. */
function deducirOrden(partes, ahora) {
  const p = partes.filter((x) => !x.anioPrimero);
  if (!p.length) return { orden: 'dma', seguro: true };
  // 1. Un número mayor que 12 solo puede ser el día.
  const primeroEsDia = p.filter((x) => x.a > 12).length;
  const segundoEsDia = p.filter((x) => x.b > 12).length;
  if (primeroEsDia !== segundoEsDia) {
    return { orden: primeroEsDia > segundoEsDia ? 'dma' : 'mda', seguro: true };
  }
  // 2. Un chat va en orden: gana la lectura que no salta hacia atrás.
  const saltos = (orden) => {
    let n = 0;
    let previa = -Infinity;
    for (const x of p) {
      const ts = fechaCon(x, orden, ahora);
      if (ts === null || ts < previa || ts > ahora + 86400000) n += 1;
      if (ts !== null) previa = ts;
    }
    return n;
  };
  const [d, m] = [saltos('dma'), saltos('mda')];
  if (d !== m) return { orden: d < m ? 'dma' : 'mda', seguro: true };
  // 3. Sin más pistas: «PM» en mayúsculas y sin puntos es del formato de EE. UU.
  return { orden: p.some((x) => x.ingles) ? 'mda' : 'dma', seguro: p.every((x) => x.a === x.b) };
}

/**
 * Lee un chat. No descarta nada en silencio: lo que no se vuelve mensaje queda contado.
 * opciones.orden: 'auto' | 'dma' | 'mda'
 * opciones.archivos: nombres de fotos y audios disponibles (chat exportado con archivos)
 */
export function leerChat(texto, { orden = 'auto', ahora = Date.now(), archivos = new Set() } = {}) {
  const lineas = texto.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(INVISIBLES, ''));
  const cabeceras = lineas.map(leerCabecera);
  const deducido = deducirOrden(cabeceras.filter(Boolean), ahora);
  const usado = orden === 'auto' ? deducido.orden : orden;

  const crudos = [];
  const sueltas = []; // texto antes del primer mensaje
  const sistema = []; // avisos de WhatsApp: no tienen autor
  let actual = null;
  lineas.forEach((linea, i) => {
    const cab = cabeceras[i];
    const fecha = cab && fechaCon(cab, usado, ahora);
    if (!cab || fecha === null) {
      // No abre mensaje (o la fecha no existe): sigue el anterior.
      if (actual) actual.lineas.push(linea);
      else if (linea.trim()) sueltas.push(linea);
      return;
    }
    const autor = /^([^:]{1,80}):(?:\s(.*)|)$/.exec(cab.resto);
    actual = { fecha, autor: autor?.[1].trim() ?? null, lineas: [autor ? autor[2] ?? '' : cab.resto] };
    (autor ? crudos : sistema).push(actual);
  });

  const mensajes = [];
  let multimedia = 0;
  let eliminados = 0;
  for (const { fecha, autor, lineas: cuerpo } of crudos) {
    const primera = cuerpo[0].trim();
    // Foto o audio: se quita el aviso, pero se conserva el pie de foto.
    const adjunto = ADJUNTO.exec(primera);
    const esArchivo = Boolean(adjunto) || SIN_ARCHIVO.test(primera);
    const nombre = (adjunto?.[1] ?? adjunto?.[2])?.trim();
    const archivo = archivos.has(nombre) ? nombre : null;
    const contenido = (esArchivo ? cuerpo.slice(1) : cuerpo).join('\n').replace(EDITADO, '').trim();
    if (ELIMINADO.test(contenido)) eliminados += 1;
    else if (contenido || archivo) mensajes.push({ fecha, autor, texto: contenido, archivo });
    else if (esArchivo) multimedia += 1;
  }
  return {
    mensajes,
    autores: [...new Set(mensajes.map((m) => m.autor))],
    orden: usado,
    seguro: orden !== 'auto' || deducido.seguro,
    omitidos: { multimedia, eliminados, sistema: sistema.map((s) => s.lineas.join('\n').trim()), sueltas },
  };
}

/** Huella corta y estable de un texto (cyrb53). No es para seguridad, solo para reconocer. */
function huella(t) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/**
 * Convierte mensajes en notas. El id sale del minuto y del texto: importar dos veces
 * el mismo chat (o uno más largo) no duplica nada.
 */
export function aNotas(mensajes, { estado = 'abierta', etiqueta = '' } = {}) {
  const repetidos = new Map();
  const porMinuto = new Map();
  return mensajes.map(({ fecha, texto, archivo }) => {
    const minuto = Math.floor(fecha / 60000);
    const base = `${minuto}|${texto || `<${archivo}>`}`;
    const vez = repetidos.get(base) ?? 0;
    repetidos.set(base, vez + 1);
    // Varios mensajes en el mismo minuto conservan su orden con milisegundos.
    const puesto = porMinuto.get(minuto) ?? 0;
    porMinuto.set(minuto, puesto + 1);
    const final = etiqueta.trim() ? conEtiquetas(texto, etiqueta.trim().split(/[\s,]+/)) : texto;
    const creada = fecha + Math.min(puesto, 999);
    return crearNota(final, {
      id: `wa-${huella(`${base}|${vez}`)}`,
      etiquetas: extraer(final), estado, creada, modificada: creada, origen: 'whatsapp',
    });
  });
}
