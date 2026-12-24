// Copia completa a un toque: notas, fotos, audios y papelera en un solo .zip.
import { archivosDeNotas } from './adjuntos.js';
import * as almacen from './almacen.js';
import { aJSON } from './exportar.js';
import { claveDia } from './fechas.js';
import { avisar, descargar, intentar } from './ui.js';
import { crearZip } from './zip.js';

export const hacerCopia = intentar(async () => {
  avisar('Preparando la copia', null, 0);
  const momento = Date.now();
  const notas = almacen.todas();
  const archivos = (await archivosDeNotas(notas)).map((a) => ({ nombre: `archivos/${a.nombre}`, contenido: a.blob }));
  descargar(`cuaderno-${claveDia(momento)}.zip`, await crearZip([{ nombre: 'cuaderno.json', contenido: aJSON(notas) }, ...archivos]), 'application/zip');
  almacen.ajustes.poner('copia', String(momento));
  avisar('Copia descargada. Guárdala fuera del celular, por ejemplo en Drive.', null, 8000);
  return true;
});
