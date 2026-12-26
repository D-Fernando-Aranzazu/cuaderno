// Modo sin conexión y versiones nuevas. Una versión nueva se descarga sola, pero solo entra
// cuando se toca «Actualizar»: nunca a mitad de una frase.
let nueva = null;
let recargar = false;
let alHaber = () => {};

export const hayActualizacion = () => Boolean(nueva);
export function actualizar() {
  recargar = true;
  nueva?.postMessage('activar');
}

function ofrecer(trabajador) {
  nueva = trabajador;
  alHaber();
}

export async function registrarServicio(alHaberNueva) {
  alHaber = alHaberNueva;
  if (!('serviceWorker' in navigator)) return;
  const registro = await navigator.serviceWorker.register('sw.js');
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recargar) location.reload(); });
  if (registro.waiting && navigator.serviceWorker.controller) ofrecer(registro.waiting);
  registro.addEventListener('updatefound', () => {
    const llega = registro.installing;
    llega?.addEventListener('statechange', () => {
      if (llega.state === 'installed' && navigator.serviceWorker.controller) ofrecer(llega);
    });
  });
  // Android deja la app abierta días enteros: al volver a ella se mira si hay algo nuevo.
  let revisado = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - revisado < 3600000) return;
    revisado = Date.now();
    registro.update().catch(() => {}); // sin internet no pasa nada
  });
}
