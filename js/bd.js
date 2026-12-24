// IndexedDB: una sola tienda, «notas». Cada promesa se cumple cuando la transacción
// terminó de verdad, no cuando se pidió: si dice «Guardada», está en el disco.
const NOMBRE = 'cuaderno';
let conexion = null;

function abrir() {
  conexion ??= new Promise((resolver, rechazar) => {
    const p = indexedDB.open(NOMBRE, 1);
    p.onupgradeneeded = () => p.result.createObjectStore('notas', { keyPath: 'id' });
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

async function transaccion(modo, accion) {
  const bd = await abrir();
  return new Promise((resolver, rechazar) => {
    const t = bd.transaction('notas', modo, { durability: 'strict' });
    const pedido = accion(t.objectStore('notas'));
    t.oncomplete = () => resolver(pedido?.result);
    t.onerror = () => rechazar(t.error);
    t.onabort = () => rechazar(t.error ?? new Error('No se pudo guardar'));
  });
}

export const leerTodas = () => transaccion('readonly', (s) => s.getAll());
export const escribir = (notas) => transaccion('readwrite', (s) => { notas.forEach((n) => s.put(n)); });
export const eliminar = (ids) => transaccion('readwrite', (s) => { ids.forEach((id) => s.delete(id)); });
