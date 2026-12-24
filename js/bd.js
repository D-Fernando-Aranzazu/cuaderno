// IndexedDB con dos tiendas: «notas» y «archivos» (fotos y audios). Cada promesa se
// cumple cuando la transacción terminó de verdad: si dice «Guardada», está en el disco.
const NOMBRE = 'cuaderno';
const VERSION = 2; // 1: notas. 2: se suma archivos; las notas no se tocan.
let conexion = null;

function abrir() {
  conexion ??= new Promise((resolver, rechazar) => {
    const p = indexedDB.open(NOMBRE, VERSION);
    p.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) p.result.createObjectStore('notas', { keyPath: 'id' });
      if (e.oldVersion < 2) p.result.createObjectStore('archivos', { keyPath: 'id' });
    };
    p.onsuccess = () => {
      const bd = p.result;
      // Si otra pestaña actualiza la base o el sistema la cierra, se vuelve a abrir.
      bd.onversionchange = () => { bd.close(); conexion = null; };
      bd.onclose = () => { conexion = null; };
      resolver(bd);
    };
    p.onerror = () => { conexion = null; rechazar(p.error); };
  });
  return conexion;
}

async function transaccion(tiendas, modo, accion) {
  const bd = await abrir();
  return new Promise((resolver, rechazar) => {
    const t = bd.transaction(tiendas, modo, { durability: 'strict' });
    const pedido = accion((nombre) => t.objectStore(nombre));
    t.oncomplete = () => resolver(pedido?.result);
    t.onerror = () => rechazar(t.error);
    t.onabort = () => rechazar(t.error ?? new Error('No se pudo guardar'));
  });
}

export const leerTodas = () => transaccion('notas', 'readonly', (t) => t('notas').getAll());
export const leerArchivo = (id) => transaccion('archivos', 'readonly', (t) => t('archivos').get(id));
export const idsArchivos = () => transaccion('archivos', 'readonly', (t) => t('archivos').getAllKeys());

/** Notas y archivos entran juntos o no entra ninguno. */
export const escribir = (notas, archivos = []) => transaccion(['notas', 'archivos'], 'readwrite', (t) => {
  archivos.forEach((a) => t('archivos').put(a));
  notas.forEach((n) => t('notas').put(n));
});
export const eliminar = (notas, archivos = []) => transaccion(['notas', 'archivos'], 'readwrite', (t) => {
  notas.forEach((id) => t('notas').delete(id));
  archivos.forEach((id) => t('archivos').delete(id));
});
